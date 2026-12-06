import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import type { Grade } from "ts-fsrs";
import type { CardT, ItemT } from "../content/parse";
import type { CheckResult } from "../grading/grade";
import { outcomeLabel, outcomeToRating, schedule } from "../planner/fsrs";
import { computeMastery, masteryAttempts, overallLevels, type MasteryLevel, type SkillMastery } from "../planner/mastery";
import { localDate } from "../planner/weekly";
import { db, DEFAULT_SETTINGS, type Attempt, type Settings } from "../store/db";

export interface ItemAttemptInput {
  item: ItemT;
  code?: string;
  answer?: string;
  checks?: CheckResult[];
  passed: boolean;
  firstTry: boolean;
  hintsUsed: number;
  retries: number;
  solutionViewed: boolean;
  gaveUp: boolean;
  durationMs: number;
  selfRating?: Grade;
  sessionId?: string;
  examId?: string;
}

/** The due exercise that `itemId` stands in for in today's plan, if any. */
async function standInFor(itemId: string, now: Date): Promise<string | undefined> {
  const plan = await db.plans.get(localDate(now.getTime()));
  return plan?.entries.find((e) => e.ref === `item:${itemId}` && e.reviewOf)?.reviewOf;
}

/** Stores the attempt and updates the item's spaced repetition schedule. */
export async function recordItemAttempt(a: ItemAttemptInput, now = new Date()): Promise<Attempt> {
  const o = {
    passed: a.passed,
    firstTry: a.firstTry,
    hintsUsed: a.hintsUsed,
    solutionViewed: a.solutionViewed,
    gaveUp: a.gaveUp,
    durationMs: a.durationMs,
    estimatedMinutes: a.item.estimated_minutes,
    selfRating: a.selfRating,
  };
  const rating = outcomeToRating(o);
  const attempt: Attempt = {
    itemId: a.item.id,
    kind: a.examId ? "exam" : "item",
    timestamp: now.getTime(),
    language: a.item.language,
    module: a.item.module,
    skills: a.item.skills,
    code: a.code,
    answer: a.answer,
    checks: a.checks,
    passed: a.passed,
    hintsUsed: a.hintsUsed,
    retries: a.retries,
    solutionViewed: a.solutionViewed,
    durationMs: a.durationMs,
    rating,
    outcome: outcomeLabel(o),
    sessionId: a.sessionId,
    examId: a.examId,
  };
  await db.transaction("rw", db.attempts, db.reviews, db.plans, async () => {
    attempt.id = await db.attempts.add(attempt);
    const prev = await db.reviews.get(a.item.id);
    // A stand-in review (another exercise on the same skill) moves the schedule of the exercise that was
    // due. The stand-in only gets its own schedule if it already had one, so reviews do not multiply.
    const reviewOf = a.examId ? undefined : await standInFor(a.item.id, now);
    if (reviewOf) {
      const orig = await db.reviews.get(reviewOf);
      await db.reviews.put(schedule(orig, reviewOf, "item", rating, now));
      if (prev) await db.reviews.put(schedule(prev, a.item.id, "item", rating, now));
    } else {
      await db.reviews.put(schedule(prev, a.item.id, "item", rating, now));
    }
  });
  return attempt;
}

export async function recordCardReview(card: CardT, rating: Grade, durationMs: number, sessionId?: string, now = new Date()) {
  await db.transaction("rw", db.attempts, db.reviews, async () => {
    await db.attempts.add({
      itemId: card.id,
      kind: "card",
      timestamp: now.getTime(),
      module: card.module,
      skills: card.skills,
      passed: rating >= 3,
      hintsUsed: 0,
      retries: 0,
      solutionViewed: false,
      durationMs,
      rating,
      outcome: "self_rated",
      sessionId,
    });
    const prev = await db.reviews.get(card.id);
    await db.reviews.put(schedule(prev, card.id, "card", rating, now));
  });
}

export function useAttempts(): Attempt[] | undefined {
  return useLiveQuery(() => db.attempts.toArray(), []);
}

export interface ProgressData {
  attempts: Attempt[];
  mastery: Map<string, SkillMastery>;
  levels: Map<string, MasteryLevel>;
  solvedItems: Set<string>;
  lastByItem: Map<string, Attempt>;
}

/** Everything progress views need, computed from stored attempts. */
export function useProgress(): ProgressData | undefined {
  const attempts = useAttempts();
  return useMemo(() => {
    if (!attempts) return undefined;
    // Cards count toward mastery of their skills in every language ("any").
    const forMastery = masteryAttempts(attempts);
    const mastery = computeMastery(forMastery, Date.now());
    const levels = overallLevels(mastery);
    const solvedItems = new Set(attempts.filter((a) => a.passed && a.kind !== "card").map((a) => a.itemId));
    const lastByItem = new Map<string, Attempt>();
    for (const a of attempts) {
      const cur = lastByItem.get(a.itemId);
      if (!cur || cur.timestamp < a.timestamp) lastByItem.set(a.itemId, a);
    }
    return { attempts, mastery, levels, solvedItems, lastByItem };
  }, [attempts]);
}

export function useSettings(): Settings | undefined {
  const s = useLiveQuery(() => db.settings.get("settings").then((x) => x ?? null), []);
  return useMemo(() => (s === undefined ? undefined : { ...DEFAULT_SETTINGS, ...(s ?? {}) }), [s]);
}

/** Like useSettings, but returns defaults while loading. */
export function useSettingsOrDefault(): Settings {
  return useSettings() ?? DEFAULT_SETTINGS;
}
