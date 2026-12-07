import { getContent } from "../content";
import { applyStartingPoint, computeMastery, masteryAttempts, overallLevels, type MasteryLevel } from "../planner/mastery";
import { generateSession, type PlanHistory, type SessionPlan } from "../planner/session";
import { planWeek, weekStart, localDate, type WeeklyPlan } from "../planner/weekly";
import { db, getSettings, type Settings } from "../store/db";
import { toCardT } from "./cards";

export function weekModules(settings: Settings, now: number): string[] {
  const ws = weekStart(now);
  return settings.courseCalendar.find((w) => w.weekStart === ws)?.modules ?? [];
}

/** Whole days from `now` (local date) to a YYYY-MM-DD date; negative once it has passed. */
export function daysUntil(date: string, now: number): number {
  const [y, m, d] = date.split("-").map(Number);
  const today = new Date(now);
  const a = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - a) / 86_400_000);
}

/** Modules of upcoming exams (today or later), with the days left; the nearest exam wins. */
export function examModules(settings: Settings, now: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of settings.events) {
    if (e.kind !== "exam" || !e.modules?.length) continue;
    const days = daysUntil(e.date, now);
    if (days < 0) continue;
    for (const m of e.modules) out[m] = Math.min(out[m] ?? Infinity, days);
  }
  return out;
}

/** Mastery from attempts, with the learner's starting point (modules they already know) applied. */
function planningLevels(attempts: Parameters<typeof masteryAttempts>[0], settings: Settings, now: number): Map<string, MasteryLevel> {
  const c = getContent();
  const known = new Set(settings.knownModules);
  return applyStartingPoint(
    overallLevels(computeMastery(masteryAttempts(attempts), now)),
    c.skills.filter((s) => known.has(s.module)).map((s) => s.id),
  );
}

const CARRY_DAYS = 3;
const CARRY_KINDS = new Set(["carry", "warmup", "frontier", "translate", "thinking"]);

/**
 * Practice items from the most recent earlier plan (at most three days old) that were neither ticked off
 * nor attempted since. Reviews are not carried: they stay due and come back by themselves.
 */
export async function carryOverItems(now: number): Promise<string[]> {
  const today = localDate(now);
  const prev = (await db.plans.where("date").below(today).reverse().limit(1).toArray())[0];
  if (!prev || daysUntil(prev.date, now) < -CARRY_DAYS) return [];
  const [y, m, d] = prev.date.split("-").map(Number);
  const since = new Date(y, m - 1, d).getTime();
  const attempted = new Set((await db.attempts.where("timestamp").aboveOrEqual(since).toArray()).map((a) => a.itemId));
  return prev.entries
    .filter((e) => CARRY_KINDS.has(e.kind) && e.ref.startsWith("item:") && !prev.completed.includes(e.ref))
    .map((e) => e.ref.slice(5))
    .filter((id) => !attempted.has(id));
}

/** Builds today's session from content and stored progress. */
export async function buildSession(now = Date.now(), minutesOverride?: number, opts: { catchUp?: boolean } = {}): Promise<SessionPlan> {
  const c = getContent();
  const settings = await getSettings();
  const attempts = await db.attempts.toArray();
  const reviews = await db.reviews.toArray();
  const mine = (await db.myCards.orderBy("createdAt").toArray()).map(toCardT);
  const levels = planningLevels(attempts, settings, now);
  const history = new Map<string, PlanHistory>();
  for (const a of attempts) {
    const h = history.get(a.itemId);
    if (!h || h.lastAttempt < a.timestamp) history.set(a.itemId, { lastAttempt: a.timestamp, lastPassed: a.passed });
  }
  return generateSession({
    now,
    minutes: minutesOverride ?? settings.sessionMinutes,
    seed: settings.seed,
    items: c.items,
    cards: [...mine.map((k) => ({ id: k.id, module: k.module, skills: k.skills, tracks: k.tracks, mine: true })), ...c.cards],
    skills: c.skills,
    reviews,
    levels,
    history,
    activeTracks: settings.activeTracks,
    trackWeights: settings.trackWeights,
    weekModules: weekModules(settings, now),
    focusModules: settings.focusModules,
    examModules: examModules(settings, now),
    languageBalance: settings.languageBalance,
    newCardsPerDay: settings.newCardsPerDay,
    reviewShare: opts.catchUp ? 1 : undefined,
    carryOver: await carryOverItems(now),
  });
}

/** Today's plan is generated once a day and kept, so it does not shift while you work. */
export async function todaysPlan(now = Date.now(), regenerate = false, opts: { catchUp?: boolean } = {}) {
  const date = localDate(now);
  const existing = await db.plans.get(date);
  if (existing && !regenerate) return existing;
  const session = await buildSession(now, undefined, opts);
  const plan = {
    date,
    minutes: session.minutes,
    entries: session.entries.map((e) => ({ ref: e.ref, kind: e.kind, reason: e.reason, ...(e.reviewOf ? { reviewOf: e.reviewOf } : {}) })),
    completed: existing?.completed ?? [],
    minimum: session.minimum.map((e) => e.ref),
    catchUp: !!opts.catchUp,
    modules: session.modules,
  };
  await db.plans.put(plan);
  return plan;
}

/** Rebuilds today's plan after a settings change, unless the learner has already started it. */
export async function refreshUnstartedPlan(now = Date.now()) {
  const p = await db.plans.get(localDate(now));
  if (!p || p.completed.length === 0) await todaysPlan(now, true);
}

export async function markPlanDone(ref: string, now = Date.now()) {
  const date = localDate(now);
  const p = await db.plans.get(date);
  if (p && !p.completed.includes(ref)) await db.plans.put({ ...p, completed: [...p.completed, ref] });
}

export async function buildWeek(now = Date.now()): Promise<WeeklyPlan> {
  const c = getContent();
  const settings = await getSettings();
  const attempts = await db.attempts.toArray();
  const levels = planningLevels(attempts, settings, now);
  const labs = await db.labs.toArray();
  const projects = await db.projects.toArray();
  return planWeek({
    now,
    activeTracks: settings.activeTracks,
    trackWeights: settings.trackWeights,
    focusModules: settings.focusModules,
    weekModules: weekModules(settings, now),
    labs: c.labs,
    labsDone: new Set(labs.filter((l) => l.completedAt).map((l) => l.labId)),
    projects: c.projects,
    projectState: new Map(projects.map((p) => [p.projectId, p])),
    modules: c.modules.map((m) => ({ id: m.id, skills: m.skills.map((s) => s.id) })),
    levels,
    targets: settings.weeklyTargets,
  });
}
