import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import { getContent } from "../content";
import { BeyondBadge, LangBadge, PageHeader, TrackBadge } from "../components/ui";
import { db } from "../store/db";

export function LabsPage() {
  const c = getContent();
  const progress = useLiveQuery(() => db.labs.toArray(), []);
  return (
    <div className="space-y-6">
      <PageHeader title="Labs" subtitle="Guided analyses of real use cases, 60 to 120 minutes, in the browser. Question, load, inspect, clean, transform, visualise, analyse, interpret, conclude." />
      <div className="grid gap-4 md:grid-cols-2">
        {c.labs.map((l) => {
          const p = (progress ?? []).filter((x) => x.labId === l.id);
          const done = p.some((x) => x.completedAt);
          // Furthest progress across languages, counted on the lab's current steps only.
          const best = p
            .map((x) => ({ lang: x.language, n: l.steps.filter((s) => x.passed[s.id]).length }))
            .sort((a, b) => b.n - a.n)[0];
          const started = !!best && best.n > 0;
          const uc = c.usecases.find((u) => u.id === l.usecase);
          return (
            <Link key={l.id} to={`/labs/${l.id}`} className="panel block space-y-2 p-4 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow)]">
              <div className="flex flex-wrap items-center gap-1">
                <LangBadge lang={l.language} />
                {l.tracks.map((t) => (
                  <TrackBadge key={t} id={t} />
                ))}
                <span className="chip">{l.estimated_minutes} min</span>
                {l.beyond_course && <BeyondBadge />}
                {done ? <span className="chip text-[var(--ok)]">Completed</span> : started ? <span className="chip">In progress</span> : null}
              </div>
              <h2 className="font-semibold">{l.title}</h2>
              {uc && <div className="muted text-sm">Use case: {uc.title}</div>}
              <div className="muted text-xs">
                Modules {l.modules.join(", ")}. {l.steps.length} steps. Data: {l.datasets.join(", ")}
              </div>
              {started && !done && (
                <div className="flex items-center gap-3 pt-1">
                  <div className="flex flex-1 gap-1" aria-hidden="true">
                    {l.steps.map((s, i) => (
                      <span key={s.id} className={`h-1.5 flex-1 rounded-full ${i < best.n ? "bg-[var(--text)]" : "bg-[var(--panel-2)]"}`} />
                    ))}
                  </div>
                  <span className="num muted text-xs">
                    {best.n} of {l.steps.length} steps{l.language === "both" ? `, ${best.lang === "r" ? "R" : "Python"}` : ""}
                  </span>
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
