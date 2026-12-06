import { useEffect, useMemo, useState } from "react";
import type { Choice, Sources } from "../content/schemas";
import type { ExecResult, RuntimeLanguage } from "../runtimes/protocol";
import { runner } from "../runtimes/runner";
import { sourceLinks } from "../lib/sources";
import { figureKey } from "../lib/figure-key";
import { mulberry32, hashString } from "../planner/rng";
import { InlineMarkdown, Markdown } from "./Markdown";
import { LangBadge } from "./ui";

/**
 * Shows a figure defined by code (critique items, recreate targets, gallery). The pre-rendered PNG from
 * `npm run figures:build` is used when it exists; otherwise the code runs in the browser. With `onDemand`,
 * the live render waits for a click so a page of figures does not boot a runtime by itself.
 */
export function RenderedFigure({
  language,
  code,
  alt,
  packages = [],
  datasets = [],
  onDemand = false,
}: {
  language: RuntimeLanguage;
  code: string;
  alt: string;
  packages?: string[];
  datasets?: string[];
  onDemand?: boolean;
}) {
  const [mode, setMode] = useState<"static" | "ask" | "live">("static");
  useEffect(() => setMode("static"), [language, code]);
  if (mode === "static") {
    return (
      <figure>
        <img
          src={`${import.meta.env.BASE_URL}figures/${figureKey(language, code)}.png`}
          alt={alt}
          loading="lazy"
          onError={() => setMode(onDemand ? "ask" : "live")}
          className="h-auto max-w-full rounded-lg border border-[var(--border)] bg-white"
        />
      </figure>
    );
  }
  if (mode === "ask") {
    return (
      <button className="btn" onClick={() => setMode("live")}>
        Render the chart
      </button>
    );
  }
  return <LiveFigure language={language} code={code} alt={alt} packages={packages} datasets={datasets} />;
}

function LiveFigure({ language, code, alt, packages, datasets }: { language: RuntimeLanguage; code: string; alt: string; packages: string[]; datasets: string[] }) {
  const [res, setRes] = useState<ExecResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setRes(null);
    setErr(null);
    runner
      .renderFigure(language, code, packages, datasets)
      .then((r) => live && setRes(r))
      .catch((e) => live && setErr(String(e?.message ?? e)));
    return () => {
      live = false;
    };
    // packages and datasets are content constants for a given code string.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, code]);
  if (err) return <div className="text-sm text-[var(--bad)]">Could not render the figure: {err}</div>;
  if (!res) {
    return (
      <div className="muted flex h-48 items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-sm" role="status">
        Rendering the figure with {language === "r" ? "R" : "Python"} (the first run loads the runtime)...
      </div>
    );
  }
  if (res.error) return <div className="text-sm text-[var(--bad)]">Figure code failed: {res.error.message}</div>;
  const img = res.images[res.images.length - 1];
  return img ? (
    <figure>
      <img src={img} alt={alt} className="h-auto max-w-full rounded-lg border border-[var(--border)] bg-white" />
    </figure>
  ) : (
    <div className="muted text-sm">No figure was produced.</div>
  );
}

export function ChoiceList({
  choices,
  selected,
  onChange,
  revealed,
  name,
}: {
  choices: Choice[];
  selected: number[];
  onChange: (s: number[]) => void;
  revealed: boolean;
  name: string;
}) {
  const multi = choices.filter((c) => c.correct).length > 1;
  return (
    <fieldset className="space-y-2">
      <legend className="muted mb-1 text-xs">{multi ? "Select all that apply." : "Select one answer."}</legend>
      {choices.map((c, i) => {
        const isSel = selected.includes(i);
        const state = !revealed ? "" : c.correct ? "border-[var(--ok)] bg-[var(--ok-soft)]" : isSel ? "border-[var(--bad)] bg-[var(--bad-soft)]" : "";
        return (
          <label key={i} className={`panel flex cursor-pointer gap-3 p-3 text-sm ${state}`}>
            <input
              type={multi ? "checkbox" : "radio"}
              name={name}
              className="mt-1"
              checked={isSel}
              disabled={revealed}
              onChange={() => onChange(multi ? (isSel ? selected.filter((x) => x !== i) : [...selected, i]) : [i])}
            />
            <div className="min-w-0 flex-1">
              <InlineMarkdown text={c.text} />
              {revealed && (
                <div className="muted mt-1 text-xs">
                  <strong>{c.correct ? "Correct. " : isSel ? "Not quite. " : ""}</strong>
                  <InlineMarkdown text={c.why} />
                </div>
              )}
            </div>
          </label>
        );
      })}
    </fieldset>
  );
}

