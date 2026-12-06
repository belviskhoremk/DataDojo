import { useState } from "react";
import { getContent } from "../content";
import { TrackBadge } from "../components/ui";
import { daysUntil } from "../lib/plan";
import { useSettingsOrDefault } from "../lib/progress";
import type { ReviewMilestone } from "../planner/review";
import { weekStart } from "../planner/weekly";
import { saveSettings, type SemesterEvent } from "../store/db";

const DAY = 86_400_000;
const MAX_WEEKS = 40;

const mondayOf = (iso: string) => weekStart(new Date(`${iso}T12:00:00`).getTime());
const addWeeks = (iso: string, n: number) => weekStart(new Date(`${iso}T12:00:00`).getTime() + n * 7 * DAY);
const fmt = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
const KIND_LABEL: Record<SemesterEvent["kind"], string> = {
  exam: "Exam",
  deadline: "Deadline",
  milestone: "Milestone",
  other: "Event",
};

function countdown(days: number) {
  return days === 0 ? "today" : days === 1 ? "tomorrow" : days > 1 ? `in ${days} days` : "";
}

/** Week-by-week semester: course modules, exams and deadlines, goal milestone dates, open projects. */
export function SemesterView({ milestones, openProjects }: { milestones: (ReviewMilestone & { id: string })[]; openProjects: { title: string; next?: string }[] }) {
  const s = useSettingsOrDefault();
  const c = getContent();
  const now = Date.now();
  const thisWeek = weekStart(now);
  const [ev, setEv] = useState<SemesterEvent>({
    id: "",
    date: "",
    title: "",
    kind: "exam",
    modules: [],
  });

  const dated = milestones.filter((m) => m.target);
  const starts = [thisWeek, ...s.courseCalendar.map((w) => w.weekStart), ...s.events.map((e) => mondayOf(e.date)), ...dated.map((m) => mondayOf(m.target!))].sort();
  // From the first course week (or two weeks ago, and never more than eight weeks back) to the last
  // dated thing, at most MAX_WEEKS rows, so the weeks ahead are always visible.
  const earliest = [...s.courseCalendar.map((w) => w.weekStart), addWeeks(thisWeek, -2)].sort()[0];
  const first = [earliest, addWeeks(thisWeek, -8)].sort()[1];
  const last = starts[starts.length - 1];
  const weeks: string[] = [];
  for (let w = first; w <= last && weeks.length < MAX_WEEKS; w = addWeeks(w, 1)) weeks.push(w);
  const hasAnything = s.courseCalendar.length || s.events.length || dated.length;

  return (
    <section className="panel space-y-4 p-5" aria-labelledby="sem-h">
      <div>
        <h2 id="sem-h" className="font-semibold">
          Semester
        </h2>
        <p className="muted mt-1 text-sm">Course weeks come from Settings; exams, deadlines and milestone dates from here and from your goal tracks.</p>
      </div>

      {!hasAnything ? (
        <p className="muted text-sm">Nothing is dated yet. Add your exams below, set target dates on milestones above, and add course weeks in Settings.</p>
      ) : (
        <ol className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {weeks.map((w) => {
            const course = s.courseCalendar.find((x) => x.weekStart === w);
            const events = s.events.filter((e) => mondayOf(e.date) === w).sort((a, b) => a.date.localeCompare(b.date));
            const ms = dated.filter((m) => mondayOf(m.target!) === w);
            const current = w === thisWeek;
            const past = w < thisWeek;
            const empty = !course && !events.length && !ms.length && !current;
            return (
              <li
                key={w}
                aria-current={current ? "date" : undefined}
                className={`relative grid grid-cols-[4.5rem_1fr] gap-3 py-2 text-sm ${past ? "opacity-50" : ""} ${current ? "before:absolute before:inset-y-1 before:-left-3 before:w-[3px] before:rounded-full before:bg-[var(--text)]" : ""}`}
              >
                <span className={`num text-xs ${current ? "font-semibold" : "muted"} pt-0.5`}>{current ? "This week" : fmt(w)}</span>
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                  {course && (
                    <span>
                      <span className="muted text-xs">Focus: </span>
                      {course.modules.map((m) => c.byId.module.get(m)?.title ?? m).join(", ")}
                    </span>
                  )}
                  {events.map((e) => {
                    const d = daysUntil(e.date, now);
                    return (
                      <span key={e.id} className="inline-flex items-baseline gap-1.5">
                        <span className={`chip ${e.kind === "exam" ? "border-[var(--bad)] text-[var(--bad)]" : ""}`}>{KIND_LABEL[e.kind]}</span>
                        <span className="font-medium">{e.title}</span>
                        <span className="muted num text-xs">
                          {fmt(e.date)} {d >= 0 && d <= 30 ? countdown(d) : ""}
                          {e.modules?.length ? `, covers ${e.modules.join(", ")}` : ""}
                        </span>
                        <button
                          className="btn btn-ghost px-1 text-xs"
                          aria-label={`Remove ${e.title}`}
                          onClick={() =>
                            saveSettings({
                              events: s.events.filter((x) => x.id !== e.id),
                            })
                          }
                        >
                          ✕
                        </button>
                      </span>
                    );
                  })}
                  {ms.map((m) => (
                    <span key={`${m.trackId}-${m.id}`} className="inline-flex items-baseline gap-1.5">
                      <TrackBadge id={m.trackId} />
                      <span className={m.progress >= 0.999 ? "line-through opacity-70" : ""}>{m.title}</span>
                      <span className="muted num text-xs">{Math.round(m.progress * 100)}%</span>
                    </span>
                  ))}
                  {current &&
                    openProjects.map((p) => (
                      <span key={p.title}>
                        <span className="muted text-xs">Project: </span>
                        {p.title}
                        {p.next && <span className="muted">, next: {p.next}</span>}
                      </span>
                    ))}
                  {empty && <span className="muted text-xs">No dates</span>}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Add a date</h3>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <input type="date" className="input w-auto" value={ev.date} onChange={(e) => setEv({ ...ev, date: e.target.value })} aria-label="Date" />
          <select className="input w-auto" value={ev.kind} onChange={(e) => setEv({ ...ev, kind: e.target.value as SemesterEvent["kind"] })} aria-label="Kind">
            <option value="exam">Exam</option>
            <option value="deadline">Deadline</option>
            <option value="milestone">Milestone</option>
            <option value="other">Other</option>
          </select>
          <input className="input w-56" placeholder="Title" value={ev.title} onChange={(e) => setEv({ ...ev, title: e.target.value })} aria-label="Title" />
          {ev.kind === "exam" && (
            <select
              className="input w-auto"
              value=""
              aria-label="Modules the exam covers"
              onChange={(e) =>
                e.target.value &&
                setEv({
                  ...ev,
                  modules: [...(ev.modules ?? []), e.target.value],
                })
              }
            >
              <option value="">Covers modules...</option>
              {c.modules
                .filter((m) => !ev.modules?.includes(m.id))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} {m.title}
                  </option>
                ))}
            </select>
          )}
          <button
            className="btn"
            disabled={!ev.date || !ev.title.trim()}
            onClick={() => {
              const modules = ev.kind === "exam" ? ev.modules : undefined;
              saveSettings({
                events: [
                  ...s.events,
                  {
                    ...ev,
                    title: ev.title.trim(),
                    modules,
                    id: `e${Date.now()}`,
                  },
                ],
              });
              setEv({ id: "", date: "", title: "", kind: "exam", modules: [] });
            }}
          >
            Add
          </button>
        </div>
        {ev.kind === "exam" && !!ev.modules?.length && (
          <div className="flex flex-wrap gap-1">
            {ev.modules.map((m) => (
              <button key={m} className="chip" onClick={() => setEv({ ...ev, modules: ev.modules!.filter((x) => x !== m) })} aria-label={`Remove ${m}`}>
                {m} ✕
              </button>
            ))}
          </div>
        )}
        {ev.kind === "exam" && <p className="muted text-xs">In the two weeks before an exam, daily sessions weight up the modules it covers.</p>}
      </div>
    </section>
  );
}
