import { useState } from "react";
import { getContent } from "../content";
import { newCardId, saveMyCard } from "../lib/cards";
import type { MyCard } from "../store/db";

export interface CardDraft {
  id?: string;
  front: string;
  back: string;
  code?: string;
  codeLanguage?: "r" | "python" | "sql";
  module: string;
  skills: string[];
  tracks: string[];
  source?: MyCard["source"];
}

/**
 * Write a card in your own words. Writing the card is part of the learning: the draft is a starting
 * point, not the card.
 */
export function MakeCardForm({ draft, onDone, submitLabel = "Save card" }: { draft: CardDraft; onDone: (saved: boolean) => void; submitLabel?: string }) {
  const c = getContent();
  const [front, setFront] = useState(draft.front);
  const [back, setBack] = useState(draft.back);
  const [code, setCode] = useState(draft.code ?? "");
  const [lang, setLang] = useState<"r" | "python" | "sql">(draft.codeLanguage ?? "python");
  const [module, setModule] = useState(draft.module);
  const [error, setError] = useState("");
  const save = async () => {
    if (front.trim().length < 5 || back.trim().length < 2) {
      setError("Write a question on the front and an answer on the back.");
      return;
    }
    const skills = draft.skills.length ? draft.skills : (c.modules.find((m) => m.id === module)?.skills.slice(0, 1).map((s) => s.id) ?? []);
    await saveMyCard({
      id: draft.id ?? newCardId(),
      front: front.trim(),
      back: back.trim(),
      code_r: lang === "r" && code.trim() ? code : undefined,
      code_python: lang === "python" && code.trim() ? code : undefined,
      code_sql: lang === "sql" && code.trim() ? code : undefined,
      module,
      skills,
      tracks: draft.tracks,
      source: draft.source,
    });
    onDone(true);
  };
  return (
    <form
      className="panel space-y-3 p-4"
      aria-label="Make a card"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <p className="muted text-xs">Rewrite it in your own words: one question, one short answer. Cards you write are scheduled like the others.</p>
      <label className="block text-sm">
        Front (question)
        <textarea className="input mt-1 w-full" rows={2} value={front} onChange={(e) => setFront(e.target.value)} />
      </label>
      <label className="block text-sm">
        Back (answer)
        <textarea className="input mt-1 w-full" rows={3} value={back} onChange={(e) => setBack(e.target.value)} />
      </label>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <label className="block text-sm">
          Code (optional)
          <textarea className="input mt-1 w-full font-mono text-xs" rows={2} value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label className="block text-sm">
          Language
          <select className="input mt-1" value={lang} onChange={(e) => setLang(e.target.value as "r" | "python" | "sql")}>
            <option value="r">R</option>
            <option value="python">Python</option>
            <option value="sql">SQL</option>
          </select>
        </label>
        <label className="block text-sm">
          Module
          <select className="input mt-1" value={module} onChange={(e) => setModule(e.target.value)}>
            {c.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id}. {m.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-[var(--bad)]">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary">
          {submitLabel}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => onDone(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** A button that opens the card form with a draft; shows a confirmation once saved. */
export function MakeCardButton({ draft, label = "Make a card" }: { draft: CardDraft; label?: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(0);
  if (open)
    return (
      <MakeCardForm
        draft={draft}
        onDone={(ok) => {
          setOpen(false);
          if (ok) setSaved((n) => n + 1);
        }}
      />
    );
  return (
    <div className="flex items-center gap-3">
      <button type="button" className="btn" onClick={() => setOpen(true)} data-testid="make-card">
        {label}
      </button>
      <span className="muted text-xs" role="status">
        {saved ? `Saved to your deck${saved > 1 ? ` (${saved} cards)` : ""}. It starts in your next daily plan.` : "Turn what you just learned into a card you will review."}
      </span>
    </div>
  );
}
