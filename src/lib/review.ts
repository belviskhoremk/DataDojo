import { getContent } from "../content";
import { computeMastery, masteryAttempts, moduleSummary, overallLevels } from "../planner/mastery";
import { plannedWeekStart, suggestReview, type ReviewMilestone, type ReviewSuggestion } from "../planner/review";
import { DEFAULT_SETTINGS, db, getSettings } from "../store/db";
import { milestoneProgress } from "./goals";
import { projectHoursSince } from "./projects";

const DAY = 86_400_000;

/** Reads progress and settings, and returns the weekly review's suggestions for the week it plans. */
export async function buildReview(now = Date.now()): Promise<{ plannedWeek: string; suggestion: ReviewSuggestion }> {
  const c = getContent();
  const settings = await getSettings();
  const attempts = await db.attempts.toArray();
  const labs = await db.labs.toArray();
  const projects = await db.projects.toArray();
  const overrides = new Map((await db.goals.toArray()).map((o) => [o.trackId, o]));
  const levels = overallLevels(
    computeMastery(
      masteryAttempts(attempts),
      now,
    ),
  );
  const ctx = {
    levels,
    modules: c.modules,
    labs,
    projects,
    solvedItems: new Set(attempts.filter((a) => a.passed && a.kind !== "card").map((a) => a.itemId)).size,
    overrides,
  };

  const milestones: ReviewMilestone[] = [];
  for (const t of c.goals.tracks) {
    const ov = overrides.get(t.id);
    for (const m of t.milestones) {
      milestones.push({
        trackId: t.id,
        title: m.title,
        target: ov?.targetDates[m.id] || m.target,
        progress: milestoneProgress(t.id, m, ctx),
      });
    }
    for (const m of ov?.customMilestones ?? []) {
      milestones.push({
        trackId: t.id,
        title: m.title,
        target: m.target,
        progress: ov?.doneMilestones[m.id] ? 1 : 0,
      });
    }
  }

  const plannedWeek = plannedWeekStart(now);
  const recentDrill = attempts.filter((a) => a.timestamp > now - 7 * DAY && a.kind !== "lab_step");
  const drillDone = Math.round(recentDrill.reduce((s, a) => s + Math.min(a.durationMs, 20 * 60_000), 0) / 60_000);

  const suggestion = suggestReview({
    now,
    attempts: attempts.filter((a) => a.kind !== "lab" && a.kind !== "card"),
    drillTarget: settings.weeklyTargets.drill_minutes,
    drillDone,
    projectHours: projectHoursSince(projects, now - 6 * DAY),
    activeTracks: settings.activeTracks,
    trackWeights: settings.trackWeights,
    defaultWeights: DEFAULT_SETTINGS.trackWeights,
    plannedWeekModules: settings.courseCalendar.find((w) => w.weekStart === plannedWeek)?.modules ?? [],
    exams: settings.events.filter((e) => e.kind === "exam").map((e) => ({ title: e.title, date: e.date, modules: e.modules ?? [] })),
    milestones,
    moduleScores: new Map(
      c.modules.map((m) => [
        m.id,
        moduleSummary(
          m.skills.map((s) => s.id),
          levels,
        ).score,
      ]),
    ),
  });
  return { plannedWeek, suggestion };
}
