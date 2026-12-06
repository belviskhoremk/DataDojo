import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { EditorView } from "@codemirror/view";
import { getContent } from "../../content";
import type { CheckResult } from "../../grading/grade";
import { recordItemAttempt } from "../../lib/progress";
import { hashString } from "../../planner/rng";
import { localDate } from "../../planner/weekly";
import { mapreduceSandbox, pregelSandbox } from "../../sandboxes/browser";
import { distPreset, generateDist, gradeDistProblem, type DProblem } from "../../sandboxes/distributed";
import type { MrFixture, MrRun } from "../../sandboxes/mapreduce";
import { MongoSandbox, type MongoFixture } from "../../sandboxes/mongo";
import type { ShellRun } from "../../sandboxes/mongo/shell";
import { generate, type Problem, type Question } from "../../sandboxes/normalization/generator";
import { gradeProblem, QUESTION_LABELS, type UserAnswers } from "../../sandboxes/normalization/grade";
import { resolveSpec } from "../../sandboxes/normalization/selfcheck";
import type { PregelGraph, PregelRun } from "../../sandboxes/pregel";
import { RedisSandbox, type RedisRun, type RedisState } from "../../sandboxes/redis";
import { RelalgSandbox } from "../../sandboxes/relalg";
import { evaluate, type Fixture, type TreeNode } from "../../sandboxes/relalg/eval";
import { RowkeySandbox, type RowkeyFixture, type RowkeyRun } from "../../sandboxes/rowkey";
import { SqlSandbox } from "../../sandboxes/sql";
import { sqlClient } from "../../sandboxes/sql/client";
import type { SqlRunResult } from "../../sandboxes/sql/engine";
import type { DbItem } from "../../sandboxes/types";
import { db } from "../../store/db";
import { CodeEditor, type EditorLanguage } from "../CodeEditor";
import { AfterPanel } from "../ItemParts";
import { Markdown } from "../Markdown";
import { ChecksList, DataTable } from "../Output";
import { BeyondBadge, Difficulty, SandboxBadge, TrackBadge } from "../ui";
import { QueryTree, relationToTable, RelationsPanel, SqlResults, SqlSchemaPanel, SymbolPalette } from "./DbParts";
import { NormalizationWork } from "./NormalizationWork";
import {
  DistributedWork,
  MongoCollectionsPanel,
  MongoOutput,
  MrFixturePanel,
  MrOutput,
  PregelFixturePanel,
  PregelOutput,
  RedisKeysPanel,
  RedisTranscript,
  RowkeyFixturePanel,
  RowkeyOutput,
} from "./NoSqlParts";

interface Props {
  item: DbItem;
  mode?: "practice" | "session" | "exam";
  sessionId?: string;
  examId?: string;
  onFinished?: (info: { passed: boolean; gaveUp: boolean }) => void;
}

export const SANDBOX_LABELS: Record<string, string> = {
  sql: "SQL (PostgreSQL)",
  relalg: "Relational algebra",
  normalization: "Normalization",
  mongo: "MongoDB",
  redis: "Redis",
  rowkey: "Row keys",
  mapreduce: "MapReduce",
  pregel: "Pregel",
  distributed: "Distributed systems",
};

/** Sandboxes answered with a form of generated questions rather than code. */
const FORM_SANDBOXES = new Set(["normalization", "distributed"]);

const EDITOR: Record<string, { language: EditorLanguage; label: string; placeholder: string; minHeight: number }> = {
  sql: { language: "sql", label: "SQL editor", placeholder: "SELECT ...", minHeight: 180 },
  relalg: { language: "text", label: "Relational algebra editor", placeholder: "π[a](σ[b = 1](R))", minHeight: 160 },
  mongo: { language: "javascript", label: "MongoDB shell", placeholder: "db.collection.find({ ... })", minHeight: 180 },
  redis: { language: "text", label: "Redis commands", placeholder: "SET key value", minHeight: 180 },
  rowkey: { language: "text", label: "Row-key template", placeholder: "{field}#{other}", minHeight: 60 },
  mapreduce: { language: "python", label: "MapReduce job (Python)", placeholder: "def mapper(key, value): ...", minHeight: 260 },
  pregel: { language: "python", label: "Pregel vertex program (Python)", placeholder: "def compute(vertex, messages, superstep): ...", minHeight: 260 },
};

