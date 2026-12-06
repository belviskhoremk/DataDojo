import { frontier, levelOf, levelRank, type MasteryLevel } from "./mastery";
import { hashString, mulberry32, weightedPick } from "./rng";

export interface PlanItem {
  id: string;
  type: string;
  language: string;
  module: string;
  skills: string[];
  tracks: string[];
  difficulty: number;
  estimated_minutes: number;
  /** Database items: the sandbox they run in. */
  sandbox?: string;
}
export interface PlanCard {
  id: string;
  module: string;
  skills: string[];
  tracks: string[];
  /** A card the learner wrote (or that was made from their own lab work). */
  mine?: boolean;
}
export interface PlanReview {
  itemId: string;
  kind: "item" | "card";
  due: number;
}
export interface PlanHistory {
  lastAttempt: number;
  lastPassed: boolean;
}

export interface SessionInput {
  now: number;
  minutes: number;
  seed: number;
  items: PlanItem[];
  cards: PlanCard[];
  skills: { id: string; prereqs: string[]; module: string }[];
  reviews: PlanReview[];
  levels: Map<string, MasteryLevel>;
  history: Map<string, PlanHistory>;
  activeTracks: string[];
  trackWeights: Record<string, number>;
  /** Modules the learner chose to focus on this week (focus weeks in Settings). */
  weekModules: string[];
  /** Modules chosen in the weekly review. */
  focusModules: string[];
  /** Modules of exams in the next EXAM_WINDOW_DAYS days, with the days left until the exam. */
  examModules?: Record<string, number>;
  /** 0 = only R, 1 = only Python. */
  languageBalance: number;
  /** New cards to start per day (cards never reviewed). Default 0. */
  newCardsPerDay?: number;
  /** Share of the session that due reviews may take. Default 0.4; 1 for a catch-up session. */
  reviewShare?: number;
  /** Items planned on a recent day and not done, offered again first. */
  carryOver?: string[];
}

export type EntryKind = "review" | "card" | "new_card" | "carry" | "warmup" | "frontier" | "translate" | "thinking";

export interface SessionEntry {
  ref: string; // "item:<id>" or "card:<id>"
  kind: EntryKind;
  minutes: number;
  reason: string;
  /** A review done with a different exercise on the same skill: the id of the exercise that was due. */
  reviewOf?: string;
}

export interface SessionPlan {
  entries: SessionEntry[];
  minutes: number;
  /** A 10 minute version, always available. */
  minimum: SessionEntry[];
}

export const CARD_MINUTES = 0.75;
export const DEFAULT_REVIEW_SHARE = 0.4;
/** A sibling must not have been attempted in this many days to stand in for a due exercise. */
export const SIBLING_FRESH_DAYS = 14;
export const MIN_SESSION_MINUTES = 10;
/** Exam modules are weighted up during the last two weeks before the exam. */
export const EXAM_WINDOW_DAYS = 14;
const DAY = 86_400_000;
const THINKING = new Set(["choose", "interpret", "critique_chart", "explain"]);
const BILINGUAL_TYPES = new Set(["translate", "sql"]);
/** The daily "translate or SQL" slot: translation items, data-science SQL items and SQL sandbox items. */
const isBilingual = (i: PlanItem) => BILINGUAL_TYPES.has(i.type) || (i.type === "db" && i.sandbox === "sql");
/** Items are interchangeable for a review when they train the same kind of work. */
const family = (i: PlanItem) => (THINKING.has(i.type) ? "thinking" : i.type === "db" ? `db:${i.sandbox}` : isBilingual(i) ? "bilingual" : i.type === "predict" ? "predict" : "code");

/**
 * Another exercise that reviews the same skill: same language and kind of work, covering the due item's
 * first (main) skill, not attempted recently. Reviewing with a new exercise tests the skill rather than the
 * memory of one answer. Returns undefined when there is none.
 */
