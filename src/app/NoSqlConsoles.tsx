import { useMemo, useState } from "react";
import { CodeEditor, type EditorLanguage } from "../components/CodeEditor";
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
} from "../components/db/NoSqlParts";
import { ChecksList } from "../components/Output";
import { getContent } from "../content";
import { mapreduceSandbox, pregelSandbox } from "../sandboxes/browser";
import { DIST_PRESETS, generateDist, gradeDistProblem } from "../sandboxes/distributed";
import type { MrFixture, MrRun } from "../sandboxes/mapreduce";
import { MongoSandbox, type MongoFixture } from "../sandboxes/mongo";
import type { ShellRun } from "../sandboxes/mongo/shell";
import type { PregelGraph, PregelRun } from "../sandboxes/pregel";
import { RedisSandbox, type RedisRun, type RedisState } from "../sandboxes/redis";
import { RowkeySandbox, type RowkeyFixture, type RowkeyRun } from "../sandboxes/rowkey";
import type { SandboxCheck } from "../sandboxes/types";

/** What each NoSQL sandbox does not do, shown under its console. */
export const NOSQL_LIMITS: Record<string, string[]> = {
  mongo: [
    "A mongosh-like shell over the mingo query engine: find, aggregate, CRUD, unique indexes. Indexes are recorded but do not change how queries run, and there is no explain().",
    "No transactions, sessions, change streams, bulkWrite, find-and-modify methods, text or geo indexes, replica sets or sharding.",
    "Every run starts from a fresh copy of the collections.",
  ],
  redis: [
    "An emulator of about 130 commands, compared with Redis 7.4. One client, one database (0); WATCH does nothing and blocking commands never wait.",
    "A simulated clock: CLOCK.ADVANCE seconds (not a Redis command) moves time so you can watch keys expire.",
    "HyperLogLog counts are exact here; set, KEYS and SCAN replies are sorted. No Lua, pub/sub, streams, persistence or replication.",
  ],
  rowkey: [
    "Keys are text built from a template; byte-level binary encodings, column families, versions and filters are not modelled.",
    "Regions split the sorted keys evenly; real split policies, block caches and Bloom filters are not modelled.",
  ],
  mapreduce: [
    "A simulator in Python (Pyodide): stages run one after the other, so there is no real parallelism or timing.",
    "Input is lines or (key, value) records from the fixture; no HDFS, secondary sort or custom counters.",
  ],
  pregel: [
    "A BSP simulator in Python (Pyodide): no graph mutation, checkpoints or master compute.",
    "Runs stop after 60 supersteps unless the graph sets max_supersteps.",
  ],
  distributed: ["Generated problems with answers recomputed by brute force; timing, gossip, read repair and consensus protocols are not simulated."],
};

function Limits({ sandbox }: { sandbox: string }) {
  return (
    <details className="text-sm">
      <summary className="muted cursor-pointer">What this sandbox does not do</summary>
      <ul className="muted mt-1 list-disc pl-5">
        {NOSQL_LIMITS[sandbox].map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </details>
  );
}

function fixturesIn(folder: string): string[] {
  return Object.keys(getContent().fixtures)
    .filter((f) => f.startsWith(`${folder}/`))
    .sort();
}

function parseJson<T>(name: string): T | null {
  try {
    return JSON.parse(getContent().fixtures[name] ?? "") as T;
  } catch {
    return null;
  }
}

function FixturePicker({ label, folder, value, onChange }: { label: string; folder: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-sm">
      {label}
      <select className="input mt-1" value={value} onChange={(e) => onChange(e.target.value)}>
        {fixturesIn(folder).map((n) => (
          <option key={n} value={n}>
            {n.slice(folder.length + 1).replace(/\.(json|redis)$/, "")}
          </option>
        ))}
      </select>
    </label>
  );
}

function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] p-2 text-sm text-[var(--bad)]">
      {error}
    </div>
  );
}

