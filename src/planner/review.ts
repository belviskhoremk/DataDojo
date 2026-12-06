/**
 * Weekly review suggestions. Pure: reads what happened in the last seven days and what is coming,
 * and proposes next week's focus modules, track weights and drill target, each with a reason.
 * The learner decides what to apply; nothing here changes settings by itself.
 */

const DAY = 86_400_000;

export interface ReviewAttempt {
  module?: string;
  timestamp: number;
  passed: boolean;
  hintsUsed: number;
  solutionViewed: boolean;
}

export interface ReviewMilestone {
  trackId: string;
  title: string;
  /** Target date YYYY-MM-DD, if set. */
  target?: string;
  /** 0 to 1. */
  progress: number;
}

export interface ReviewInput {
  now: number;
  attempts: ReviewAttempt[];
  drillTarget: number;
  /** Drill minutes done in the last seven days. */
  drillDone: number;
  /** Project hours logged in the last seven days. */
  projectHours?: number;
  activeTracks: string[];
  trackWeights: Record<string, number>;
  defaultWeights: Record<string, number>;
  /** Modules on the course calendar for the week being planned. */
  plannedWeekModules: string[];
  exams: { title: string; date: string; modules: string[] }[];
  milestones: ReviewMilestone[];
  /** Mastery score per module, 0 to 1. */
  moduleScores: Map<string, number>;
}

export interface FocusSuggestion {
  module: string;
  reason: string;
}

export interface WeightChange {
  track: string;
  from: number;
  to: number;
  reason: string;
}

export interface ReviewSuggestion {
  week: {
    attempts: number;
    passRate: number | null;
    drillDone: number;
    drillTarget: number;
    projectHours: number;
  };
  focus: FocusSuggestion[];
  weights: WeightChange[];
  drillTarget?: { from: number; to: number; reason: string };
  notes: string[];
}

export const MAX_FOCUS = 3;
export const WEIGHT_MIN = 0.3;
export const WEIGHT_MAX = 2.5;

const round1 = (x: number) => Math.round(x * 10) / 10;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Days from the local date of `now` to a YYYY-MM-DD date. */
function daysTo(date: string, now: number): number {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(now);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / DAY);
}

export function suggestReview(inp: ReviewInput): ReviewSuggestion {
  const recent = inp.attempts.filter((a) => a.timestamp > inp.now - 7 * DAY && a.timestamp <= inp.now);
  const clean = (a: ReviewAttempt) => a.passed && a.hintsUsed === 0 && !a.solutionViewed;
  const passRate = recent.length ? recent.filter(clean).length / recent.length : null;
  const notes: string[] = [];

  // Focus: exams first, then the course calendar, then weak spots, at most MAX_FOCUS modules.
  const focus: FocusSuggestion[] = [];
  const addFocus = (module: string, reason: string) => {
    if (focus.length < MAX_FOCUS && !focus.some((f) => f.module === module)) focus.push({ module, reason });
  };
  const exams = inp.exams
    .map((e) => ({ ...e, days: daysTo(e.date, inp.now) }))
    .filter((e) => e.days >= 0 && e.days <= 21)
    .sort((a, b) => a.days - b.days);
  for (const e of exams) {
    // Revise the weakest covered modules first.
    const weakest = [...e.modules].sort((a, b) => (inp.moduleScores.get(a) ?? 0) - (inp.moduleScores.get(b) ?? 0));
    for (const m of weakest) {
      if ((inp.moduleScores.get(m) ?? 0) < 0.75) addFocus(m, `${e.title} in ${e.days} day${e.days === 1 ? "" : "s"}`);
    }
  }
  for (const m of inp.plannedWeekModules) addFocus(m, "On the course calendar for the week");
  const byModule = new Map<string, { n: number; failed: number }>();
  for (const a of recent) {
    if (!a.module) continue;
    const s = byModule.get(a.module) ?? { n: 0, failed: 0 };
    s.n += 1;
    if (!clean(a)) s.failed += 1;
    byModule.set(a.module, s);
  }
  [...byModule.entries()]
    .filter(([, s]) => s.n >= 3 && s.failed / s.n >= 0.4)
    .sort((a, b) => b[1].failed / b[1].n - a[1].failed / a[1].n || a[0].localeCompare(b[0]))
    .forEach(([m, s]) => addFocus(m, `${s.failed} of ${s.n} attempts needed help or failed last week`));

  // Track weights: pressure from active milestones that are behind their target date.
  const weights: WeightChange[] = [];
  for (const track of inp.activeTracks) {
    const from = inp.trackWeights[track] ?? 1;
    const base = inp.defaultWeights[track] ?? 1;
    let pressure = 0;
    let why = "";
    for (const m of inp.milestones.filter((x) => x.trackId === track && x.target && x.progress < 0.999)) {
      const days = daysTo(m.target!, inp.now);
      if (days < 0) {
        notes.push(`"${m.title}" passed its target date (${m.target}) at ${Math.round(m.progress * 100)}%. Set a new date or drop it.`);
        continue;
      }
      // Remaining work per week left, relative to an even pace of 10% per week.
      const p = (1 - m.progress) / Math.max(1, days / 7) / 0.1;
      if (p > pressure) {
        pressure = p;
        why = `"${m.title}" is ${Math.round(m.progress * 100)}% done with ${days} days left`;
      }
    }
    let to: number;
    if (pressure > 1) to = clamp(from * Math.min(1.5, 1 + 0.25 * (pressure - 1)), WEIGHT_MIN, WEIGHT_MAX);
    else to = from + (base - from) * 0.3; // no pressure: drift back toward the default
    to = round1(to);
    if (Math.abs(to - from) >= 0.1) {
      weights.push({
        track,
        from,
        to,
        reason: pressure > 1 ? why : `No milestone is behind schedule: back toward the default ${base}`,
      });
    }
  }

  // Drill target: one you meet beats one you miss; raise it gently when it is easy.
  let drillTarget: ReviewSuggestion["drillTarget"];
  const t = inp.drillTarget;
  // An empty week is a pause, not evidence the target is too high: the note below covers restarting.
  if (t > 0 && inp.drillDone > 0 && inp.drillDone < 0.5 * t) {
    const to = Math.max(60, Math.round((inp.drillDone * 1.25) / 10) * 10);
    if (to < t)
      drillTarget = {
        from: t,
        to,
        reason: `You did ${inp.drillDone} of ${t} minutes. A target you meet keeps the habit going.`,
      };
  } else if (t > 0 && inp.drillDone >= 1.2 * t) {
    const to = Math.round((t * 1.15) / 10) * 10;
    if (to > t)
      drillTarget = {
        from: t,
        to,
        reason: `You did ${inp.drillDone} minutes, above the ${t} minute target.`,
      };
  }

  if (!recent.length) notes.push("No practice was recorded in the last seven days. A 10 minute minimum day is enough to restart.");
  return {
    week: {
      attempts: recent.length,
      passRate,
      drillDone: inp.drillDone,
      drillTarget: t,
      projectHours: inp.projectHours ?? 0,
    },
    focus,
    weights,
    drillTarget,
    notes,
  };
}

/** Monday (YYYY-MM-DD) of the week a review on `now` plans: next week from Friday on, else this week. */
export function plannedWeekStart(now: number): string {
  const d = new Date(now);
  const dow = (d.getDay() + 6) % 7; // 0 = Monday
  d.setDate(d.getDate() - dow + (dow >= 4 ? 7 : 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