// One SQL sandbox for the page: it caches reference runs per item and fixture.
const sqlSandbox = new SqlSandbox(sqlClient);

function sessionSeed(item: DbItem): number {
  return hashString(`${item.id}:${localDate(Date.now())}`) % 1_000_000;
}

function starterOf(item: DbItem): string {
  return item.sandbox === "mapreduce" || item.sandbox === "pregel" ? (item.starter_python ?? item.starter) : item.starter;
}

function solutionOf(item: DbItem): { code?: string; language?: string } {
  if (item.sandbox === "sql") return { code: item.solution_sql, language: "sql" };
  if (item.sandbox === "mapreduce" || item.sandbox === "pregel") return { code: item.solution_python, language: "python" };
  if (item.sandbox === "mongo") return { code: item.solution, language: "javascript" };
  return { code: item.solution };
}

type Outputs =
  | { kind: "sql"; run: SqlRunResult }
  | { kind: "relalg"; tree: TreeNode; steps: { name: string; tree: TreeNode }[] }
  | { kind: "mongo"; run: ShellRun }
  | { kind: "redis"; run: RedisRun; state: RedisState }
  | { kind: "rowkey"; run: RowkeyRun }
  | { kind: "mapreduce"; run: MrRun }
  | { kind: "pregel"; run: PregelRun };