/** Left column with the fixture and limits, right column with an editor, a run button and the output. */
function ConsoleLayout({
  left,
  sandbox,
  code,
  setCode,
  language,
  label,
  run,
  busy,
  minHeight,
  children,
}: {
  left: React.ReactNode;
  sandbox: string;
  code: string;
  setCode: (s: string) => void;
  language: EditorLanguage;
  label: string;
  run: () => void;
  busy?: boolean;
  minHeight: number;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="min-w-0 space-y-3">
        {left}
        <Limits sandbox={sandbox} />
        <p className="muted text-xs">Free practice is not recorded. The items of each module count toward mastery.</p>
      </div>
      <div className="min-w-0 space-y-3">
        <CodeEditor value={code} onChange={setCode} language={language} onRun={run} label={label} minHeight={minHeight} />
        <button className="btn btn-primary" onClick={run} disabled={busy}>
          {busy ? "Running..." : "Run"} <span className="kbd">Ctrl+Enter</span>
        </button>
        {children}
      </div>
    </div>
  );
}

export function MongoConsole() {
  const [name, setName] = useState(fixturesIn("mongo")[0] ?? "");
  const fixture = useMemo(() => parseJson<MongoFixture>(name), [name]);
  const [code, setCode] = useState('db.trips.find({ city: "Kara" }, { fare: 1, status: 1 }).sort({ fare: -1 }).limit(5)');
  const [out, setOut] = useState<ShellRun | null>(null);
  const run = () => {
    if (!fixture) return;
    const sb = new MongoSandbox();
    sb.load(fixture);
    setOut(sb.run(code));
  };
  return (
    <ConsoleLayout
      sandbox="mongo"
      code={code}
      setCode={setCode}
      language="javascript"
      label="MongoDB shell"
      run={run}
      minHeight={180}
      left={
        <>
          <FixturePicker label="Database" folder="mongo" value={name} onChange={setName} />
          {fixture && <MongoCollectionsPanel fixture={fixture} />}
        </>
      }
    >
      {out && <MongoOutput run={out} />}
    </ConsoleLayout>
  );
}

export function RedisConsole() {
  const [name, setName] = useState(fixturesIn("redis")[0] ?? "");
  const script = getContent().fixtures[name] ?? "";
  const base = useMemo(() => {
    const sb = new RedisSandbox();
    sb.load(script);
    return sb.state();
  }, [script]);
  const [code, setCode] = useState("ZRANGE drivers:rating 0 2 REV WITHSCORES\nTTL session:91bc\nCLOCK.ADVANCE 600\nEXISTS session:91bc");
  const [out, setOut] = useState<{ run: RedisRun; state: RedisState } | null>(null);
  const run = () => {
    const sb = new RedisSandbox();
    sb.load(script);
    const r = sb.run(code);
    setOut({ run: r, state: sb.state() });
  };
  return (
    <ConsoleLayout
      sandbox="redis"
      code={code}
      setCode={setCode}
      language="text"
      label="Redis commands"
      run={run}
      minHeight={180}
      left={
        <>
          <FixturePicker label="Data" folder="redis" value={name} onChange={setName} />
          <RedisKeysPanel state={base} title="Keys before your commands" />
        </>
      }
    >
      {out && (
        <div className="space-y-3">
          <RedisTranscript results={out.run.results} />
          <RedisKeysPanel state={out.state} title="Keys after your commands" />
        </div>
      )}
    </ConsoleLayout>
  );
}

export function RowkeyDesigner() {
  const [name, setName] = useState(fixturesIn("rowkey")[0] ?? "");
  const fixture = useMemo(() => parseJson<RowkeyFixture>(name), [name]);
  const [code, setCode] = useState("{station}#{pollutant}#{day}#{ts}");
  const [out, setOut] = useState<RowkeyRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = () => {
    if (!fixture) return;
    const sb = new RowkeySandbox();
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
    <ConsoleLayout
      sandbox="rowkey"
      code={code}
      setCode={setCode}
      language="text"
      label="Row-key template"
      run={run}
      minHeight={60}
      left={
        <>
          <FixturePicker label="Table" folder="rowkey" value={name} onChange={setName} />
          {fixture && <RowkeyFixturePanel fixture={fixture} />}
        </>
      }
    >
      <ErrorBox error={error} />
      {out && <RowkeyOutput run={out} />}
    </ConsoleLayout>
  );
}

const WORD_COUNT = `import re

def mapper(key, line):
    for word in re.findall(r"[a-z']+", line.lower()):
        yield word, 1

def reducer(word, counts):
    yield word, sum(counts)

combiner = reducer
`;

