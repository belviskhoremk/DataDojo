import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getContent } from "../content";
import { CardReview } from "../components/CardReview";
import { CodeBlock } from "../components/ItemParts";
import { MakeCardForm } from "../components/MakeCard";
import { Markdown } from "../components/Markdown";
import { Empty, PageHeader } from "../components/ui";
import { deleteMyCard, toCardT } from "../lib/cards";
import { db, type MyCard } from "../store/db";

type Mode = "review" | "mine" | "browse";

export function CardsPage() {
  const c = getContent();
  const [params] = useSearchParams();
  const moduleFilter = params.get("module");
  const [mode, setMode] = useState<Mode>(moduleFilter ? "browse" : "review");
  const reviews = useLiveQuery(() => db.reviews.where("kind").equals("card").toArray(), []);
  const mine = useLiveQuery(() => db.myCards.orderBy("createdAt").reverse().toArray(), []);
  const [done, setDone] = useState<string[]>([]);
  const [editing, setEditing] = useState<MyCard | "new" | null>(null);

  const all = useMemo(() => [...(mine ?? []).map(toCardT), ...c.cards], [mine, c]);
  const byId = useMemo(() => new Map(all.map((k) => [k.id, k])), [all]);
  const queue = useMemo(() => {
    if (!reviews) return [];
    const now = Date.now();
    const seen = new Set(reviews.map((r) => r.itemId));
    const due = reviews.filter((r) => r.due <= now).sort((a, b) => a.due - b.due).map((r) => r.itemId);
    // New cards: up to 10 a day, your own first, then curriculum order.
    const fresh = all.filter((x) => !seen.has(x.id)).slice(0, 10).map((x) => x.id);
    return [...due, ...fresh].filter((id) => !done.includes(id) && byId.has(id));
  }, [reviews, all, byId, done]);
  const current = queue[0] ? byId.get(queue[0]) : undefined;
  const browse = c.cards.filter((x) => !moduleFilter || x.module === moduleFilter);
  const tab = (m: Mode, label: string) => (
    <button role="tab" aria-selected={mode === m} className={`btn ${mode === m ? "btn-primary" : ""}`} onClick={() => setMode(m)}>
      {label}
    </button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cards"
        subtitle={`${c.cards.length} cards in the deck and ${mine?.length ?? 0} of your own. Recall definitions, rules and idioms; FSRS schedules the next review.`}
        actions={
          <div className="flex gap-1" role="tablist">
            {tab("review", `Review (${queue.length})`)}
            {tab("mine", `Your cards (${mine?.length ?? 0})`)}
            {tab("browse", "Browse")}
          </div>
        }
      />
      {mode === "review" &&
        (current ? (
          <CardReview card={current} onRated={() => setDone((d) => [...d, current.id])} />
        ) : (
          <Empty>No cards due. Come back tomorrow, or browse the deck.</Empty>
        ))}

      {mode === "mine" && (
        <div className="space-y-4">
          {editing ? (
            <MakeCardForm
              draft={
                editing === "new"
                  ? { front: "", back: "", module: c.modules[0]?.id ?? "F1", skills: [], tracks: ["A"], source: { kind: "manual" } }
                  : {
                      id: editing.id,
                      front: editing.front,
                      back: editing.back,
                      code: editing.code_r ?? editing.code_python ?? editing.code_sql,
                      codeLanguage: editing.code_r ? "r" : editing.code_sql ? "sql" : "python",
                      module: editing.module,
                      skills: editing.skills,
                      tracks: editing.tracks,
                      source: editing.source,
                    }
              }
              onDone={() => setEditing(null)}
            />
          ) : (
            <div className="flex items-center gap-3">
              <button className="btn btn-primary" onClick={() => setEditing("new")}>
                Write a card
              </button>
              <span className="muted text-sm">
                Cards you write from your own mistakes stick best. You can also make one after any exercise, and labs add theirs when you finish them.
              </span>
            </div>
          )}
          {!mine?.length ? (
            <Empty>No cards of your own yet.</Empty>
          ) : (
            <ul className="space-y-2">
              {mine.map((m) => (
                <li key={m.id} className="panel space-y-2 p-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="chip">{m.module}</span>
                    {m.source?.title && <span className="muted">From {m.source.kind}: {m.source.title}</span>}
                    <span className="flex-1" />
                    <button className="btn btn-ghost text-xs" onClick={() => setEditing(m)}>
                      Edit
                    </button>
                    <button
                      className="btn btn-ghost text-xs"
                      onClick={() => {
                        if (confirm("Delete this card and its review history?")) deleteMyCard(m.id);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                  <Markdown text={m.front} className="font-medium" />
                  <details>
                    <summary className="muted cursor-pointer text-sm">Answer</summary>
                    <Markdown text={m.back} />
                  </details>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {mode === "browse" && (
        <div className="grid gap-3 md:grid-cols-2">
          {browse.map((card) => (
            <details key={card.id} className="panel p-3">
              <summary className="cursor-pointer">
                <span className="chip mr-2">{card.module}</span>
                <Markdown text={card.front} className="inline" />
              </summary>
              <div className="mt-2 space-y-2">
                <Markdown text={card.back} />
                {card.code_r && <CodeBlock code={card.code_r} language="r" />}
                {card.code_python && <CodeBlock code={card.code_python} language="python" />}
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