export function siblingFor(due: PlanItem, items: PlanItem[], history: Map<string, PlanHistory>, now: number, used: Set<string>, maxMinutes: number, rng: () => number): PlanItem | undefined {
  const main = due.skills[0];
  const pool = items.filter((i) => {
    if (i.id === due.id || used.has(i.id) || i.language !== due.language || family(i) !== family(due)) return false;
    if (!i.skills.includes(main) || i.estimated_minutes > maxMinutes) return false;
    const h = history.get(i.id);
    return !h || now - h.lastAttempt > SIBLING_FRESH_DAYS * DAY;
  });
  // Prefer exercises never attempted, then those of similar difficulty.
  return weightedPick(pool, (i) => (history.has(i.id) ? 1 : 3) / (1 + Math.abs(i.difficulty - due.difficulty)), rng);
}

function itemWeight(item: PlanItem, inp: SessionInput, front: Set<string>): number {
  let w = 0;
  for (const t of item.tracks) if (inp.activeTracks.includes(t)) w += inp.trackWeights[t] ?? 1;
  if (w === 0) return 0;
  const onFrontier = item.skills.some((s) => front.has(s));
  const allNew = item.skills.every((s) => levelOf(inp.levels, s) === "new");
  const examDays = inp.examModules?.[item.module];
  const forExam = examDays !== undefined && examDays >= 0 && examDays <= EXAM_WINDOW_DAYS;
  // Revision before an exam includes skills already practiced, so the off-frontier penalty is milder.
  if (!onFrontier) w *= forExam ? 0.6 : 0.15;
  // Closer exams pull harder: x2 two weeks out, x4 on the last day.
  if (forExam) w *= 2 + 2 * (1 - examDays / EXAM_WINDOW_DAYS);
  if (inp.weekModules.includes(item.module)) w *= 2.5;
  if (inp.focusModules.includes(item.module)) w *= 1.8;
  if (item.language === "r") w *= 0.4 + 1.2 * (1 - inp.languageBalance);
  if (item.language === "python") w *= 0.4 + 1.2 * inp.languageBalance;
  // Prefer easier items for brand-new skills, harder ones once practiced.
  const maxLevel = Math.max(...item.skills.map((s) => levelRank(levelOf(inp.levels, s))));
  const target = allNew ? 1.5 : 1.5 + maxLevel;
  w *= 1 / (1 + Math.abs(item.difficulty - target) * 0.6);
  const h = inp.history.get(item.id);
  if (h) {
    const age = (inp.now - h.lastAttempt) / DAY;
    if (h.lastPassed) w *= age < 7 ? 0.02 : 0.3;
    else w *= age < 1 ? 0.3 : 1.2;
  }
  return w;
}

function prereqOrder(inp: SessionInput): Map<string, number> {
  // Earlier modules first when all else is equal: index of the skill in the curriculum.
  return new Map(inp.skills.map((s, i) => [s.id, i]));
}

/**
 * Builds the day's session. Pure: the same input gives the same plan.
 * Order: due reviews, a warm-up, frontier items, one translate or SQL item,
 * one thinking item. Respects the session length.
 */
