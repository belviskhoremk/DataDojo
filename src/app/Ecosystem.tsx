import { Link, useParams } from "react-router-dom";
import { getContent } from "../content";
import { Markdown } from "../components/Markdown";
import { BeyondBadge, Empty, PageHeader } from "../components/ui";

export function EcosystemPage() {
  const c = getContent();
  const cats = [...new Set(c.ecosystem.map((e) => e.category))].sort();
  return (
    <div className="space-y-6">
      <PageHeader title="Ecosystem" subtitle="What exists beyond the basics, when to reach for it, and its closest equivalent in the other language. Each entry is dated." />
      {cats.map((cat) => (
        <section key={cat}>
          <h2 className="h-section mb-2">{cat}</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {c.ecosystem
              .filter((e) => e.category === cat)
              .map((e) => (
                <Link key={e.id} to={`/ecosystem/${e.id}`} className="panel block p-4 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow)]">
                  <div className="font-semibold">{e.tool}</div>
                  <div className="muted mt-1 text-xs">Equivalent: {e.equivalent}</div>
                  <div className="muted mt-1 text-xs">Reviewed {e.reviewed}</div>
                </Link>
              ))}
          </div>
        </section>
      ))}
      {!c.ecosystem.length && <Empty>No entries yet.</Empty>}
    </div>
  );
}

export function EcosystemEntryPage() {
  const { id } = useParams();
  const e = getContent().ecosystem.find((x) => x.id === id);
  if (!e) return <Empty>Unknown entry.</Empty>;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={e.tool}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>{e.category}</span>
            <span className="chip">Reviewed {e.reviewed}</span>
            {e.beyond_course && <BeyondBadge />}
            <a className="text-[var(--accent)] underline" href={e.url} target="_blank" rel="noreferrer">
              Official site
            </a>
          </span>
        }
      />
      <div className="panel p-5">
        <Markdown text={e.body} />
      </div>
      <Link to="/ecosystem" className="btn">
        All entries
      </Link>
    </div>
  );
}
