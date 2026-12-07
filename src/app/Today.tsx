import { useLiveQuery } from "dexie-react-hooks";
import { projectHoursSince } from "../lib/projects";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getContent } from "../content";
import { activeDays, nextMilestone, weekStartTs, weekStats } from "../lib/goals";
import { buildWeek, daysUntil, todaysPlan } from "../lib/plan";
import { useCardLookup } from "../lib/cards";
import { CARD_MINUTES, DEFAULT_REVIEW_SHARE, EXAM_WINDOW_DAYS } from "../planner/session";
import { useProgress, useSettings, useSettingsOrDefault } from "../lib/progress";
import { StartingPointPicker } from "../components/StartingPoint";
import { streak } from "../planner/weekly";
import type { WeeklyPlan } from "../planner/weekly";
import { db, saveSettings, type DayPlan } from "../store/db";
import { LangBadge, PageHeader, ProgressBar, Stat, StatStrip } from "../components/ui";

const KIND_LABEL: Record<string, string> = {
  card: "Card",
  new_card: "New card",
  carry: "Carried over",
  review: "Review",
  warmup: "Warm-up",
  frontier: "New practice",
  translate: "Bilingual",
  thinking: "Judgement",
};

export function TodayPage() {
  const c = getContent();
  const settings = useSettingsOrDefault();
  const stored = useSettings();
  const [pickStart, setPickStart] = useState(false);
  const progress = useProgress();
  const [plan, setPlan] = useState<(DayPlan & { minimum?: string[] }) | null>(null);
  const [week, setWeek] = useState<WeeklyPlan | null>(null);
  const labs = useLiveQuery(() => db.labs.toArray(), []);
  const projects = useLiveQuery(() => db.projects.toArray(), []);
  const overrides = useLiveQuery(() => db.goals.toArray(), []);
  const livePlan = useLiveQuery(() => (plan ? db.plans.get(plan.date) : undefined), [plan?.date]);

  const tracksKey = settings.activeTracks.join();
  useEffect(() => {
    todaysPlan().then(setPlan);
    buildWeek().then(setWeek);
  }, [settings.sessionMinutes, tracksKey]);

  const shown = livePlan ?? plan;
  const now = Date.now();
  const stats = useMemo(() => {
    if (!progress || !labs) return null;
    return weekStats(progress.attempts, labs, 0, weekStartTs(now));
  }, [progress, labs, now]);
  const projectHours = useMemo(() => projectHoursSince(projects ?? [], weekStartTs(now)), [projects, now]);
  const days = useMemo(() => (progress ? activeDays(progress.attempts) : new Set<string>()), [progress]);
  const exams = settings.events
    .filter((e) => e.kind === "exam")
    .map((e) => ({ ...e, days: daysUntil(e.date, now) }))
    .filter((e) => e.days >= 0 && e.days <= EXAM_WINDOW_DAYS)
    .sort((a, b) => a.days - b.days);
  const dueReviews = useLiveQuery(() => db.reviews.where("due").belowOrEqual(Date.now()).toArray(), []);
  const dueCount = dueReviews?.length;
  const cardOf = useCardLookup();
  // Minutes of due reviews against what a normal plan gives them: show a catch-up option when far behind.
  const dueMinutes = (dueReviews ?? []).reduce((a, r) => a + (r.kind === "card" ? CARD_MINUTES : (c.byId.item.get(r.itemId)?.estimated_minutes ?? 0)), 0);
  const reviewRoom = Math.max(10, settings.sessionMinutes) * DEFAULT_REVIEW_SHARE;
  const behind = dueMinutes > reviewRoom * 2 && !(shown?.catchUp);

  const describe = (ref: string) => {
    const [kind, id] = ref.split(":");
    if (kind === "card") {
      const card = cardOf?.(id);
      return { title: card ? card.front.slice(0, 80) : id, lang: undefined as string | undefined, minutes: CARD_MINUTES, href: "/cards" };
    }
    const it = c.byId.item.get(id);
    return { title: it?.title ?? id, lang: it?.language, minutes: it?.estimated_minutes ?? 0, href: `/exercise/${id}` };
  };

  const goalCtx = progress && labs && projects && overrides
    ? { levels: progress.levels, modules: c.modules, labs, projects, solvedItems: progress.solvedItems.size, overrides: new Map(overrides.map((o) => [o.trackId, o])) }
    : null;

  const remaining = shown ? shown.entries.filter((e) => !shown.completed.includes(e.ref)) : [];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Today"
        subtitle={new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
        actions={
          <>
            <Link to="/session?min=1" className="btn">
              10 minute minimum
            </Link>
            <Link to="/session" className="btn btn-primary" data-testid="start-session">
              {shown && shown.completed.length ? "Continue session" : "Start session"}
            </Link>
          </>
        }
      />

      {exams.length > 0 && (
        <ul className="space-y-1" aria-label="Upcoming exams">
          {exams.map((e) => (
            <li key={e.id} className="border-l-[3px] border-[var(--bad)] pl-3 text-sm">
              <span className="font-semibold">
                {e.title} {e.days === 0 ? "today" : e.days === 1 ? "tomorrow" : `in ${e.days} days`}
              </span>
              {e.modules?.length ? (
                <span className="muted">
                  . Sessions favour {e.modules.join(", ")}; if you added the exam today, regenerate the plan below.
                </span>
              ) : (
                <span className="muted">. Add the modules it covers on the Goals page so sessions can prepare you.</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {stored && !stored.startingPointSet && (
        <section className="panel space-y-3 p-4" aria-labelledby="start-h" data-testid="starting-point-prompt">
          <h2 id="start-h" className="font-semibold">
            Where do you start?
          </h2>
          <p className="muted text-sm">
            The plan starts at the very first module unless you tell it what you already know. Tick the modules you are comfortable with
            and today&apos;s plan starts after them. You can change this any time in Settings.
          </p>
          {pickStart ? (
            <StartingPointPicker compact />
          ) : (
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={() => setPickStart(true)}>
                Choose what I already know
              </button>
              <button className="btn" onClick={() => saveSettings({ startingPointSet: true })}>
                Start from the beginning
              </button>
            </div>
          )}
        </section>
      )}

      {behind && (
        <div className="border-l-[3px] border-[var(--accent)] pl-3 text-sm" role="status">
          <span className="font-semibold">
            {dueCount} reviews are due (about {Math.round(dueMinutes)} minutes), more than a normal plan holds.
          </span>{" "}
          <span className="muted">A catch-up plan gives today&apos;s whole session to reviews, most overdue first, so you can clear the backlog before it grows.</span>{" "}
          <button className="btn mt-1 text-xs" onClick={() => todaysPlan(Date.now(), true, { catchUp: true }).then(setPlan)} data-testid="catch-up">
            Make today a catch-up session
          </button>
        </div>
      )}

      <StatStrip>
        <Stat label="Streak" value={`${streak(days, now)} days`} hint="A 10 minute session keeps it going" />
        <Stat label="Due reviews" value={dueCount ?? "..."} hint="Cards and exercises scheduled by FSRS" />
        <Stat label="Today's plan" value={shown ? `${Math.round(shown.minutes)} min` : "..."} hint={`${remaining.length} of ${shown?.entries.length ?? 0} left`} />
        <Stat label="Items solved" value={progress?.solvedItems.size ?? "..."} hint={`of ${c.items.length} exercises`} />
      </StatStrip>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="plan-h" className="panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="plan-h" className="font-semibold">
              Plan for today
            </h2>
            <button className="btn btn-ghost text-xs" onClick={() => todaysPlan(Date.now(), true).then(setPlan)}>
              Regenerate
            </button>
          </div>
          {shown?.modules?.length ? (
            <p className="muted -mt-1 mb-3 text-sm" data-testid="day-modules">
              New practice today comes from{" "}
              {shown.modules.map((m, i) => (
                <span key={m}>
                  {i > 0 && " and "}
                  <Link to={`/learn/${m}`} className="text-[var(--text)] hover:underline">
                    {m} {c.byId.module.get(m)?.title ?? ""}
                  </Link>
                </span>
              ))}
              .
            </p>
          ) : null}
          {!shown ? (
            <div className="muted text-sm">Building your plan...</div>
          ) : shown.entries.length === 0 ? (
            <div className="muted text-sm">Nothing to plan yet. Check that goal tracks are active in Settings.</div>
          ) : (
            <ol className="divide-y divide-[var(--border)]">
              {shown.entries.map((e) => {
                const d = describe(e.ref);
                const done = shown.completed.includes(e.ref);
                return (
                  <li key={e.ref} className={`flex items-center gap-3 py-2 text-sm ${done ? "opacity-50" : ""}`}>
                    <span className="chip w-24 justify-center">{KIND_LABEL[e.kind] ?? e.kind}</span>
                    {d.lang && <LangBadge lang={d.lang} />}
                    <Link to={d.href} className="min-w-0 flex-1 truncate hover:underline">
                      {done && <span className="sr-only">Done: </span>}
                      {d.title}
                    </Link>
                    <span className="muted hidden text-xs md:inline">{e.reason}</span>
                    <span className="muted w-12 text-right text-xs">{d.minutes < 1 ? "<1" : Math.round(d.minutes)} min</span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <div className="space-y-6">
          <section className="panel space-y-3 p-4" aria-labelledby="week-h">
            <h2 id="week-h" className="font-semibold">
              This week
            </h2>
            <Target label="Drill minutes" value={stats?.drillMinutes ?? 0} target={settings.weeklyTargets.drill_minutes} />
            <Target label="Labs" value={stats?.labsDone ?? 0} target={settings.weeklyTargets.labs} />
            <Target label="Project hours" value={projectHours} target={settings.weeklyTargets.project_hours} />
            {week && (
              <div className="space-y-1 pt-2 text-sm">
                {week.labs.map((l) => (
                  <div key={l.id}>
                    Lab:{" "}
                    <Link className="text-[var(--accent)] underline" to={`/labs/${l.id}`}>
                      {l.title}
                    </Link>{" "}
                    <span className="muted text-xs">({l.reason})</span>
                  </div>
                ))}
                {week.project && (
                  <div>
                    Project:{" "}
                    <Link className="text-[var(--accent)] underline" to={`/projects/${week.project.id}`}>
                      {week.project.title}
                    </Link>
                    {week.project.milestone && <span>, milestone "{week.project.milestone.title}"</span>}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="panel space-y-3 p-4" aria-labelledby="goals-h">
            <h2 id="goals-h" className="font-semibold">
              Next milestones
            </h2>
            {goalCtx &&
              c.goals.tracks
                .filter((t) => settings.activeTracks.includes(t.id))
                .map((t) => {
                  const n = nextMilestone(t, goalCtx);
                  return (
                    <div key={t.id} className="text-sm">
                      <div className="flex justify-between">
                        <span className="font-medium">
                          {t.id}. {t.title}
                        </span>
                        {n?.target && <span className="muted text-xs">by {n.target}</span>}
                      </div>
                      <div className="muted mb-1 text-xs">{n ? n.milestone.title : "All milestones reached"}</div>
                      <ProgressBar value={n?.progress ?? 1} label={`Progress toward ${n?.milestone.title ?? t.title}`} />
                    </div>
                  );
                })}
            <Link to="/goals" className="text-sm text-[var(--accent)] underline">
              Goals and weekly review
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}

function Target({ label, value, target }: { label: string; value: number; target: number }) {
  return (
    <div className="text-sm">
      <div className="mb-1 flex justify-between">
        <span>{label}</span>
        <span className="muted">
          {Math.round(value * 10) / 10} / {target}
        </span>
      </div>
      <ProgressBar value={target ? value / target : 0} label={`${label}: ${value} of ${target}`} />
    </div>
  );
}