export function generateSession(inp: SessionInput): SessionPlan {
  const rng = mulberry32(inp.seed ^ hashString(new Date(inp.now).toISOString().slice(0, 10)));
  const itemsById = new Map(inp.items.map((i) => [i.id, i]));
  const cardsById = new Map(inp.cards.map((c) => [c.id, c]));
  const used = new Set<string>();
  const entries: SessionEntry[] = [];
  let budget = Math.max(MIN_SESSION_MINUTES, inp.minutes);
  const front = frontier(inp.skills, inp.levels);
  const order = prereqOrder(inp);

  const add = (e: SessionEntry) => {
    entries.push(e);
    used.add(e.ref.split(":")[1]);
    budget -= e.minutes;
  };

  // 1. Due reviews, most overdue first. They are capped so practice still happens (unless catching up).
  const due = inp.reviews.filter((r) => r.due <= inp.now).sort((a, b) => a.due - b.due);
  const reviewBudget = Math.max(MIN_SESSION_MINUTES, inp.minutes) * (inp.reviewShare ?? DEFAULT_REVIEW_SHARE);
  let spent = 0;
  for (const r of due) {
    if (r.kind === "card") {
      const c = cardsById.get(r.itemId);
      if (!c || spent + CARD_MINUTES > reviewBudget) continue;
      add({
        ref: `card:${c.id}`,
        kind: "card",
        minutes: CARD_MINUTES,
        reason: "Card due for review",
      });
      spent += CARD_MINUTES;
    } else {
      const it = itemsById.get(r.itemId);
      if (!it || used.has(it.id) || spent + it.estimated_minutes > reviewBudget) continue;
      // Solved last time: review the skill with another exercise. Failed last time: redo the same one.
      const last = inp.history.get(it.id);
      const sib = last?.lastPassed ? siblingFor(it, inp.items, inp.history, inp.now, used, reviewBudget - spent, rng) : undefined;
      if (sib) {
        add({
          ref: `item:${sib.id}`,
          kind: "review",
          minutes: sib.estimated_minutes,
          reason: `Review with a new exercise (same skill as "${it.id}")`,
          reviewOf: it.id,
        });
        used.add(it.id);
        spent += sib.estimated_minutes;
        continue;
      }
      add({
        ref: `item:${it.id}`,
        kind: "review",
        minutes: it.estimated_minutes,
        reason: last && !last.lastPassed ? "Due for review: last attempt failed" : "Due for review (spaced repetition)",
      });
      spent += it.estimated_minutes;
    }
  }

  // 1b. New cards: the learner's own first, then cards on skills they have started, then curriculum order.
  const newLimit = inp.newCardsPerDay ?? 0;
  if (newLimit > 0) {
    const reviewed = new Set(inp.reviews.map((r) => r.itemId));
    const started = (k: PlanCard) => k.skills.some((s) => levelRank(levelOf(inp.levels, s)) > 0);
    const onTrack = (k: PlanCard) => k.mine || k.tracks.some((t) => inp.activeTracks.includes(t));
    const fresh = inp.cards
      .map((k, idx) => ({ k, idx }))
      .filter(({ k }) => !reviewed.has(k.id) && !used.has(k.id) && onTrack(k))
      .sort((a, b) => Number(!!b.k.mine) - Number(!!a.k.mine) || Number(started(b.k)) - Number(started(a.k)) || a.idx - b.idx);
    for (const { k } of fresh.slice(0, newLimit)) {
      if (budget < CARD_MINUTES + 3) break;
      add({ ref: `card:${k.id}`, kind: "new_card", minutes: CARD_MINUTES, reason: k.mine ? "Your card: first review" : "New card" });
    }
  }

  // 1c. Items planned on a recent day and not done come back first, if they fit.
  for (const id of inp.carryOver ?? []) {
    const it = itemsById.get(id);
    if (!it || used.has(id) || it.estimated_minutes > budget - 3) continue;
    add({ ref: `item:${id}`, kind: "carry", minutes: it.estimated_minutes, reason: "Carried over from your last plan" });
  }

  const candidates = inp.items.filter((i) => !used.has(i.id));
  const pick = (filter: (i: PlanItem) => boolean, extra: (i: PlanItem) => number = () => 1) => {
    const pool = candidates.filter((i) => !used.has(i.id) && filter(i) && i.estimated_minutes <= Math.max(budget, 3));
    return weightedPick(pool, (i) => itemWeight(i, inp, front) * extra(i), rng);
  };

  // 2. Warm-up: an easy item on a skill already practiced (or the easiest new one).
  const practicedSkill = (i: PlanItem) => i.skills.some((s) => levelRank(levelOf(inp.levels, s)) >= levelRank("practiced"));
  const warm =
    pick((i) => i.difficulty <= 2 && !THINKING.has(i.type) && !isBilingual(i) && practicedSkill(i)) ??
    pick((i) => i.difficulty <= 1 && !THINKING.has(i.type) && !isBilingual(i));
  if (warm)
    add({
      ref: `item:${warm.id}`,
      kind: "warmup",
      minutes: warm.estimated_minutes,
      reason: "Warm-up",
    });

  // Before an exam, a share of frontier minutes is reserved for its modules (30% two weeks out, rising to
  // 60% on the day), and the SQL and judgement slots prefer them: weights alone are diluted by the many
  // items outside the exam.
  const examDaysOf = (i: PlanItem) => {
    const d = inp.examModules?.[i.module];
    return d !== undefined && d >= 0 && d <= EXAM_WINDOW_DAYS ? d : undefined;
  };
  const nearest = Math.min(...Object.values(inp.examModules ?? {}).filter((d) => d >= 0 && d <= EXAM_WINDOW_DAYS));
  const examShare = Number.isFinite(nearest) ? 0.3 + 0.3 * (1 - nearest / EXAM_WINDOW_DAYS) : 0;
  const preferExam = (filter: (i: PlanItem) => boolean) => (examShare > 0 ? pick((i) => filter(i) && examDaysOf(i) !== undefined) : undefined) ?? pick(filter);
  const examReason = (i: PlanItem, fallback: string) => {
    const d = examDaysOf(i);
    return d === undefined ? fallback : `Exam ${d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`} (${i.module})`;
  };

  // 3. Reserve one thinking item and one translate or SQL item, only if they fit the time left.
  const thinking = preferExam((i) => THINKING.has(i.type) && i.estimated_minutes <= budget);
  const bilingual = preferExam((i) => isBilingual(i) && i.estimated_minutes <= budget - (thinking?.estimated_minutes ?? 0));
  const reserved = (bilingual?.estimated_minutes ?? 0) + (thinking?.estimated_minutes ?? 0);

  // 4. Frontier items fill the rest.
  let frontierMinutes = 0;
  let examMinutes = 0;
  let guard = 0;
  while (budget - reserved > 2 && guard++ < 40) {
    const fits = (i: PlanItem) => !THINKING.has(i.type) && !isBilingual(i) && i.id !== bilingual?.id && i.id !== thinking?.id && i.estimated_minutes <= budget - reserved;
    const bias = (i: PlanItem) => 1 + 1 / (1 + Math.min(...i.skills.map((s) => order.get(s) ?? 999)) / 50);
    const wantExam = examShare > 0 && examMinutes <= examShare * frontierMinutes;
    const next = (wantExam ? pick((i) => fits(i) && examDaysOf(i) !== undefined, bias) : undefined) ?? pick(fits, bias);
    if (!next) break;
    frontierMinutes += next.estimated_minutes;
    if (examDaysOf(next) !== undefined) examMinutes += next.estimated_minutes;
    const reason =
      examDaysOf(next) !== undefined
        ? examReason(next, "")
        : inp.weekModules.includes(next.module)
          ? `Your focus this week (${next.module})`
          : inp.focusModules.includes(next.module)
            ? `Your focus this week (${next.module})`
            : next.skills.some((s) => front.has(s))
              ? "Next skill on your frontier"
              : "Keep practising";
    add({
      ref: `item:${next.id}`,
      kind: "frontier",
      minutes: next.estimated_minutes,
      reason,
    });
  }
  if (bilingual && !used.has(bilingual.id)) {
    add({
      ref: `item:${bilingual.id}`,
      kind: "translate",
      minutes: bilingual.estimated_minutes,
      reason: examReason(bilingual, bilingual.type === "translate" ? "Bilingual: translate between R and Python" : "SQL practice"),
    });
  }
  if (thinking && !used.has(thinking.id)) {
    add({
      ref: `item:${thinking.id}`,
      kind: "thinking",
      minutes: thinking.estimated_minutes,
      reason: examReason(thinking, "Judgement: think before you code"),
    });
  }

  // Minimum session: a few due cards, then the first practice items, up to 10 minutes.
  const minimum: SessionEntry[] = [];
  let m = 0;
  for (const e of entries.filter((x) => x.kind === "card").slice(0, 4)) {
    minimum.push(e);
    m += e.minutes;
  }
  for (const e of entries.filter((x) => x.kind !== "card")) {
    if (m + e.minutes > MIN_SESSION_MINUTES && minimum.length > 0) continue;
    minimum.push(e);
    m += e.minutes;
  }
  const total = entries.reduce((a, e) => a + e.minutes, 0);
  return { entries, minutes: Math.round(total * 10) / 10, minimum };
}
