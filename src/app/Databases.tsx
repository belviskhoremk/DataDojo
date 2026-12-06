import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { EditorView } from "@codemirror/view";
import { CodeEditor } from "../components/CodeEditor";
import { QueryTree, relationToTable, RelationsPanel, SqlResults, SqlSchemaPanel, SymbolPalette } from "../components/db/DbParts";
import { SANDBOX_LABELS } from "../components/db/DbExerciseView";
import { NormalizationWork } from "../components/db/NormalizationWork";
import { ChecksList, DataTable } from "../components/Output";
import { PageHeader } from "../components/ui";
import { getContent } from "../content";
import { NormalizationSandbox } from "../sandboxes/normalization";
import { PRESETS } from "../sandboxes/normalization/generator";
import type { UserAnswers } from "../sandboxes/normalization/grade";
import { RelalgSandbox, type RelalgOutput } from "../sandboxes/relalg";
import type { Fixture } from "../sandboxes/relalg/eval";
import { sqlClient } from "../sandboxes/sql/client";
import type { SqlRunResult } from "../sandboxes/sql/engine";
import type { SandboxCheck } from "../sandboxes/types";
import { DistributedTrainer, MapReduceConsole, MongoConsole, PregelConsole, RedisConsole, RowkeyDesigner } from "./NoSqlConsoles";

type Tab = "course" | "sql" | "relalg" | "normalization" | "mongo" | "redis" | "rowkey" | "mapreduce" | "pregel" | "distributed";

const LIMITS: Record<string, string[]> = {
  sql: [
    "PostgreSQL compiled to WebAssembly (PGlite 0.6, PostgreSQL 19), single user: you cannot open two sessions to try concurrency.",
    "Every run starts from a fresh copy of the fixture, so changes do not persist between runs.",
    "A script runs as one implicit transaction unless you write BEGIN and COMMIT yourself; the first error stops it.",
    "No extensions beyond those bundled with PGlite; Oracle-only syntax (VARCHAR2, NUMBER, MINUS, CONNECT BY) is not accepted: see the dialect notes on items.",
  ],
  relalg: [
    "Set semantics: every result is a set, duplicates are removed.",
    "No aggregation (γ), no extended projection with expressions, no semi-join symbol (use a join and a projection).",
    "Binary operators have equal precedence and group from the left: use parentheses.",
  ],
  normalization: [
    "Up to 10 attributes named A, B, C, ...; values are assumed atomic (1NF).",
    "Multivalued dependencies, 4NF and 5NF are not covered.",
  ],
};

