import { moduleSummary, type MasteryLevel } from "./mastery";

export interface WeeklyInput {
  now: number;
  activeTracks: string[];
  trackWeights: Record<string, number>;
  focusModules: string[];
  weekModules: string[];
  labs: { id: string; title: string; tracks: string[]; modules: string[]; estimated_minutes: number }[];
  labsDone: Set<string>;
  projects: { id: string; title: string; tracks: string[]; milestones: { id: string; title: string }[]; estimated_hours: number }[];
  projectState: Map<string, { status: string; milestones: Record<string, number | undefined> }>;
  modules: { id: string; skills: string[] }[];
  levels: Map<string, MasteryLevel>;
  targets: { drill_minutes: number; labs: number; project_hours: number };
}

export interface WeeklyPlan {
  labs: { id: string; title: string; reason: string }[];
  project?: { id: string; title: string; milestone?: { id: string; title: string }; reason: string };
  focusModules: string[];
  targets: WeeklyInput["targets"];
}

function trackScore(tracks: string[], inp: WeeklyInput): number {
  return tracks.filter((t) => inp.activeTracks.includes(t)).reduce((a, t) => a + (inp.trackWeights[t] ?? 1), 0);
}

/**
 * Proposes the week: lab(s) that fit the active tracks and current skill level,
 * and the next project milestone (continuing an open project first).
 */
export function planWeek(inp: WeeklyInput): WeeklyPlan {
  const moduleScore = new Map(inp.modules.map((m) => [m.id, moduleSummary(m.skills, inp.levels).score]));
  const readiness = (mods: string[]) => mods.reduce((a, m) => a + (moduleScore.get(m) ?? 0), 0) / Math.max(1, mods.length);

  const labs = inp.labs
    .filter((l) => !inp.labsDone.has(l.id))
    .map((l) => {
      let score = trackScore(l.tracks, inp);
      score *= 0.5 + readiness(l.modules);
      if (l.modules.some((m) => inp.focusModules.includes(m))) score *= 1.5;
      if (l.modules.some((m) => inp.weekModules.includes(m))) score *= 1.5;
      return { l, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.l.id.localeCompare(b.l.id))
    .slice(0, Math.max(1, inp.targets.labs))
    .map(({ l }) => ({
      id: l.id,
      title: l.title,
      reason: l.modules.some((m) => inp.focusModules.includes(m))
        ? "Matches your focus for the week"
        : readiness(l.modules) > 0.4
          ? "You have practised most of the skills it needs"
          : "Serves your active goal tracks",
    }));

  let project: WeeklyPlan["project"];
  const open = inp.projects.filter((p) => inp.projectState.get(p.id)?.status === "in_progress");
  if (open.length) {
    const p = open.sort((a, b) => trackScore(b.tracks, inp) - trackScore(a.tracks, inp))[0];
    const st = inp.projectState.get(p.id)!;
    const next = p.milestones.find((m) => !st.milestones[m.id]);
    project = { id: p.id, title: p.title, milestone: next, reason: next ? "Next milestone of your open project" : "All milestones done: log the final links" };
  } else {
    const candidates = inp.projects
      .filter((p) => (inp.projectState.get(p.id)?.status ?? "not_started") === "not_started")
      .sort((a, b) => trackScore(b.tracks, inp) - trackScore(a.tracks, inp) || a.id.localeCompare(b.id));
    const p = candidates[0];
    if (p) project = { id: p.id, title: p.title, milestone: p.milestones[0], reason: "Start a project for your highest-weight track" };
  }

  return { labs, project, focusModules: inp.focusModules, targets: inp.targets };
}

/** Monday of the week containing `ts`, as YYYY-MM-DD (local time). */
export function weekStart(ts: number): string {
  const d = new Date(ts);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function localDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Streak of consecutive days with practice, ending today or yesterday. */
export function streak(activeDays: Set<string>, now: number): number {
  let n = 0;
  const d = new Date(now);
  if (!activeDays.has(localDate(d.getTime()))) d.setDate(d.getDate() - 1);
  while (activeDays.has(localDate(d.getTime()))) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
