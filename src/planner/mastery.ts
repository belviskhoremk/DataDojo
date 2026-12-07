export type MasteryLevel = "new" | "learning" | "practiced" | "mastered";
export const LEVELS: MasteryLevel[] = ["new", "learning", "practiced", "mastered"];
export const levelRank = (l: MasteryLevel) => LEVELS.indexOf(l);

export interface MasteryAttempt {
  itemId: string;
  timestamp: number;
  skills: string[];
  language?: string;
  passed: boolean;
  hintsUsed: number;
  solutionViewed: boolean;
}

export interface SkillMastery {
  skill: string;
  language: string;
  level: MasteryLevel;
  attempts: number;
  cleanItems: number;
  days: number;
  lastFailure?: number;
}

const DAY = 86_400_000;
/** A failure within this window blocks Mastered. */
export const RECENT_FAILURE_DAYS = 7;

/**
 * The attempts that count toward mastery: exercises and deck cards. Lab completions are not graded per
 * skill, and cards the learner wrote (ids starting with "my-") are self-made and self-rated, so they
 * support memory but are not evidence of mastery.
 */
export function masteryAttempts<T extends MasteryAttempt & { kind?: string }>(attempts: T[]): T[] {
  return attempts.filter((a) => a.kind !== "lab" && !a.itemId.startsWith("my-"));
}

function dayKey(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

/**
 * Mastery per skill and language.
 * - Learning: at least one attempt.
 * - Practiced: a clean solve (no hints, no solution), or solves of 2 distinct items.
 * - Mastered: clean solves of at least 3 distinct items, across at least 2 days,
 *   and no failure in the last 7 days.
 */
export function computeMastery(attempts: MasteryAttempt[], now: number): Map<string, SkillMastery> {
  const groups = new Map<string, MasteryAttempt[]>();
  for (const a of attempts) {
    const lang = a.language ?? "any";
    for (const s of a.skills) {
      const k = `${s}|${lang}`;
      const g = groups.get(k);
      if (g) g.push(a);
      else groups.set(k, [a]);
    }
  }
  const out = new Map<string, SkillMastery>();
  for (const [k, list] of groups) {
    const [skill, language] = k.split("|");
    const clean = list.filter((a) => a.passed && a.hintsUsed === 0 && !a.solutionViewed);
    const solved = list.filter((a) => a.passed && !a.solutionViewed);
    const cleanItems = new Set(clean.map((a) => a.itemId)).size;
    const solvedItems = new Set(solved.map((a) => a.itemId)).size;
    const days = new Set(clean.map((a) => dayKey(a.timestamp))).size;
    const failures = list.filter((a) => !a.passed || a.solutionViewed);
    const lastFailure = failures.length ? Math.max(...failures.map((a) => a.timestamp)) : undefined;
    const recentFailure = lastFailure !== undefined && now - lastFailure < RECENT_FAILURE_DAYS * DAY;
    let level: MasteryLevel = "learning";
    if (cleanItems >= 3 && days >= 2 && !recentFailure) level = "mastered";
    else if (cleanItems >= 1 || solvedItems >= 2) level = "practiced";
    out.set(k, { skill, language, level, attempts: list.length, cleanItems, days, lastFailure });
  }
  return out;
}

/**
 * The learner's starting point: skills of modules they already know count as Practiced until their own
 * attempts say otherwise. A skill with any attempt keeps its computed level, so failing an item on a
 * "known" skill brings it back to Learning and onto the frontier.
 */
export function applyStartingPoint(levels: Map<string, MasteryLevel>, knownSkills: string[]): Map<string, MasteryLevel> {
  const out = new Map(levels);
  for (const s of knownSkills) if (!out.has(s)) out.set(s, "practiced");
  return out;
}

/** Best level of a skill across languages. */
export function overallLevels(m: Map<string, SkillMastery>): Map<string, MasteryLevel> {
  const out = new Map<string, MasteryLevel>();
  for (const s of m.values()) {
    const cur = out.get(s.skill);
    if (!cur || levelRank(s.level) > levelRank(cur)) out.set(s.skill, s.level);
  }
  return out;
}

export function levelOf(levels: Map<string, MasteryLevel>, skill: string): MasteryLevel {
  return levels.get(skill) ?? "new";
}

/** Skills whose prerequisites are at least Practiced and that are not Mastered. */
export function frontier(skills: { id: string; prereqs: string[] }[], levels: Map<string, MasteryLevel>): Set<string> {
  const out = new Set<string>();
  for (const s of skills) {
    const lvl = levelOf(levels, s.id);
    if (lvl === "mastered") continue;
    if (s.prereqs.every((p) => levelRank(levelOf(levels, p)) >= levelRank("practiced"))) out.add(s.id);
  }
  return out;
}

/** Share of a module's skills at each level. */
export function moduleSummary(skillIds: string[], levels: Map<string, MasteryLevel>) {
  const counts: Record<MasteryLevel, number> = { new: 0, learning: 0, practiced: 0, mastered: 0 };
  for (const s of skillIds) counts[levelOf(levels, s)] += 1;
  const total = skillIds.length || 1;
  const score = (counts.learning * 0.25 + counts.practiced * 0.6 + counts.mastered) / total;
  return { counts, score };
}
