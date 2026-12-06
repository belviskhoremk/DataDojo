import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Rating, type Grade } from "ts-fsrs";
import type { ItemT } from "../content/parse";
import { getContent } from "../content";
import { gradeChoices, gradeParsonsOrder, gradePredictAnswer, langName, type CheckResult, type GradeResult } from "../grading/grade";
import { recordItemAttempt, useSettingsOrDefault } from "../lib/progress";
import type { DataPreview, ExecResult, RuntimeLanguage } from "../runtimes/protocol";
import { runner } from "../runtimes/runner";
import { db } from "../store/db";
import { CodeEditor } from "./CodeEditor";
import { MakeCardButton, type CardDraft } from "./MakeCard";
import { AfterPanel, ChoiceList, CodeBlock, ParsonsBoard, RenderedFigure } from "./ItemParts";
import { Markdown } from "./Markdown";
import { ChecksList, OutputPanel, PreviewView } from "./Output";
import { RuntimeStatus } from "./RuntimeStatus";
import { TutorPanel } from "./Tutor";
import { BeyondBadge, Difficulty, LangBadge, TrackBadge } from "./ui";
import { useManifest } from "../lib/manifest";
import { DbExerciseView } from "./db/DbExerciseView";
import { PropertyGraphView } from "./db/NoSqlParts";

export interface FinishInfo {
  passed: boolean;
  gaveUp: boolean;
}

interface Props {
  item: ItemT;
  mode?: "practice" | "session" | "exam";
  sessionId?: string;
  examId?: string;
  onFinished?: (info: FinishInfo) => void;
}

const CODE_TYPES = new Set(["write", "fix", "recreate_chart", "translate", "sql"]);

function runtimeOf(item: ItemT): RuntimeLanguage {
  return item.language === "r" ? "r" : "python";
}

function initialCode(item: ItemT): string {
  if (item.type === "fix") return item.broken_code;
  if ("starter" in item && item.starter) return item.starter;
  return "";
}

/** One exercise of any type, with run, submit, hints, solution, and recording of the attempt. */
export function ExerciseView(props: Props) {
  const { item } = props;
  if (item.type === "db") return <DbExerciseView {...props} item={item} />;
  return <CodeExerciseView {...props} />;
}

