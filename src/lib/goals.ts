import type { Goals, Milestone, Module } from "../content/schemas";
import { moduleSummary, type MasteryLevel } from "../planner/mastery";
import type { Attempt, GoalOverride, LabProgress, ProjectProgress } from "../store/db";

export interface GoalContext {
  levels: Map<string, MasteryLevel>;
  modules: Module[];
  labs: LabProgress[];
  projects: ProjectProgress[];
  solvedItems: number;
  overrides: Map<string, GoalOverride>;
}

/** Progress toward a milestone, 0 to 1. */
export function milestoneProgress(trackId: string, m: Milestone, ctx: GoalContext): number {
  const ov = ctx.overrides.get(trackId);
  if (ov?.doneMilestones[m.id]) return 1;
  const c = m.criteria;
  switch (c.kind) {
    case "modules_mastered": {
      const mods = ctx.modules.filter((x) => c.modules?.includes(x.id));
      if (!mods.length) return 0;
      const scores = mods.map((x) => moduleSummary(x.skills.map((s) => s.id), ctx.levels).score);
      return scores.reduce((a, b) => a + b, 0) / scores.length;
    }
    case "labs_done":
      return Math.min(1, ctx.labs.filter((l) => l.completedAt).length / (c.count ?? 1));
    case "projects_done":
      return Math.min(1, ctx.projects.filter((p) => p.status === "done").length / (c.count ?? 1));
    case "items_solved":
      return Math.min(1, ctx.solvedItems / (c.count ?? 1));
    case "manual":
      return 0;
  }
}

export function nextMilestone(track: Goals["tracks"][number], ctx: GoalContext) {
  const ov = ctx.overrides.get(track.id);
  for (const m of track.milestones) {
    const p = milestoneProgress(track.id, m, ctx);
    if (p < 0.999) return { milestone: m, progress: p, target: ov?.targetDates[m.id] ?? m.target };
  }
  return null;
}

export interface WeekStats {
  drillMinutes: number;
  labsDone: number;
  projectHours: number;
  activeDays: Set<string>;
}

export function weekStats(attempts: Attempt[], labs: LabProgress[], projectHoursThisWeek: number, weekStartTs: number): WeekStats {
  const inWeek = attempts.filter((a) => a.timestamp >= weekStartTs && a.kind !== "lab_step");
  const drill = inWeek.reduce((s, a) => s + Math.min(a.durationMs, 20 * 60_000), 0) / 60_000;
  const labsDone = labs.filter((l) => l.completedAt && l.completedAt >= weekStartTs).length;
  return { drillMinutes: Math.round(drill), labsDone, projectHours: projectHoursThisWeek, activeDays: new Set() };
}

export function activeDays(attempts: Attempt[]): Set<string> {
  const out = new Set<string>();
  for (const a of attempts) {
    const d = new Date(a.timestamp);
    out.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  }
  return out;
}

export function weekStartTs(now: number): number {
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