export function MapReduceConsole() {
  const [name, setName] = useState(fixturesIn("mapreduce").find((n) => n.endsWith("books.json")) ?? fixturesIn("mapreduce")[0] ?? "");
  const fixture = useMemo(() => parseJson<MrFixture>(name), [name]);
  const [code, setCode] = useState(WORD_COUNT);
  const [out, setOut] = useState<MrRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!fixture || busy) return;
    setBusy(true);
    setError(null);
    try {
      mapreduceSandbox.load(fixture);
      const r = await mapreduceSandbox.run(code);
      setOut(r);
      if (!r.result.ok) setError(r.result.error);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <ConsoleLayout
      sandbox="mapreduce"
      code={code}
      setCode={setCode}
      language="python"
      label="MapReduce job (Python)"
      run={run}
      busy={busy}
      minHeight={260}
      left={
        <>
          <FixturePicker label="Input" folder="mapreduce" value={name} onChange={setName} />
          {fixture && <MrFixturePanel fixture={fixture} />}
        </>
      }
    >
      {busy && <p className="muted text-xs">The first run loads Pyodide; later runs are quick.</p>}
      <ErrorBox error={error} />
      {out?.result.ok && <MrOutput trace={out.result} printed={out.printed} />}
    </ConsoleLayout>
  );
}

const MAX_VALUE = `def compute(vertex, messages, superstep):
    if superstep == 0:
        vertex.value = vertex.value if vertex.value is not None else 0
        vertex.send_to_neighbors(vertex.value)
    elif messages and max(messages) > vertex.value:
        vertex.value = max(messages)
        vertex.send_to_neighbors(vertex.value)
    vertex.vote_to_halt()
`;

export function PregelConsole() {
  const [name, setName] = useState(fixturesIn("pregel").find((n) => n.endsWith("ring.json")) ?? fixturesIn("pregel")[0] ?? "");
  const graph = useMemo(() => parseJson<PregelGraph>(name), [name]);
  const [code, setCode] = useState(MAX_VALUE);
  const [out, setOut] = useState<PregelRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!graph || busy) return;
    setBusy(true);
    setError(null);
    try {
      pregelSandbox.load(graph);
      const r = await pregelSandbox.run(code);
      setOut(r);
      if (!r.result.ok) setError(r.result.error);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <ConsoleLayout
      sandbox="pregel"
      code={code}
      setCode={setCode}
      language="python"
      label="Pregel vertex program (Python)"
      run={run}
      busy={busy}
      minHeight={260}
      left={
        <>
          <FixturePicker label="Graph" folder="pregel" value={name} onChange={setName} />
          {graph && <PregelFixturePanel graph={graph} />}
        </>
      }
    >
      {busy && <p className="muted text-xs">The first run loads Pyodide; later runs are quick.</p>}
      <ErrorBox error={error} />
      {out?.result.ok && graph && <PregelOutput trace={out.result} graph={graph} printed={out.printed} />}
    </ConsoleLayout>
  );
}

export function DistributedTrainer() {
  const [preset, setPreset] = useState(DIST_PRESETS[0].id);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<SandboxCheck[] | null>(null);
  const [shown, setShown] = useState(false);
  const family = DIST_PRESETS.find((p) => p.id === preset)?.family ?? DIST_PRESETS[0].family;
  const problem = useMemo(() => generateDist(family, seed), [family, seed]);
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
          <legend className="mb-1 text-sm font-medium">Topic</legend>
          {DIST_PRESETS.map((p) => (
            <label key={p.id} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="dist-preset"
                checked={preset === p.id}
                onChange={() => {
                  setPreset(p.id);
                  fresh();
                }}
              />
              <span>
                <span className="font-medium">{p.title}</span>
                <span className="muted block text-xs">{p.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Limits sandbox="distributed" />
        <p className="muted text-xs">Free practice is not recorded. The generated items under DB5, DB6, DB7 and DB11 count toward mastery.</p>
      </div>
      <div className="space-y-3">
        <DistributedWork problem={problem} answers={answers} onChange={(q, v) => setAnswers((a) => ({ ...a, [q]: v }))} disabled={shown} showModel={shown} />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => setChecks(gradeDistProblem(problem, answers))} disabled={shown}>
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
