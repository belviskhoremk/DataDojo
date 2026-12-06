import { Link } from "react-router-dom";
import { getContent } from "../content";
import { Markdown } from "../components/Markdown";
import { PageHeader, TrackBadge } from "../components/ui";

export function UseCasesPage() {
  const c = getContent();
  return (
    <div className="space-y-6">
      <PageHeader title="Use cases" subtitle="Real questions on real data. Each one has a stakeholder and a decision; labs and projects are built on them." />
      <div className="grid gap-4 lg:grid-cols-2">
        {c.usecases.map((u) => (
          <article key={u.id} className="panel space-y-2 p-4" id={u.id}>
            <h2 className="font-semibold">{u.title}</h2>
            <div className="flex flex-wrap gap-1">
              {u.tracks.map((t) => (
                <TrackBadge key={t} id={t} />
              ))}
            </div>
            <Markdown text={u.story} />
            <div className="text-sm">
              <strong>Stakeholder:</strong> {u.stakeholder}
            </div>
            <div className="text-sm">
              <strong>Decision:</strong> {u.decision}
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer">Questions, from easy to open</summary>
              <ol className="mt-1 list-decimal pl-5">
                {u.questions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ol>
            </details>
            <div className="muted text-xs">{u.license_notes}</div>
            <div className="flex flex-wrap gap-2 text-sm">
              {u.labs.filter((l) => c.byId.lab.has(l)).map((l) => (
                <Link key={l} className="btn" to={`/labs/${l}`}>
                  Lab: {c.byId.lab.get(l)!.title}
                </Link>
              ))}
              {u.projects.filter((p) => c.projects.some((x) => x.id === p)).map((p) => (
                <Link key={p} className="btn" to={`/projects/${p}`}>
                  Project: {c.projects.find((x) => x.id === p)!.title}
                </Link>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
