import { Link, useParams } from "react-router-dom";
import { getContent } from "../content";
import { CodeBlock, SourcesList } from "../components/ItemParts";
import { Markdown } from "../components/Markdown";
import { Empty, LevelBadge, PageHeader } from "../components/ui";
import { useProgress } from "../lib/progress";
import { levelOf } from "../planner/mastery";
import { ItemList } from "./Learn";

export function SkillPage() {
  const { skillId } = useParams();
  const c = getContent();
  const progress = useProgress();
  const s = c.byId.skill.get(skillId ?? "");
  if (!s) return <Empty>Unknown skill.</Empty>;
  const items = c.items.filter((i) => i.skills.includes(s.id));
  const cards = c.cards.filter((x) => x.skills.includes(s.id));
  const prereqs = s.prereqs.map((p) => c.byId.skill.get(p)).filter(Boolean);
  const perLang = ["r", "python", "sql"].map((l) => ({ l, m: progress?.mastery.get(`${s.id}|${l}`) })).filter((x) => x.m);
  return (
    <div className="space-y-6">
      <PageHeader
        title={s.title}
        subtitle={
          <span>
            <Link className="underline" to={`/learn/${s.module}`}>
              {s.module} {c.byId.module.get(s.module)?.title}
            </Link>{" "}
            <span className="font-mono text-xs">({s.id})</span>
          </span>
        }
        actions={<LevelBadge level={levelOf(progress?.levels ?? new Map(), s.id)} />}
      />
      <Markdown text={s.summary} />
      {(s.r || s.python) && (
        <div className="grid gap-4 md:grid-cols-2">
          {s.r && (
            <div>
              <h2 className="h-section mb-1">R</h2>
              <CodeBlock code={s.r} language="r" />
            </div>
          )}
          {s.python && (
            <div>
              <h2 className="h-section mb-1">Python</h2>
              <CodeBlock code={s.python} language="python" />
            </div>
          )}
        </div>
      )}
      {s.pitfalls.length > 0 && (
        <div>
          <h2 className="h-section mb-1">Pitfalls</h2>
          <ul className="list-disc pl-5 text-sm">
            {s.pitfalls.map((p, i) => (
              <li key={i}>
                <Markdown text={p} className="inline" />
              </li>
            ))}
          </ul>
        </div>
      )}
      {prereqs.length > 0 && (
        <div className="text-sm">
          <span className="h-section mr-2">Builds on</span>
          {prereqs.map((p) => (
            <Link key={p!.id} to={`/skill/${p!.id}`} className="chip mr-1 hover:underline">
              {p!.title}
            </Link>
          ))}
        </div>
      )}
      {perLang.length > 0 && (
        <div className="flex gap-2 text-sm">
          {perLang.map(({ l, m }) => (
            <span key={l} className="chip">
              {l.toUpperCase()}: {m!.level}, {m!.cleanItems} clean solves
            </span>
          ))}
        </div>
      )}
      <SourcesList sources={s.sources} />
      <section>
        <h2 className="h-section mb-2">Exercises</h2>
        <ItemList items={items} solved={progress?.solvedItems} />
      </section>
      {cards.length > 0 && <div className="muted text-sm">{cards.length} cards train this skill.</div>}
    </div>
  );
}