/** A database item in its sandbox, with hints, submit, give up, and recording of the attempt. */
export function DbExerciseView({ item, mode = "practice", sessionId, examId, onFinished }: Props) {
  const exam = mode === "exam";
  const content = getContent();
  const fixtureText = item.fixture ? (content.fixtures[item.fixture] ?? "") : "";
  const starter = starterOf(item);
  const isForm = FORM_SANDBOXES.has(item.sandbox);
  const [code, setCode] = useState(starter);
  const [hints, setHints] = useState(0);
  const [submissions, setSubmissions] = useState(0);
  const [checks, setChecks] = useState<CheckResult[] | null>(null);
  const [busy, setBusy] = useState<"run" | "submit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState<{ passed: boolean; gaveUp: boolean } | null>(null);
  const [outputs, setOutputs] = useState<Outputs | null>(null);
  const [seed, setSeed] = useState(() => (mode === "practice" ? Math.floor(Math.random() * 1_000_000) : sessionSeed(item)));
  const [normAnswers, setNormAnswers] = useState<UserAnswers>({});
  const [distAnswers, setDistAnswers] = useState<Record<string, string>>({});
  const start = useRef(Date.now());
  const recorded = useRef(false);
  const viewRef = useRef<EditorView | null>(null);
  const draftKey = `item:${item.id}`;

  const fixtureJson = useMemo<unknown>(() => {
    if (!fixtureText || !item.fixture?.endsWith(".json")) return null;
    try {
      return JSON.parse(fixtureText);
    } catch {
      return null;
    }
  }, [item.fixture, fixtureText]);
  const spec = useMemo(() => (item.sandbox === "normalization" && item.generator ? resolveSpec(item.generator) : null), [item.sandbox, item.generator]);
  const problem = useMemo<Problem | null>(() => (spec ? generate(spec, seed) : null), [spec, seed]);
  const distProblem = useMemo<DProblem | null>(() => {
    const p = item.sandbox === "distributed" && item.generator?.preset ? distPreset(item.generator.preset) : undefined;
    return p ? generateDist(p.family, seed) : null;
  }, [item.sandbox, item.generator, seed]);
  const redisBase = useMemo(() => {
    if (item.sandbox !== "redis") return null;
    const sb = new RedisSandbox();
    sb.load(fixtureText);
    return sb.state();
  }, [item.sandbox, fixtureText]);

  const reset = useCallback(() => {
    setHints(0);
    setSubmissions(0);
    setChecks(null);
    setError(null);
    setFinished(null);
    setOutputs(null);
    setNormAnswers({});
    setDistAnswers({});
    start.current = Date.now();
    recorded.current = false;
  }, []);

  useEffect(() => {
    reset();
    setCode(starterOf(item));
    if (!exam && !FORM_SANDBOXES.has(item.sandbox)) db.drafts.get(draftKey).then((d) => d && setCode(d.code));
    if (item.sandbox === "sql" && fixtureText) sqlClient.warm(fixtureText);
  }, [item, draftKey, exam, fixtureText, reset]);

  useEffect(() => {
    if (exam || isForm) return;
    const t = setTimeout(() => {
      if (code !== starter) db.drafts.put({ key: draftKey, code, updatedAt: Date.now() });
    }, 600);
    return () => clearTimeout(t);
  }, [code, starter, isForm, draftKey, exam]);

  const answerText = () =>
    item.sandbox === "normalization"
      ? JSON.stringify({ seed, answers: normAnswers })
      : item.sandbox === "distributed"
        ? JSON.stringify({ seed, answers: distAnswers })
        : code;

  const finish = useCallback(
    async (info: { passed: boolean; gaveUp: boolean; checks?: CheckResult[] }) => {
      if (recorded.current) return;
      recorded.current = true;
      setFinished({ passed: info.passed, gaveUp: info.gaveUp });
      await recordItemAttempt({
        item,
        code: isForm ? undefined : code,
        answer: isForm ? answerText() : undefined,
        checks: info.checks,
        passed: info.passed,
        firstTry: submissions <= 1,
        hintsUsed: hints,
        retries: Math.max(0, submissions - 1),
        solutionViewed: info.gaveUp,
        gaveUp: info.gaveUp,
        durationMs: Date.now() - start.current,
        sessionId,
        examId,
      });
      if (info.passed) db.drafts.delete(draftKey);
      onFinished?.({ passed: info.passed, gaveUp: info.gaveUp });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item, code, submissions, hints, sessionId, examId, draftKey, onFinished, seed, normAnswers, distAnswers, isForm],
  );

  // Leaving after failed submissions counts as a failed attempt.
  const pending = useRef({ submissions, finish, checks });
  pending.current = { submissions, finish, checks };
  useEffect(
    () => () => {
      const p = pending.current;
      if (!recorded.current && p.submissions > 0) p.finish({ passed: false, gaveUp: false, checks: p.checks ?? undefined });
    },
    [item.id],
  );

  /** Runs (and with `grade`, grades) the code in the item's sandbox. */
  const execute = useCallback(
    async (grade: boolean): Promise<CheckResult[] | null> => {
      switch (item.sandbox) {
        case "sql": {
          if (!grade) {
            setOutputs({ kind: "sql", run: await sqlClient.run(fixtureText, code) });
            return null;
          }
          await sqlSandbox.load(fixtureText);
          const g = await sqlSandbox.gradeWithRun(item, code);
          setOutputs({ kind: "sql", run: g.run });
          return g.checks;
        }
        case "relalg": {
          const sb = new RelalgSandbox();
          sb.load(fixtureJson as Fixture);
          try {
            const out = grade ? sb.run(code) : evaluate(fixtureJson as Fixture, code);
            setOutputs({ kind: "relalg", tree: out.tree, steps: out.steps });
          } catch (e) {
            setOutputs(null);
            if (!grade) throw e;
          }
          return grade ? sb.grade(item, code) : null;
        }
        case "mongo": {
          const sb = new MongoSandbox();
          sb.load(fixtureJson as MongoFixture);
          if (!grade) {
            setOutputs({ kind: "mongo", run: sb.run(code) });
            return null;
          }
          const g = sb.gradeWithRun(item, code);
          setOutputs({ kind: "mongo", run: g.run });
          return g.checks;
        }
        case "redis": {
          const sb = new RedisSandbox();
          sb.load(fixtureText);
          if (!grade) {
            const run = sb.run(code);
            setOutputs({ kind: "redis", run, state: sb.state() });
            return null;
          }
          const g = sb.gradeWithRun(item, code);
          setOutputs({ kind: "redis", run: g.run, state: sb.state() });
          return g.checks;
        }
        case "rowkey": {
          const sb = new RowkeySandbox();
          sb.load(fixtureJson as RowkeyFixture);
          try {
            setOutputs({ kind: "rowkey", run: sb.run(code) });
          } catch (e) {
            setOutputs(null);
            if (!grade) throw e;
          }
          return grade ? sb.grade(item, code) : null;
        }
        case "mapreduce": {
          mapreduceSandbox.load(fixtureJson as MrFixture);
          if (!grade) {
            const run = await mapreduceSandbox.run(code);
            setOutputs({ kind: "mapreduce", run });
            if (!run.result.ok) throw new Error(run.result.error);
            return null;
          }
          const g = await mapreduceSandbox.gradeWithRun(item, code);
          setOutputs({ kind: "mapreduce", run: g.run });
          return g.checks;
        }
        case "pregel": {
          pregelSandbox.load(fixtureJson as PregelGraph);
          if (!grade) {
            const run = await pregelSandbox.run(code);
            setOutputs({ kind: "pregel", run });
            if (!run.result.ok) throw new Error(run.result.error);
            return null;
          }
          const g = await pregelSandbox.gradeWithRun(item, code);
          setOutputs({ kind: "pregel", run: g.run });
          return g.checks;
        }
        case "normalization":
          return problem ? gradeProblem(problem, normAnswers).map((r) => ({ name: QUESTION_LABELS[r.question], passed: r.passed, message: r.message })) : null;
        case "distributed":
          return distProblem ? gradeDistProblem(distProblem, distAnswers) : null;
      }
    },
    [item, code, fixtureText, fixtureJson, problem, normAnswers, distProblem, distAnswers],
  );

  const run = useCallback(async () => {
    if (busy || isForm) return;
    setError(null);
    setBusy("run");
    try {
      await execute(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, [busy, isForm, execute]);

  const submit = useCallback(async () => {
    if (busy || finished) return;
    setError(null);
    setBusy("submit");
    let results: CheckResult[];
    try {
      results = (await execute(true)) ?? [];
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
      return;
    }
    setBusy(null);
    setChecks(results);
    setSubmissions((n) => n + 1);
    const passed = results.length > 0 && results.every((r) => r.passed);
    if (passed || exam) await finish({ passed, gaveUp: false, checks: results });
  }, [busy, finished, execute, exam, finish]);

  const giveUp = useCallback(async () => {
    if (!confirm("Show the solution? This counts as not solved for spaced repetition.")) return;
    await finish({ passed: false, gaveUp: true, checks: checks ?? undefined });
  }, [finish, checks]);

  const newProblem = () => {
    reset();
    setSeed(Math.floor(Math.random() * 1_000_000));
  };

  useEffect(() => {
    if (exam) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest(".cm-editor") || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if ((e.key === "h" || e.key === "H") && !e.ctrlKey && !e.metaKey && !e.altKey) setHints((n) => Math.min(n + 1, item.hints.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exam, item.hints.length]);

  const done = finished !== null;
  const editor = EDITOR[item.sandbox];
  const solution = solutionOf(item);
  const python = item.sandbox === "mapreduce" || item.sandbox === "pregel";

  return (
    <article className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" aria-labelledby="item-title">
      <div className="min-w-0 space-y-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <SandboxBadge label={SANDBOX_LABELS[item.sandbox]} />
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
        {item.dialect_note && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2 text-sm">
            <span className="font-semibold">Dialect note. </span>
            {item.dialect_note}
          </div>
        )}
        {item.sandbox === "sql" && fixtureText && <SqlSchemaPanel fixture={fixtureText} />}
        {item.sandbox === "relalg" && fixtureJson !== null && <RelationsPanel relations={(fixtureJson as Fixture).relations} />}
        {item.sandbox === "relalg" && (
          <p className="muted text-xs">
            ASCII works too: select[cond](R), project[a, b](R), rename[S](R), R join S, R join[cond] S, R union S, R minus S, R cross S, R div S. Write T := expr; to name steps.
          </p>
        )}
        {item.sandbox === "mongo" && fixtureJson !== null && <MongoCollectionsPanel fixture={fixtureJson as MongoFixture} />}
        {item.sandbox === "redis" && redisBase && (
          <>
            <RedisKeysPanel state={redisBase} title="Keys before your commands" />
            <p className="muted text-xs">One command per line, as in redis-cli. CLOCK.ADVANCE seconds moves the simulated clock (it is not a Redis command).</p>
          </>
        )}
        {item.sandbox === "rowkey" && fixtureJson !== null && <RowkeyFixturePanel fixture={fixtureJson as RowkeyFixture} />}
        {item.sandbox === "mapreduce" && fixtureJson !== null && <MrFixturePanel fixture={fixtureJson as MrFixture} />}
        {item.sandbox === "pregel" && fixtureJson !== null && <PregelFixturePanel graph={fixtureJson as PregelGraph} />}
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
      </div>

      <div className="min-w-0 space-y-3">
        {editor && (
          <>
            {item.sandbox === "relalg" && <SymbolPalette view={viewRef} />}
            <CodeEditor
              value={code}
              onChange={setCode}
              language={editor.language}
              onRun={run}
              onSubmit={submit}
              minHeight={editor.minHeight}
              label={editor.label}
              placeholder={editor.placeholder}
              viewRef={viewRef}
            />
          </>
        )}
        {item.sandbox === "normalization" && problem && (
          <NormalizationWork problem={problem} answers={normAnswers} onChange={(q: Question, v) => setNormAnswers((a) => ({ ...a, [q]: v }))} disabled={done} showModel={done && !exam} />
        )}
        {item.sandbox === "distributed" && distProblem && (
          <DistributedWork problem={distProblem} answers={distAnswers} onChange={(q, v) => setDistAnswers((a) => ({ ...a, [q]: v }))} disabled={done} showModel={done && !exam} />
        )}
        {isForm && !problem && !distProblem && <div className="text-sm text-[var(--bad)]">This generator is misconfigured.</div>}

        <div className="flex flex-wrap items-center gap-2">
          {editor && (
            <button className="btn" onClick={run} disabled={!!busy}>
              {busy === "run" ? "Running..." : "Run"} <span className="kbd">Ctrl+Enter</span>
            </button>
          )}
          <button className="btn btn-primary" onClick={submit} disabled={!!busy || done} data-testid="submit">
            {busy === "submit" ? "Checking..." : isForm ? "Check answers" : "Submit"}
            {editor && <span className="kbd">Ctrl+Shift+Enter</span>}
          </button>
          {editor && !exam && (
            <button className="btn btn-ghost" onClick={() => setCode(starter)} disabled={!!busy}>
              Reset code
            </button>
          )}
          {isForm && mode === "practice" && (
            <button className="btn btn-ghost" onClick={newProblem}>
              New problem
            </button>
          )}
          {python && busy && <span className="muted text-xs">The first Python run loads Pyodide; later runs are quick.</span>}
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] p-2 text-sm text-[var(--bad)]">
            {error}
          </div>
        )}
        {checks && <ChecksList checks={checks} />}
        {outputs && <OutputsView outputs={outputs} graph={item.sandbox === "pregel" ? (fixtureJson as PregelGraph) : null} />}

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
        {!exam && !done && (
          <button className="btn btn-ghost text-sm" onClick={giveUp}>
            Give up and show the {isForm ? "answers" : "solution"}
          </button>
        )}
      </div>

      {done && !exam && (
        <div className="lg:col-span-2">
          <AfterPanel
            explanation={item.explanation}
            otherLanguage={item.other_language}
            pitfalls={item.pitfalls}
            sources={item.sources}
            solution={solution.code}
            solutionLanguage={solution.language}
          />
        </div>
      )}
    </article>
  );
}

function OutputsView({ outputs, graph }: { outputs: Outputs; graph: PregelGraph | null }) {
  switch (outputs.kind) {
    case "sql":
      return (
        <section aria-label="Result" className="space-y-1">
          <h2 className="h-section">Result</h2>
          <SqlResults statements={outputs.run.statements} error={outputs.run.error} />
        </section>
      );
    case "relalg":
      return (
        <section aria-label="Result" className="space-y-2">
          <h2 className="h-section">Result</h2>
          <DataTable table={relationToTable(outputs.tree.result)} />
          <details>
            <summary className="h-section cursor-pointer">Query tree and intermediate results</summary>
            <div className="mt-2 space-y-3">
              {outputs.steps.map((s) => (
                <div key={s.name}>
                  <div className="font-mono text-xs font-semibold">{s.name} :=</div>
                  <QueryTree node={s.tree} />
                </div>
              ))}
              <QueryTree node={outputs.tree} />
            </div>
          </details>
        </section>
      );
    case "mongo":
      return (
        <section aria-label="Result" className="space-y-1">
          <h2 className="h-section">Result</h2>
          <MongoOutput run={outputs.run} />
        </section>
      );
    case "redis":
      return (
        <section aria-label="Replies" className="space-y-3">
          <h2 className="h-section">Replies</h2>
          <RedisTranscript results={outputs.run.results} />
          <RedisKeysPanel state={outputs.state} title="Keys after your commands" />
        </section>
      );
    case "rowkey":
      return <RowkeyOutput run={outputs.run} />;
    case "mapreduce":
      return outputs.run.result.ok ? <MrOutput trace={outputs.run.result} printed={outputs.run.printed} /> : null;
    case "pregel":
      return outputs.run.result.ok && graph ? <PregelOutput trace={outputs.run.result} graph={graph} printed={outputs.run.printed} /> : null;
  }
}
