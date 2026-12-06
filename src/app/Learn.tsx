import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getContent } from "../content";
import { Markdown } from "../components/Markdown";
import { BeyondBadge, Difficulty, Empty, LangBadge, LEVEL_COLOR, LEVEL_LABEL, LevelBadge, PageHeader, TrackBadge } from "../components/ui";
import { useProgress } from "../lib/progress";
import { levelOf, moduleSummary, LEVELS } from "../planner/mastery";

const GROUP_TITLE: Record<string, string> = {
  foundations: "Foundations",
  processing: "Data processing",
  visualization: "Visualization",
  statistics: "Statistics and modeling",
  thinking: "Thinking and professional practice",
  databases: "Databases: SQL, NoSQL and cloud systems",
};

export function LearnPage() {
  const c = getContent();
  const progress = useProgress();
  const levels = progress?.levels ?? new Map();
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of c.items) m.set(it.module, (m.get(it.module) ?? 0) + 1);
    return m;
  }, [c.items]);
  const groups = [...new Set(c.modules.map((m) => m.group))];
  return (
    <div>
      <PageHeader
        title="Learn"
        subtitle="The skill graph: modules of small, testable skills. Colour shows your mastery."
        actions={
          <div className="flex items-center gap-3 text-xs">
            {LEVELS.map((l) => (
              <span key={l} className="flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded-sm" style={{ background: LEVEL_COLOR[l] }} aria-hidden />
                {LEVEL_LABEL[l]}
              </span>
            ))}
          </div>
        }
      />
      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g} aria-labelledby={`g-${g}`}>
            <h2 id={`g-${g}`} className="h-section mb-3">
              {GROUP_TITLE[g] ?? g}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {c.modules
                .filter((m) => m.group === g)
                .map((m) => {
                  const sum = moduleSummary(m.skills.map((s) => s.id), levels);
                  return (
                    <Link key={m.id} to={`/learn/${m.id}`} className="panel block p-4 transition hover:border-[var(--border-strong)] hover:shadow-[var(--shadow)]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold">
                          <span className="muted mr-1.5 font-mono text-sm">{m.id}</span>
                          {m.title}
                        </div>
                        {m.local_only && <span className="chip">Local projects</span>}
                      </div>
                      <div className="muted mt-1 line-clamp-2 text-xs">{m.description}</div>
                      <div className="mt-3 flex flex-wrap gap-1" aria-label={`${m.skills.length} skills`}>
                        {m.skills.map((s) => (
                          <span
                            key={s.id}
                            title={`${s.title}: ${LEVEL_LABEL[levelOf(levels, s.id)]}`}
                            className="inline-block h-3 w-3 rounded-sm"
                            style={{ background: LEVEL_COLOR[levelOf(levels, s.id)] }}
                          />
                        ))}
                      </div>
                      <div className="muted mt-2 text-xs">
                        {m.skills.length} skills, {counts.get(m.id) ?? 0} exercises, {Math.round(sum.score * 100)}% progress
                      </div>
                    </Link>
                  );
                })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function ModulePage() {
  const { moduleId } = useParams();
  const c = getContent();
  const progress = useProgress();
  const [lang, setLang] = useState<string>("all");
  const m = c.byId.module.get(moduleId ?? "");
  if (!m) return <Empty>Unknown module.</Empty>;
  const levels = progress?.levels ?? new Map();
  const items = c.items.filter((i) => i.module === m.id && (lang === "all" || i.language === lang));
  const cards = c.cards.filter((x) => x.module === m.id);
  const labs = c.labs.filter((l) => l.modules.includes(m.id));
  return (
    <div className="space-y-6">
      <PageHeader
        title={`${m.id} ${m.title}`}
        subtitle={
          <span className="flex flex-wrap gap-1">
            {m.tracks.map((t) => (
              <TrackBadge key={t} id={t} />
            ))}
            {m.beyond_course && <BeyondBadge />}
            <span className="chip">{m.status.replace("_", " ")}</span>
          </span>
        }
      />
      <Markdown text={m.description} />
      {m.local_only && (
        <div className="panel p-3 text-sm">
          This module relies on tools that do not run in the browser. Practise it in <Link className="underline" to="/projects">local projects</Link>; the cards and thinking items here still run in the app.
        </div>
      )}
      <section>
        <h2 className="h-section mb-2">Skills</h2>
        <ul className="grid gap-2 md:grid-cols-2">
          {m.skills.map((s) => (
            <li key={s.id}>
              <Link to={`/skill/${s.id}`} className="panel flex items-center justify-between gap-2 p-3 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow)]">
                <div>
                  <div className="font-medium">{s.title}</div>
                  <div className="muted text-xs">{s.summary}</div>
                </div>
                <LevelBadge level={levelOf(levels, s.id)} />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="h-section">Exercises ({items.length})</h2>
          <select className="input w-auto" value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Filter by language">
            <option value="all">All languages</option>
            <option value="r">R</option>
            <option value="python">Python</option>
            <option value="sql">SQL</option>
          </select>
        </div>
        <ItemList items={items} solved={progress?.solvedItems} />
      </section>
      {labs.length > 0 && (
        <section>
          <h2 className="h-section mb-2">Labs</h2>
          <ul className="space-y-1 text-sm">
            {labs.map((l) => (
              <li key={l.id}>
                <Link className="text-[var(--accent)] underline" to={`/labs/${l.id}`}>
                  {l.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {cards.length > 0 && (
        <div className="muted text-sm">
          {cards.length} cards in this module. <Link className="underline" to={`/cards?module=${m.id}`}>Browse them</Link>.
        </div>
      )}
    </div>
  );
}

export function ItemList({ items, solved }: { items: ReturnType<typeof getContent>["items"]; solved?: Set<string> }) {
  if (!items.length) return <Empty>No exercises yet.</Empty>;
  return (
    <ul className="panel divide-y divide-[var(--border)]">
      {items.map((i) => (
        <li key={i.id}>
          <Link to={`/exercise/${i.id}`} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-[var(--panel-2)]">
            <span aria-label={solved?.has(i.id) ? "Solved" : "Not solved"} className={`w-4 ${solved?.has(i.id) ? "text-[var(--ok)]" : "muted"}`}>
              {solved?.has(i.id) ? "✓" : "○"}
            </span>
            <LangBadge lang={i.type === "translate" ? i.to : i.language} />
            <span className="chip">{i.type.replace("_", " ")}</span>
            <span className="min-w-0 flex-1 truncate">{i.title}</span>
            {i.beyond_course && <BeyondBadge />}
            <Difficulty n={i.difficulty} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