export function SourcesList({ sources }: { sources?: Sources }) {
  const links = sourceLinks(sources);
  if (!links.length) return null;
  return (
    <div>
      <h3 className="h-section mb-1">Sources</h3>
      <ul className="space-y-0.5 text-sm">
        {links.map((l, i) => (
          <li key={i}>
            {l.href ? (
              <a className="text-[var(--accent)] underline underline-offset-2" href={l.href} target="_blank" rel="noreferrer">
                {l.label}
              </a>
            ) : (
              <span>{l.label}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CodeBlock({ code, language }: { code: string; language?: string }) {
  return (
    <div className="relative">
      {language && (
        <div className="absolute right-2 top-2">
          <LangBadge lang={language} />
        </div>
      )}
      <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-3 pr-20 font-mono text-xs leading-relaxed">{code.trimEnd()}</pre>
    </div>
  );
}

/** What learners see after finishing an item: why, the other language, pitfalls, sources. */
export function AfterPanel({
  explanation,
  otherLanguage,
  pitfalls,
  sources,
  solution,
  solutionLanguage,
}: {
  explanation: string;
  otherLanguage?: { r?: string; python?: string; sql?: string };
  pitfalls: string[];
  sources?: Sources;
  solution?: string;
  solutionLanguage?: string;
}) {
  return (
    <section className="panel space-y-4 p-4" aria-label="Explanation">
      <div>
        <h3 className="h-section mb-1">Why</h3>
        <Markdown text={explanation} />
      </div>
      {solution && (
        <div>
          <h3 className="h-section mb-1">Reference solution</h3>
          <CodeBlock code={solution} language={solutionLanguage} />
        </div>
      )}
      {otherLanguage && Object.values(otherLanguage).some(Boolean) && (
        <div>
          <h3 className="h-section mb-1">In the other language</h3>
          <div className="space-y-2">
            {(["r", "python", "sql"] as const).map((l) => (otherLanguage[l] ? <CodeBlock key={l} code={otherLanguage[l]!} language={l} /> : null))}
          </div>
        </div>
      )}
      {pitfalls.length > 0 && (
        <div>
          <h3 className="h-section mb-1">Pitfalls</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {pitfalls.map((p, i) => (
              <li key={i}>
                <InlineMarkdown text={p} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <SourcesList sources={sources} />
    </section>
  );
}

/** Parsons problem: build the program from shuffled lines. Keyboard accessible (buttons, no drag needed). */
export function ParsonsBoard({
  id,
  lines,
  distractors,
  chosen,
  onChange,
  disabled,
}: {
  id: string;
  lines: string[];
  distractors: string[];
  chosen: string[];
  onChange: (c: string[]) => void;
  disabled: boolean;
}) {
  const pool = useMemo(() => {
    const all = [...lines, ...distractors].map((text, i) => ({ text, key: `${i}` }));
    const rng = mulberry32(hashString(id));
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    return all;
  }, [id, lines, distractors]);
  const [used, setUsed] = useState<string[]>([]);
  useEffect(() => {
    if (chosen.length === 0) setUsed([]);
  }, [chosen.length]);
  const available = pool.filter((p) => !used.includes(p.key));
  const chosenItems = used.map((k) => pool.find((p) => p.key === k)!);
  const update = (keys: string[]) => {
    setUsed(keys);
    onChange(keys.map((k) => pool.find((p) => p.key === k)!.text));
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= used.length) return;
    const next = [...used];
    [next[i], next[j]] = [next[j], next[i]];
    update(next);
  };
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div>
        <h3 className="h-section mb-2">Available lines</h3>
        <ul className="space-y-1">
          {available.map((p) => (
            <li key={p.key}>
              <button type="button" disabled={disabled} className="btn w-full justify-start font-mono text-xs whitespace-pre" onClick={() => update([...used, p.key])}>
                {p.text}
              </button>
            </li>
          ))}
          {!available.length && <li className="muted text-sm">All lines used.</li>}
        </ul>
      </div>
      <div>
        <h3 className="h-section mb-2">Your program</h3>
        <ol className="space-y-1">
          {chosenItems.map((p, i) => (
            <li key={p.key} className="flex items-center gap-1">
              <span className="muted w-5 text-right text-xs">{i + 1}</span>
              <code className="flex-1 overflow-x-auto rounded border border-[var(--border)] bg-[var(--panel-2)] px-2 py-1 font-mono text-xs whitespace-pre">{p.text}</code>
              <button type="button" className="btn btn-ghost px-1.5" disabled={disabled} aria-label={`Move line ${i + 1} up`} onClick={() => move(i, -1)}>
                ↑
              </button>
              <button type="button" className="btn btn-ghost px-1.5" disabled={disabled} aria-label={`Move line ${i + 1} down`} onClick={() => move(i, 1)}>
                ↓
              </button>
              <button type="button" className="btn btn-ghost px-1.5" disabled={disabled} aria-label={`Remove line ${i + 1}`} onClick={() => update(used.filter((k) => k !== p.key))}>
                ✕
              </button>
            </li>
          ))}
          {!chosenItems.length && <li className="muted text-sm">Click lines on the left to add them here, in order.</li>}
        </ol>
      </div>
    </div>
  );
}
