import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { getContent } from "../content";
import { PageHeader, ProgressBar, TrackBadge } from "../components/ui";
import { milestoneProgress } from "../lib/goals";
import { buildWeek } from "../lib/plan";
import { useProgress, useSettingsOrDefault } from "../lib/progress";
import { weekStart, type WeeklyPlan } from "../planner/weekly";
import { db, saveSettings, type GoalOverride } from "../store/db";
import { SemesterView } from "./SemesterView";
import { WeeklyReviewForm } from "./WeeklyReview";

function emptyOverride(trackId: string): GoalOverride {
  return { trackId, targetDates: {}, doneMilestones: {}, customMilestones: [], note: "" };
}

export function GoalsPage() {
  const c = getContent();
  const settings = useSettingsOrDefault();
  const progress = useProgress();
  const overrides = useLiveQuery(() => db.goals.toArray(), []);
  const labs = useLiveQuery(() => db.labs.toArray(), []);
  const projects = useLiveQuery(() => db.projects.toArray(), []);
  const reviews = useLiveQuery(() => db.weeklyReviews.orderBy("weekStart").reverse().toArray(), []);
  const [week, setWeek] = useState<WeeklyPlan | null>(null);
  const focusKey = settings.focusModules.join();
  const tracksKey = settings.activeTracks.join();
  useEffect(() => {
    buildWeek().then(setWeek);
  }, [focusKey, tracksKey]);

  const ovMap = new Map((overrides ?? []).map((o) => [o.trackId, o]));
  const ctx = progress && labs && projects ? { levels: progress.levels, modules: c.modules, labs, projects, solvedItems: progress.solvedItems.size, overrides: ovMap } : null;
  const datedMilestones = ctx
    ? c.goals.tracks
        .filter((t) => settings.activeTracks.includes(t.id))
        .flatMap((t) => {
          const ov = ovMap.get(t.id);
          return [
            ...t.milestones.map((m) => ({ id: m.id, trackId: t.id, title: m.title, target: ov?.targetDates[m.id] || m.target, progress: milestoneProgress(t.id, m, ctx) })),
            ...(ov?.customMilestones ?? []).map((m) => ({ id: m.id, trackId: t.id, title: m.title, target: m.target, progress: ov?.doneMilestones[m.id] ? 1 : 0 })),
          ];
        })
    : [];
  const openProjects = (projects ?? [])
    .filter((p) => p.status === "in_progress")
    .map((p) => {
      const meta = c.projects.find((x) => x.id === p.projectId);
      return { title: meta?.title ?? p.projectId, next: meta?.milestones.find((m) => !p.milestones[m.id])?.title };
    });
  const update = async (trackId: string, patch: Partial<GoalOverride>) => {
    const cur = ovMap.get(trackId) ?? emptyOverride(trackId);
    await db.goals.put({ ...cur, ...patch });
  };

  return (
    <div className="space-y-8">
      <PageHeader title="Goals and plan" subtitle="Four goal tracks with milestones. The daily plan pulls practice from the active ones. The default tracks reflect the author's own objectives: set dates and your own milestones here, choose active tracks in Settings, or rewrite them in content/goals.yaml (see docs/CUSTOMIZE.md)." />

      <div className="grid gap-4 lg:grid-cols-2">
        {c.goals.tracks.map((t) => {
          const ov = ovMap.get(t.id) ?? emptyOverride(t.id);
          const active = settings.activeTracks.includes(t.id);
          return (
            <section key={t.id} className={`panel space-y-3 p-4 ${active ? "" : "opacity-60"}`} aria-labelledby={`t-${t.id}`}>
              <div className="flex items-start justify-between gap-2">
                <h2 id={`t-${t.id}`} className="font-semibold">
                  <TrackBadge id={t.id} /> {t.title}
                </h2>
                <label className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => saveSettings({ activeTracks: e.target.checked ? [...settings.activeTracks, t.id] : settings.activeTracks.filter((x) => x !== t.id) })}
                  />
                  Active
                </label>
              </div>
              <p className="muted text-sm">{t.why}</p>
              <ol className="space-y-3">
                {t.milestones.map((m) => {
                  const p = ctx ? milestoneProgress(t.id, m, ctx) : 0;
                  return (
                    <li key={m.id} className="text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={p >= 0.999 ? "line-through opacity-70" : "font-medium"}>{m.title}</span>
                        <span className="flex items-center gap-2">
                          <input
                            type="date"
                            className="input w-auto py-0.5 text-xs"
                            aria-label={`Target date for ${m.title}`}
                            value={ov.targetDates[m.id] ?? m.target ?? ""}
                            onChange={(e) => update(t.id, { targetDates: { ...ov.targetDates, [m.id]: e.target.value } })}
                          />
                          <label className="flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={!!ov.doneMilestones[m.id]}
                              onChange={(e) => update(t.id, { doneMilestones: { ...ov.doneMilestones, [m.id]: e.target.checked ? Date.now() : 0 } })}
                            />
                            Done
                          </label>
                        </span>
                      </div>
                      {m.description && <div className="muted text-xs">{m.description}</div>}
                      <div className="mt-1">
                        <ProgressBar value={p} label={`Progress on ${m.title}`} />
                      </div>
                    </li>
                  );
                })}
              </ol>
              <label className="block text-xs">
                Notes
                <textarea className="input mt-1" rows={2} value={ov.note} onChange={(e) => update(t.id, { note: e.target.value })} />
              </label>
            </section>
          );
        })}
      </div>

      <section className="panel space-y-3 p-4" aria-labelledby="week-plan">
        <h2 id="week-plan" className="font-semibold">
          This week's plan
        </h2>
        {week ? (
          <ul className="space-y-1 text-sm">
            <li>
              Targets: {week.targets.drill_minutes} drill minutes, {week.targets.labs} lab(s), {week.targets.project_hours} project hours.
            </li>
            {week.labs.map((l) => (
              <li key={l.id}>
                Lab: <a className="text-[var(--accent)] underline" href={`/labs/${l.id}`}>{l.title}</a> <span className="muted">({l.reason})</span>
              </li>
            ))}
            {week.project && (
              <li>
                Project: <a className="text-[var(--accent)] underline" href={`/projects/${week.project.id}`}>{week.project.title}</a>
                {week.project.milestone ? `, next milestone: ${week.project.milestone.title}` : ""} <span className="muted">({week.project.reason})</span>
              </li>
            )}
            {week.focusModules.length > 0 && <li>Focus modules: {week.focusModules.join(", ")}</li>}
          </ul>
        ) : (
          <div className="muted text-sm">Planning...</div>
        )}
      </section>

      <WeeklyReviewForm existing={reviews?.find((r) => r.weekStart === weekStart(Date.now()))} />

      {reviews && reviews.length > 0 && (
        <section className="panel p-4">
          <h2 className="mb-2 font-semibold">Past reviews</h2>
          <ul className="space-y-2 text-sm">
            {reviews.map((r) => (
              <li key={r.weekStart}>
                <span className="num font-medium">Week of {r.weekStart}</span>: {r.focus || "no focus written"}
                {r.focusModules.length ? <span className="muted"> (focus {r.focusModules.join(", ")})</span> : null}
                {r.applied?.trackWeights && (
                  <span className="muted">
                    , weights {Object.entries(r.applied.trackWeights).map(([t, w]) => `${t} ${w.toFixed(1)}`).join(", ")}
                  </span>
                )}
                {r.applied?.drillMinutes && <span className="muted">, drill target {r.applied.drillMinutes} min</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <SemesterView milestones={datedMilestones} openProjects={openProjects} />
    </div>
  );
}