/** Free-play consoles for the database sandboxes, and the map of the databases course. */
export function DatabasesPage() {
  const [tab, setTab] = useState<Tab>("course");
  const tabs: [Tab, string][] = [
    ["course", "Course map"],
    ["sql", "SQL console"],
    ["relalg", "Relational algebra"],
    ["normalization", "Normalization trainer"],
    ["mongo", "MongoDB shell"],
    ["redis", "Redis"],
    ["rowkey", "Row-key designer"],
    ["mapreduce", "MapReduce"],
    ["pregel", "Pregel"],
    ["distributed", "Distributed systems"],
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Databases" subtitle="SQL, relational algebra, normalization, MongoDB, Redis, row keys, MapReduce, Pregel and distributed systems sandboxes that run in your browser, and the databases course mapped to modules." />
      <div role="tablist" aria-label="Database tools" className="flex flex-wrap gap-1">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`btn ${tab === id ? "btn-primary" : ""}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "course" && <CourseMap />}
        {tab === "sql" && <SqlConsole />}
        {tab === "relalg" && <RelalgConsole />}
        {tab === "normalization" && <NormalizationTrainer />}
        {tab === "mongo" && <MongoConsole />}
        {tab === "redis" && <RedisConsole />}
        {tab === "rowkey" && <RowkeyDesigner />}
        {tab === "mapreduce" && <MapReduceConsole />}
        {tab === "pregel" && <PregelConsole />}
        {tab === "distributed" && <DistributedTrainer />}
      </div>
    </div>
  );
}

function CourseMap() {
  const c = getContent();
  const dbItems = c.items.filter((i) => i.module.startsWith("DB"));
  const bySandbox = new Map<string, number>();
  for (const i of dbItems) {
    const k = i.type === "db" ? i.sandbox : "concept";
    bySandbox.set(k, (bySandbox.get(k) ?? 0) + 1);
  }
  const dbModules = c.modules.filter((m) => m.group === "databases");
  return (
    <div className="space-y-5">
      <section className="panel p-4">
        <h2 className="mb-2 font-semibold">Practice available</h2>
        <ul className="flex flex-wrap gap-2 text-sm">
          {[...bySandbox].map(([k, n]) => (
            <li key={k} className="chip">
              {SANDBOX_LABELS[k] ?? "Concept questions"}: {n}
            </li>
          ))}
          <li className="chip">Cards: {c.cards.filter((x) => x.module.startsWith("DB")).length}</li>
        </ul>
      </section>
      {c.curriculum.other_courses.map((oc) => (
        <section key={oc.id} className="panel p-4" aria-labelledby={`oc-${oc.id}`}>
          <h2 id={`oc-${oc.id}`} className="mb-3 font-semibold">
            {oc.title}
          </h2>
          <ul className="space-y-2 text-sm">
            {oc.lectures.map((l) => (
              <li key={l.id} className="flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-xs">{l.id}</span>
                <span className="min-w-56 flex-1">{l.title}</span>
                <span className="flex flex-wrap gap-1">
                  {l.modules.map((m) => (
                    <Link key={m} to={`/learn/${m}`} className="chip hover:underline">
                      {m} ({c.items.filter((i) => i.module === m).length})
                    </Link>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <p className="muted mt-3 text-xs">
            Items are original sibling problems on different schemas and graphs; the lecture slides, running examples and exercises are not reproduced.
          </p>
        </section>
      ))}
      <section className="panel p-4">
        <h2 className="mb-2 font-semibold">Modules</h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {dbModules.map((m) => (
            <li key={m.id}>
              <Link to={`/learn/${m.id}`} className="hover:underline">
                <span className="muted mr-1 font-mono">{m.id}</span>
                {m.title}
              </Link>
              <span className="muted"> {m.status === "complete" ? "" : `(${m.status.replace("_", " ")})`}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Limits({ sandbox }: { sandbox: string }) {
  return (
    <details className="text-sm">
      <summary className="muted cursor-pointer">What this sandbox does not do</summary>
      <ul className="muted mt-1 list-disc pl-5">
        {LIMITS[sandbox].map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </details>
  );
}

function fixtureNames(folder: string) {
  return Object.keys(getContent().fixtures)
    .filter((f) => f.startsWith(`${folder}/`))
    .sort();
}

function SqlConsole() {
  const names = fixtureNames("sql");
  const [name, setName] = useState(names.find((n) => n.includes("shop")) ?? names[0] ?? "");
  const fixture = getContent().fixtures[name] ?? "";
  const [code, setCode] = useState("SELECT *\nFROM product\nLIMIT 5;");
  const [res, setRes] = useState<SqlRunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setRes(await sqlClient.run(fixture, code));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="min-w-0 space-y-3">
        <label className="block text-sm">
          Database
          <select className="input mt-1" value={name} onChange={(e) => setName(e.target.value)}>
            {names.map((n) => (
              <option key={n} value={n}>
                {n.replace(/^sql\//, "").replace(/\.sql$/, "")}
              </option>
            ))}
          </select>
        </label>
        {fixture && <SqlSchemaPanel fixture={fixture} />}
        <details className="text-sm">
          <summary className="muted cursor-pointer">Show the fixture script</summary>
          <pre className="mt-1 max-h-80 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2 font-mono text-xs">{fixture}</pre>
        </details>
        <Limits sandbox="sql" />
      </div>
      <div className="min-w-0 space-y-3">
        <CodeEditor value={code} onChange={setCode} language="sql" onRun={run} label="SQL console" minHeight={200} />
        <button className="btn btn-primary" onClick={run} disabled={busy}>
          {busy ? "Running..." : "Run"} <span className="kbd">Ctrl+Enter</span>
        </button>
        {error && (
          <div role="alert" className="text-sm text-[var(--bad)]">
            {error}
          </div>
        )}
        {res && <SqlResults statements={res.statements} error={res.error} />}
      </div>
    </div>
  );
}

function RelalgConsole() {
  const names = fixtureNames("relalg");
  const [name, setName] = useState(names[0] ?? "");
  const fixture = useMemo<Fixture | null>(() => {
    try {
      return JSON.parse(getContent().fixtures[name] ?? "") as Fixture;
    } catch {
      return null;
    }
  }, [name]);
  const [code, setCode] = useState("");
  const [out, setOut] = useState<RelalgOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const view = useRef<EditorView | null>(null);
  const run = () => {
    if (!fixture) return;
    const sb = new RelalgSandbox();
    sb.load(fixture);
    try {
      setOut(sb.run(code));
      setError(null);
    } catch (e) {
      setOut(null);
      setError((e as Error).message);
    }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="min-w-0 space-y-3">
        <label className="block text-sm">
          Relations
          <select className="input mt-1" value={name} onChange={(e) => setName(e.target.value)}>
            {names.map((n) => (
              <option key={n} value={n}>
                {n.replace(/^relalg\//, "").replace(/\.json$/, "")}
              </option>
            ))}
          </select>
        </label>
        {fixture && <RelationsPanel relations={fixture.relations} />}
        <p className="muted text-xs">
          ASCII works too: select[cond](R), project[a, b](R), rename[S](R), R join S, R join[cond] S, R union S, R minus S, R cross S, R div S. Write T := expr; to name steps.
        </p>
        <Limits sandbox="relalg" />
      </div>
      <div className="min-w-0 space-y-3">
        <SymbolPalette view={view} />
        <CodeEditor value={code} onChange={setCode} language="text" onRun={run} label="Relational algebra console" minHeight={160} placeholder="π[name](σ[year = 1](Student))" viewRef={view} />
        <button className="btn btn-primary" onClick={run}>
          Evaluate <span className="kbd">Ctrl+Enter</span>
        </button>
        {error && (
          <div role="alert" className="rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] p-2 text-sm text-[var(--bad)]">
            {error}
          </div>
        )}
        {out && (
          <div className="space-y-3">
            <DataTable table={relationToTable(out.result)} />
            <h2 className="h-section">Query tree</h2>
            {out.steps.map((s) => (
              <div key={s.name}>
                <div className="font-mono text-xs font-semibold">{s.name} :=</div>
                <QueryTree node={s.tree} />
              </div>
            ))}
            <QueryTree node={out.tree} />
          </div>
        )}
      </div>
    </div>
  );
}

function NormalizationTrainer() {
  const [preset, setPreset] = useState(PRESETS[1].id);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const [answers, setAnswers] = useState<UserAnswers>({});
  const [checks, setChecks] = useState<SandboxCheck[] | null>(null);
  const [shown, setShown] = useState(false);
  const sb = useMemo(() => {
    const s = new NormalizationSandbox();
    s.load({ generator: { preset }, seed });
    return s;
  }, [preset, seed]);
  const problem = sb.state();
  const fresh = () => {
    setSeed(Math.floor(Math.random() * 1_000_000));
    setAnswers({});
    setChecks(null);
    setShown(false);
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
      <div className="space-y-3">
        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-sm font-medium">Difficulty</legend>
          {PRESETS.map((p) => (
            <label key={p.id} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="preset"
                checked={preset === p.id}
                onChange={() => {
                  setPreset(p.id);
                  fresh();
                }}
              />
              <span>
                <span className="font-medium">
                  {p.level}. {p.title}
                </span>
                <span className="muted block text-xs">{p.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Limits sandbox="normalization" />
        <p className="muted text-xs">Free practice is not recorded. The generated items under DB1 count toward mastery.</p>
      </div>
      <div className="space-y-3">
        {problem && (
          <NormalizationWork
            problem={problem}
            answers={answers}
            onChange={(q, v) => setAnswers((a) => ({ ...a, [q]: v }))}
            disabled={shown}
            showModel={shown}
          />
        )}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => setChecks(sb.run(answers))} disabled={shown}>
            Check answers
          </button>
          <button className="btn" onClick={() => setShown(true)}>
            Show model answers
          </button>
          <button className="btn btn-ghost" onClick={fresh}>
            New problem
          </button>
        </div>
        {checks && <ChecksList checks={checks} />}
      </div>
    </div>
  );
}