function CodeExerciseView({ item, mode = "practice", sessionId, examId, onFinished }: Props) {
  const settings = useSettingsOrDefault();
  const exam = mode === "exam";
  const [code, setCode] = useState(() => initialCode(item));
  const [hints, setHints] = useState(0);
  const [submissions, setSubmissions] = useState(0);
  const [runResult, setRunResult] = useState<ExecResult | null>(null);
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [busy, setBusy] = useState<"run" | "submit" | null>(null);
  const [tab, setTab] = useState<"output" | "checks" | "data">("output");
  const [finished, setFinished] = useState<FinishInfo | null>(null);
  const [solutionShown, setSolutionShown] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [answer, setAnswer] = useState("");
  const [parsons, setParsons] = useState<string[]>([]);
  const [explainText, setExplainText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const start = useRef(Date.now());
  const recorded = useRef(false);
  const draftKey = `item:${item.id}`;

  // Reset when the item changes, and restore a saved draft.
  useEffect(() => {
    setCode(initialCode(item));
    setHints(0);
    setSubmissions(0);
    setRunResult(null);
    setGrade(null);
    setFinished(null);
    setSolutionShown(false);
    setSelected([]);
    setAnswer("");
    setParsons([]);
    setExplainText("");
    setError(null);
    setTab("output");
    start.current = Date.now();
    recorded.current = false;
    if (!exam) {
      db.drafts.get(draftKey).then((d) => d && CODE_TYPES.has(item.type) && setCode(d.code));
    }
    if (item.language === "r" || item.language === "python") runner.warm(runtimeOf(item), item.packages);
    if (item.language === "sql") runner.warm("python", ["pandas", "duckdb"]);
  }, [item, draftKey, exam]);

  // Autosave drafts of code items.
  useEffect(() => {
    if (!CODE_TYPES.has(item.type) || exam) return;
    const t = setTimeout(() => {
      if (code !== initialCode(item)) db.drafts.put({ key: draftKey, code, updatedAt: Date.now() });
    }, 600);
    return () => clearTimeout(t);
  }, [code, item, draftKey, exam]);

  const finish = useCallback(
    async (info: FinishInfo & { checks?: CheckResult[]; selfRating?: Grade; answer?: string; codeOverride?: string }) => {
      if (recorded.current) return;
      recorded.current = true;
      setFinished({ passed: info.passed, gaveUp: info.gaveUp });
      await recordItemAttempt({
        item,
        code: info.codeOverride ?? (CODE_TYPES.has(item.type) ? code : undefined),
        answer: info.answer,
        checks: info.checks,
        passed: info.passed,
        firstTry: submissions <= 1,
        hintsUsed: hints,
        retries: Math.max(0, submissions - 1),
        solutionViewed: info.gaveUp,
        gaveUp: info.gaveUp,
        durationMs: Date.now() - start.current,
        selfRating: info.selfRating,
        sessionId,
        examId,
      });
      if (info.passed) db.drafts.delete(draftKey);
      onFinished?.({ passed: info.passed, gaveUp: info.gaveUp });
    },
    [item, code, submissions, hints, sessionId, examId, draftKey, onFinished],
  );

  // An item left after failed submissions counts as a failed attempt.
  const pending = useRef({ submissions, finish, grade });
  pending.current = { submissions, finish, grade };
  useEffect(
    () => () => {
      const p = pending.current;
      if (!recorded.current && p.submissions > 0) p.finish({ passed: false, gaveUp: false, checks: p.grade?.checks });
    },
    [item.id],
  );

  const run = useCallback(async () => {
    if (busy) return;
    setError(null);
    setBusy("run");
    setTab("output");
    try {
      if (item.type === "sql") setRunResult(await runner.runSql(code, item.schema_datasets));
      else if (item.type === "translate") {
        const lang = item.to === "sql" ? "python" : (item.to as RuntimeLanguage);
        if (item.to === "sql") setRunResult(await runner.runSql(code, item.datasets));
        else setRunResult(await runner.runFresh({ language: lang, packages: item.packages, datasets: item.datasets, setup: item.setup }, code));
      } else if (item.type === "write" || item.type === "fix" || item.type === "recreate_chart") {
        setRunResult(await runner.runFresh({ language: runtimeOf(item), packages: item.packages, datasets: item.datasets, setup: item.setup }, code));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, [busy, code, item]);

  const submitCode = useCallback(
    async (codeToGrade: string) => {
      if (busy || finished) return;
      setError(null);
      setBusy("submit");
      try {
        const g = await runner.runWithChecks(item, codeToGrade);
        setGrade(g);
        setRunResult(g.run);
        setSubmissions((n) => n + 1);
        setTab("checks");
        if (g.passed || exam) await finish({ passed: g.passed, gaveUp: false, checks: g.checks, codeOverride: codeToGrade });
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [busy, finished, item, exam, finish],
  );

  const submit = useCallback(async () => {
    if (finished) return;
    switch (item.type) {
      case "write":
      case "fix":
      case "recreate_chart":
      case "translate":
      case "sql":
        return submitCode(code);
      case "parsons": {
        const order = gradeParsonsOrder(parsons, item.lines);
        setSubmissions((n) => n + 1);
        if (item.checks.length) {
          // Any order that passes the checks is accepted.
          return submitCode((item.setup ? "" : "") + parsons.join("\n"));
        }
        const checks = [{ name: "Lines in a working order", passed: order.passed, message: order.message }];
        setGrade({ passed: order.passed, checks, run: { stdout: "", stderr: "", error: null, images: [], tables: [], plotSpecs: [], durationMs: 0 } });
        setTab("checks");
        if (order.passed || exam) await finish({ passed: order.passed, gaveUp: false, checks, codeOverride: parsons.join("\n") });
        return;
      }
      case "predict": {
        setSubmissions((n) => n + 1);
        const ok = item.choices ? gradeChoices(selected, item.choices) : gradePredictAnswer(answer, item.answer ?? "", item.accept);
        if (ok || exam || item.choices) await finish({ passed: ok, gaveUp: false, answer: item.choices ? selected.join(",") : answer });
        else setError("Not quite. Look at the code again, or use a hint.");
        return;
      }
      case "choose":
      case "interpret": {
        setSubmissions((n) => n + 1);
        const ok = gradeChoices(selected, item.choices);
        await finish({ passed: ok, gaveUp: false, answer: selected.join(",") });
        return;
      }
      case "critique_chart": {
        setSubmissions((n) => n + 1);
        const ok = gradeChoices(selected, item.problems);
        await finish({ passed: ok, gaveUp: false, answer: selected.join(",") });
        return;
      }
      case "explain":
        // Explain items reveal the model answer, then the learner rates themselves.
        setSubmissions(1);
        setFinished({ passed: true, gaveUp: false });
        return;
    }
  }, [item, code, parsons, selected, answer, exam, finished, finish, submitCode]);

  const showSolution = useCallback(async () => {
    if (!confirm("Show the solution? This counts as not solved for spaced repetition.")) return;
    setSolutionShown(true);
    if (!finished) await finish({ passed: false, gaveUp: true, checks: grade?.checks });
  }, [finished, finish, grade]);

  const rateExplain = useCallback(
    async (g: Grade) => {
      recorded.current = false;
      await finish({ passed: g >= Rating.Good, gaveUp: false, selfRating: g, answer: explainText });
    },
    [finish, explainText],
  );

  // H shows the next hint when focus is not in a text field.
  useEffect(() => {
    if (exam) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest(".cm-editor") || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if ((e.key === "h" || e.key === "H") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setHints((n) => Math.min(n + 1, item.hints.length));
      }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !CODE_TYPES.has(item.type)) submit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exam, item, submit]);

  const isCode = CODE_TYPES.has(item.type);
  const editorLang = item.type === "translate" ? item.to : item.language;
  const done = finished !== null && !(item.type === "explain" && !recorded.current);

  return (
    <article className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" aria-labelledby="item-title">
      {/* Left: prompt */}
      <div className="min-w-0 space-y-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <LangBadge lang={item.type === "translate" ? item.to : item.language} />
            <span className="chip">{item.type.replace("_", " ")}</span>
            <Difficulty n={item.difficulty} />
            <span className="chip">{item.estimated_minutes} min</span>
            <Link to={`/learn/${item.module}`} className="chip hover:underline">
              {item.module}
            </Link>
            {item.tracks.map((t) => (
              <TrackBadge key={t} id={t} />
            ))}
            {item.beyond_course && <BeyondBadge />}
          </div>
          <h1 id="item-title" className="display text-[1.6rem] leading-tight font-bold">
            {item.title}
          </h1>
        </div>
        <Markdown text={item.prompt} />
        <PromptExtras item={item} />
        {!exam && item.hints.length > 0 && (
          <section aria-label="Hints" className="space-y-2">
            {item.hints.slice(0, hints).map((h, i) => (
              <div key={i} className="rounded-lg border border-[var(--warn)] bg-[var(--warn-soft)] p-2 text-sm">
                <span className="font-semibold">Hint {i + 1}. </span>
                <Markdown text={h} className="inline" />
              </div>
            ))}
            {hints < item.hints.length && !done && (
              <button className="btn" onClick={() => setHints((n) => n + 1)}>
                Show hint {hints + 1} of {item.hints.length} <span className="kbd">H</span>
              </button>
            )}
          </section>
        )}
        {!exam && settings.tutorEnabled && settings.tutorApiKey && isCode && !done && (
          <TutorPanel item={item} code={code} checks={grade?.checks} settings={settings} />
        )}
      </div>

      {/* Right: work area */}
      <div className="min-w-0 space-y-3">
        {isCode && (
          <>
            {item.type === "translate" && (
              <div>
                <div className="h-section mb-1">{langName(item.from)} source</div>
                <CodeBlock code={item.source_code} language={item.from} />
                <div className="h-section mb-1 mt-3">Your {langName(item.to)} version</div>
              </div>
            )}
            <CodeEditor
              value={code}
              onChange={setCode}
              language={editorLang}
              onRun={run}
              onSubmit={submit}
              minHeight={220}
              label={`${langName(editorLang)} code editor`}
              readOnly={false}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn" onClick={run} disabled={!!busy}>
                {busy === "run" ? "Running..." : "Run"} <span className="kbd">Ctrl+Enter</span>
              </button>
              <button className="btn btn-primary" onClick={submit} disabled={!!busy || done} data-testid="submit">
                {busy === "submit" ? "Checking..." : "Submit"} <span className="kbd">Ctrl+Shift+Enter</span>
              </button>
              {!exam && (
                <button className="btn btn-ghost" onClick={() => setCode(initialCode(item))} disabled={!!busy}>
                  Reset code
                </button>
              )}
              <span className="ml-auto">
                <RuntimeStatus language={item.language === "r" || (item.type === "translate" && item.to === "r") ? "r" : "python"} />
              </span>
            </div>
            <div className="panel">
              <div role="tablist" aria-label="Results" className="flex gap-1 border-b border-[var(--border)] px-2 pt-2">
                {(["output", "checks", "data"] as const).map((t) => (
                  <button
                    key={t}
                    role="tab"
                    aria-selected={tab === t}
                    className={`rounded-t-md px-3 py-1.5 text-sm ${tab === t ? "bg-[var(--panel-2)] font-semibold" : "muted"}`}
                    onClick={() => setTab(t)}
                  >
                    {t === "output" ? "Output" : t === "checks" ? `Checks${grade ? ` (${grade.checks.filter((c) => c.passed).length}/${grade.checks.length})` : ""}` : "Data"}
                  </button>
                ))}
              </div>
              <div role="tabpanel" className="max-h-[32rem] overflow-y-auto">
                {tab === "output" && <OutputPanel result={runResult} running={!!busy} />}
                {tab === "checks" && <div className="p-3">{grade ? <ChecksList checks={grade.checks} /> : <div className="muted text-sm">Submit to run the checks.</div>}</div>}
                {tab === "data" && <DataTab item={item} />}
              </div>
            </div>
          </>
        )}

        {item.type === "parsons" && (
          <>
            <ParsonsBoard id={item.id} lines={item.lines} distractors={item.distractors} chosen={parsons} onChange={setParsons} disabled={done || !!busy} />
            <button className="btn btn-primary" onClick={submit} disabled={done || !!busy || parsons.length === 0}>
              {busy ? "Checking..." : "Check order"}
            </button>
            {grade && <ChecksList checks={grade.checks} />}
            {runResult && (runResult.images.length > 0 || runResult.tables.length > 0) && <OutputPanel result={runResult} />}
          </>
        )}

        {item.type === "predict" && (
          <div className="space-y-3">
            <CodeBlock code={item.code} language={item.code_language ?? item.language} />
            {item.choices ? (
              <ChoiceList name={item.id} choices={item.choices} selected={selected} onChange={setSelected} revealed={done} />
            ) : (
              <label className="block text-sm">
                <span className="mb-1 block font-medium">{item.code_language === "cypher" ? "What does it return?" : "What does it print?"}</span>
                <input
                  className="input font-mono"
                  value={answer}
                  disabled={done}
                  onChange={(e) => setAnswer(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submit()}
                  placeholder="Type the output"
                />
              </label>
            )}
            {done && !item.choices && (
              <div className="text-sm">
                Expected output: <code className="font-mono">{item.answer}</code>
              </div>
            )}
            <button className="btn btn-primary" onClick={submit} disabled={done || (item.choices ? !selected.length : !answer.trim())}>
              Check
            </button>
          </div>
        )}

        {(item.type === "choose" || item.type === "interpret") && (
          <div className="space-y-3">
            <ChoiceList name={item.id} choices={item.choices} selected={selected} onChange={setSelected} revealed={done} />
            <button className="btn btn-primary" onClick={submit} disabled={done || !selected.length}>
              Check
            </button>
          </div>
        )}

        {item.type === "critique_chart" && (
          <div className="space-y-3">
            <p className="text-sm font-medium">Which problems does this chart have?</p>
            <ChoiceList name={item.id} choices={item.problems} selected={selected} onChange={setSelected} revealed={done} />
            <button className="btn btn-primary" onClick={submit} disabled={done || !selected.length}>
              Check
            </button>
            {done && item.fix_item && getContent().byId.item.has(item.fix_item) && (
              <Link className="btn" to={`/exercise/${item.fix_item}`}>
                Now fix the chart
              </Link>
            )}
          </div>
        )}

        {item.type === "explain" && (
          <div className="space-y-3">
            <Markdown text={item.question} />
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Your explanation</span>
              <textarea className="input min-h-40" value={explainText} onChange={(e) => setExplainText(e.target.value)} disabled={finished !== null} />
            </label>
            {finished === null ? (
              <button className="btn btn-primary" onClick={submit} disabled={!explainText.trim()}>
                Compare with the model answer
              </button>
            ) : (
              <div className="panel space-y-3 p-4">
                <h3 className="h-section">Model answer</h3>
                <Markdown text={item.model_answer} />
                <h3 className="h-section">Key points: did you cover them?</h3>
                <ul className="list-disc pl-5 text-sm">
                  {item.key_points.map((k, i) => (
                    <li key={i}>{k}</li>
                  ))}
                </ul>
                {settings.tutorEnabled && settings.tutorApiKey && <TutorPanel item={item} code={explainText} settings={settings} written />}
                {!recorded.current && (
                  <div className="flex flex-wrap gap-2">
                    <span className="self-center text-sm">How well did you do?</span>
                    {([
                      [Rating.Again, "Missed it"],
                      [Rating.Hard, "Partly"],
                      [Rating.Good, "Mostly"],
                      [Rating.Easy, "Fully"],
                    ] as [Grade, string][]).map(([g, label]) => (
                      <button key={g} className="btn" onClick={() => rateExplain(g)}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] p-2 text-sm text-[var(--bad)]">
            {error}
          </div>
        )}

        {finished && recorded.current && (
          <div
            role="status"
            className={`rounded-lg border p-3 text-sm font-medium ${finished.passed ? "border-[var(--ok)] bg-[var(--ok-soft)]" : "border-[var(--warn)] bg-[var(--warn-soft)]"}`}
          >
            {finished.passed
              ? submissions <= 1 && hints === 0
                ? "Solved on the first try."
                : "Solved."
              : finished.gaveUp
                ? "Solution shown. This item will come back soon."
                : "Not this time. It will come back for review."}
          </div>
        )}

        {!exam && !done && isCode && (
          <button className="btn btn-ghost text-sm" onClick={showSolution}>
            Give up and show the solution
          </button>
        )}
      </div>

      {(done || solutionShown) && !exam && (
        <div className="lg:col-span-2">
          <AfterPanel
            explanation={item.explanation}
            otherLanguage={item.other_language}
            pitfalls={item.pitfalls}
            sources={item.sources}
            solution={solutionOf(item)}
            solutionLanguage={item.type === "translate" ? item.to : item.language}
          />
          <div className="mt-3">
            <MakeCardButton draft={cardDraftFor(item, grade?.checks)} />
          </div>
        </div>
      )}
    </article>
  );
}

/** A starting point for a card about this exercise: the mistake if a check failed, else the key idea. */
function cardDraftFor(item: ItemT, checks?: CheckResult[]): CardDraft {
  const failed = checks?.find((c) => !c.passed);
  const firstPara = (item.explanation ?? "").split(/\n\s*\n/)[0].replace(/\s+/g, " ").trim();
  const lang = item.language === "r" || item.language === "python" || item.language === "sql" ? item.language : undefined;
  return {
    front: failed ? `In "${item.title}", ${failed.name}: what was wrong, and how do I avoid it?` : `${item.title}: what is the key idea?`,
    back: failed ? `${failed.message}\n\n${firstPara}` : firstPara,
    code: failed ? undefined : solutionOf(item)?.split("\n").slice(0, 8).join("\n"),
    codeLanguage: lang,
    module: item.module,
    skills: item.skills,
    tracks: item.tracks,
    source: { kind: "exercise", id: item.id, title: item.title },
  };
}

function solutionOf(item: ItemT): string | undefined {
  switch (item.type) {
    case "write":
    case "fix":
    case "recreate_chart":
    case "translate":
      return item.solution;
    case "sql":
      return item.solution_sql;
    case "parsons":
      return item.lines.join("\n");
    default:
      return undefined;
  }
}

function PromptExtras({ item }: { item: ItemT }) {
  if (item.type === "recreate_chart") {
    return (
      <div>
        <h2 className="h-section mb-1">Target chart</h2>
        <RenderedFigure language={runtimeOf(item)} code={`${item.setup ?? ""}\n${item.solution}`} alt={`Target chart for ${item.title}`} packages={item.packages} datasets={item.datasets} />
      </div>
    );
  }
  if (item.type === "critique_chart") {
    return <RenderedFigure language={item.figure.language} code={item.figure.code} alt={item.figure.alt} packages={item.packages} datasets={item.datasets} />;
  }
  if (item.type === "choose" || item.type === "interpret") {
    return (
      <div className="space-y-3">
        {item.scenario && <Markdown text={item.scenario} />}
        {item.type === "choose" && item.graph && <PropertyGraphView graph={item.graph} />}
        {item.figure && <RenderedFigure language={item.figure.language} code={item.figure.code} alt={item.figure.alt} packages={item.packages} datasets={item.datasets} />}
        {item.output && <CodeBlock code={item.output} />}
      </div>
    );
  }
  if (item.type === "sql") return <SqlSchema datasets={item.schema_datasets} />;
  if (item.type === "predict" && item.graph) return <PropertyGraphView graph={item.graph} />;
  return null;
}

function SqlSchema({ datasets }: { datasets: string[] }) {
  const manifest = useManifest();
  if (!manifest) return null;
  return (
    <details className="panel p-3 text-sm" open>
      <summary className="cursor-pointer font-medium">Tables</summary>
      <div className="mt-2 space-y-2">
        {datasets.flatMap((ds) =>
          (manifest.datasets.find((d) => d.name === ds)?.files ?? [])
            .filter((f) => f.path.endsWith(".csv"))
            .map((f) => (
              <div key={f.path}>
                <code className="font-semibold">{f.path.replace(/\.csv$/, "").replace(/[^a-z0-9_]/gi, "_").toLowerCase()}</code>
                <span className="muted"> ({f.rows} rows): </span>
                <span className="font-mono text-xs">{(f.columns ?? []).map((c) => c.name).join(", ")}</span>
              </div>
            )),
        )}
      </div>
    </details>
  );
}

function DataTab({ item }: { item: ItemT }) {
  const manifest = useManifest();
  const datasets = item.type === "sql" ? item.schema_datasets : item.datasets;
  const [preview, setPreview] = useState<{ key: string; data: DataPreview } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const files = useMemo(
    () => datasets.flatMap((ds) => (manifest?.datasets.find((d) => d.name === ds)?.files ?? []).filter((f) => f.path.endsWith(".csv")).map((f) => ({ ds, f }))),
    [datasets, manifest],
  );
  if (!datasets.length) return <div className="muted p-3 text-sm">This exercise does not use a bundled dataset.</div>;
  const load = async (ds: string, path: string) => {
    setLoading(`${ds}/${path}`);
    setErr(null);
    try {
      setPreview({ key: `${ds}/${path}`, data: await runner.preview(item.language === "r" ? "r" : "python", ds, path) });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(null);
    }
  };
  return (
    <div className="space-y-3 p-3">
      <div className="flex flex-wrap gap-2">
        {files.map(({ ds, f }) => (
          <button key={`${ds}/${f.path}`} className="btn text-xs" onClick={() => load(ds, f.path)} disabled={!!loading}>
            /data/{ds}/{f.path}
          </button>
        ))}
      </div>
      {loading && <div className="muted text-sm">Loading preview of {loading}...</div>}
      {err && <div className="text-sm text-[var(--bad)]">{err}</div>}
      {preview && <PreviewView preview={preview.data} />}
    </div>
  );
}
