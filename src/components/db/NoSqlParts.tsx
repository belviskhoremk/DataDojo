/** Panels for the NoSQL and distributed sandboxes: inputs to inspect and outputs to read. */
import { useMemo, useState } from "react";
import type { PropertyGraphT } from "../../content/schemas";
import { formatAnswer, type DProblem, type DQuestion } from "../../sandboxes/distributed";
import type { MrFixture, MrTrace } from "../../sandboxes/mapreduce";
import { show, type ShellRun } from "../../sandboxes/mongo/shell";
import type { MongoFixture } from "../../sandboxes/mongo";
import type { PregelGraph, PregelTrace } from "../../sandboxes/pregel";
import { formatReply, fromBytes, type CommandResult } from "../../sandboxes/redis/emulator";
import type { RedisState } from "../../sandboxes/redis";
import type { RowkeyFixture, RowkeyRun } from "../../sandboxes/rowkey";
import { DataTable } from "../Output";
import type { TablePreview } from "../../runtimes/protocol";

const pre = "max-h-96 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-2 font-mono text-xs whitespace-pre-wrap";

function table(columns: string[], rows: (string | number | null | undefined)[][], total = rows.length): TablePreview {
  return { columns, dtypes: columns.map(() => ""), rows: rows.map((r) => r.map((x) => (x === null || x === undefined ? "" : String(x)))), nrow: total, ncol: columns.length };
}

/* ------------------------------- MongoDB ------------------------------- */

export function MongoCollectionsPanel({ fixture }: { fixture: MongoFixture }) {
  const names = Object.keys(fixture.collections).sort();
  return (
    <details className="panel p-3" open>
      <summary className="cursor-pointer text-sm font-semibold">
        Collections ({names.length})
      </summary>
      <div className="mt-2 space-y-2">
        {names.map((n) => (
          <details key={n} className="text-sm">
            <summary className="cursor-pointer font-mono">
              {n} <span className="muted">({fixture.collections[n].length} documents)</span>
            </summary>
            <pre className={`${pre} mt-1`}>{fixture.collections[n].slice(0, 5).map((d) => show(d)).join("\n")}{fixture.collections[n].length > 5 ? `\n... ${fixture.collections[n].length - 5} more` : ""}</pre>
          </details>
        ))}
      </div>
    </details>
  );
}

export function MongoOutput({ run }: { run: ShellRun }) {
  const shown = run.results.slice(-4);
  return (
    <div className="space-y-2">
      {run.results.length > shown.length && <p className="muted text-xs">Showing the last {shown.length} of {run.results.length} statements.</p>}
      {shown.map((r, i) => {
        const docs = r.docs;
        return (
          <div key={i}>
            <div className="muted truncate font-mono text-xs">&gt; {r.statement.split("\n")[0]}</div>
            <pre className={pre}>
              {docs ? (docs.length ? `${docs.slice(0, 50).map((d) => show(d)).join("\n")}${docs.length > 50 ? `\n... ${docs.length - 50} more (${docs.length} in all)` : ""}` : "(no documents)") : show(r.value)}
            </pre>
          </div>
        );
      })}
      {run.error && (
        <div role="alert" className="rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] p-2 text-sm text-[var(--bad)]">
          {run.error.line ? `Line ${run.error.line}: ` : ""}
          {run.error.message}
        </div>
      )}
    </div>
  );
}

/* --------------------------------- Redis -------------------------------- */

export function RedisTranscript({ results }: { results: CommandResult[] }) {
  const shown = results.slice(-40);
  return (
    <div>
      {results.length > shown.length && <p className="muted text-xs">Showing the last {shown.length} of {results.length} replies.</p>}
      <pre className={pre} aria-label="Replies">
        {shown.map((r) => `> ${r.command}\n${formatReply(r.reply)}`).join("\n")}
      </pre>
    </div>
  );
}

export function RedisKeysPanel({ state, title = "Keys" }: { state: RedisState; title?: string }) {
  return (
    <details className="panel p-3" open>
      <summary className="cursor-pointer text-sm font-semibold">
        {title} ({state.keys.length}) <span className="muted font-normal">clock {new Date(state.clock).toISOString().replace(".000Z", "Z")}</span>
      </summary>
      <div className="mt-2">
        {state.keys.length ? (
          <DataTable table={table(["key", "type", "ttl", "value"], state.keys.slice(0, 60).map((k) => [k.key, k.type, k.ttl === -1 ? "" : `${k.ttl} s`, JSON.stringify(k.value)]), state.keys.length)} />
        ) : (
          <p className="muted text-sm">The database is empty.</p>
        )}
      </div>
    </details>
  );
}

export { fromBytes };

/* -------------------------------- Row keys ------------------------------ */

const REGION_COLORS = ["#4f8fd1", "#e8a33d", "#3aa17e", "#c9558f", "#8a6bd1", "#d1694f", "#5fb3c4", "#9aa13a"];

export function RowkeyFixturePanel({ fixture }: { fixture: RowkeyFixture }) {
  return (
    <div className="space-y-3">
      <section className="panel space-y-2 p-3 text-sm" aria-label="Table">
        <div className="font-semibold">
          Table <span className="font-mono">{fixture.table}</span> ({fixture.rows.length} rows, {fixture.regions} regions)
        </div>
        {fixture.description && <p className="muted">{fixture.description}</p>}
        <ul className="space-y-0.5">
          {fixture.fields.map((f) => (
            <li key={f.name}>
              <span className="font-mono">{f.name}</span> <span className="muted">({f.type})</span>
              {f.note && <span className="muted"> {f.note}</span>}
            </li>
          ))}
        </ul>
        <details>
          <summary className="muted cursor-pointer">Sample rows</summary>
          <DataTable table={table(fixture.fields.map((f) => f.name), fixture.rows.slice(0, 8).map((r) => fixture.fields.map((f) => r[f.name])), fixture.rows.length)} />
        </details>
      </section>
      <section className="panel space-y-1 p-3 text-sm" aria-label="Target queries">
        <div className="font-semibold">Queries the key must serve</div>
        <ol className="list-decimal space-y-1 pl-5">
          {fixture.queries.map((q) => (
            <li key={q.id}>
              <span className="font-mono text-xs">{q.id}</span> {q.description}
            </li>
          ))}
        </ol>
      </section>
      <p className="muted text-xs">
        Template: text and {"{field}"} parts, for example {"{sensor}#{day}"}. Functions: pad(f, n) zero-pads an integer to n digits; rev(f, n) stores 10^n - 1 - f so larger values sort first;
        salt(f, n) prefixes one of n buckets from a hash of f; hash(f, n) keeps n hex characters of a hash of f.
      </p>
    </div>
  );
}

export function RowkeyOutput({ run }: { run: RowkeyRun }) {
  const regionOf = (key: string) => {
    let r = 0;
    while (r + 1 < run.regions.length && key >= run.regions[r + 1].start) r++;
    return r;
  };
  const maxWrites = Math.max(1, ...run.regions.map((r) => r.writes));
  return (
    <div className="space-y-4">
      <section aria-label="Scans">
        <h2 className="h-section">Scans per query</h2>
        <DataTable
          table={table(
            ["query", "scans", "rows read", "rows returned", "range"],
            run.plans.map((p) => [
              p.query.id,
              p.ranges.length,
              p.scanned,
              p.returned,
              p.ranges.length === 1 ? `[${p.ranges[0].start || "start"}, ${p.ranges[0].stop ?? "end"})` : `${p.ranges.length} ranges`,
            ]),
          )}
        />
        {run.plans.some((p) => p.notes.length) && (
          <ul className="muted mt-1 list-disc space-y-0.5 pl-5 text-xs">
            {run.plans.flatMap((p) => p.notes.map((n, i) => <li key={`${p.query.id}-${i}`}>{`${p.query.id}: ${n}`}</li>))}
          </ul>
        )}
      </section>
      <section aria-label="Regions">
        <h2 className="h-section">Regions and recent writes</h2>
        <div className="space-y-1">
          {run.regions.map((r, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-16 font-mono">region {i + 1}</span>
              <span className="h-3 rounded" style={{ width: `${(r.writes / maxWrites) * 60 + 1}%`, background: REGION_COLORS[i % REGION_COLORS.length] }} aria-hidden />
              <span>
                {r.writes} writes, {r.rows} rows
              </span>
            </div>
          ))}
        </div>
      </section>
      <section aria-label="Sorted keys">
        <h2 className="h-section">
          Sorted keys <span className="muted font-normal">(average {run.avgKeyBytes.toFixed(1)} bytes)</span>
        </h2>
        <div className="max-h-72 overflow-auto rounded-lg border border-[var(--border)] font-mono text-xs">
          {run.keys.slice(0, 200).map((k, i) => (
            <div key={i} className="flex gap-2 px-2 py-0.5">
              <span className="inline-block h-3 w-1.5 shrink-0 rounded" style={{ background: REGION_COLORS[regionOf(k.key) % REGION_COLORS.length] }} aria-label={`region ${regionOf(k.key) + 1}`} />
              <span className={run.duplicates.some((d) => d.key === k.key) ? "text-[var(--bad)]" : ""}>{k.key}</span>
            </div>
          ))}
          {run.keys.length > 200 && <div className="muted px-2 py-1">... {run.keys.length - 200} more</div>}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------- MapReduce ------------------------------ */

export function MrFixturePanel({ fixture }: { fixture: MrFixture }) {
  const n = fixture.lines?.length ?? fixture.records?.length ?? 0;
  return (
    <details className="panel p-3" open>
      <summary className="cursor-pointer text-sm font-semibold">
        Input: {n} {fixture.lines ? "lines" : "records"}, {fixture.splits ?? 3} splits, {fixture.reducers ?? 2} reducers
      </summary>
      {fixture.description && <p className="muted mt-1 text-sm">{fixture.description}</p>}
      <pre className={`${pre} mt-2`}>
        {fixture.lines
          ? fixture.lines.slice(0, 20).map((l, i) => `${i}\t${l}`).join("\n")
          : (fixture.records ?? []).slice(0, 20).map(([k, v]) => `${JSON.stringify(k)}\t${JSON.stringify(v)}`).join("\n")}
        {n > 20 ? `\n... ${n - 20} more` : ""}
      </pre>
      <p className="muted mt-2 text-xs">
        Define mapper(key, value) and reducer(key, values), each yielding (key, value) pairs; optionally combiner(key, values) and partitioner(key, num_reducers). Text input arrives as (line number, line).
      </p>
    </details>
  );
}

export function MrOutput({ trace, printed }: { trace: MrTrace; printed: string }) {
  const c = trace.counters;
  const out = trace.output.flat();
  return (
    <div className="space-y-4">
      {trace.log.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-sm">
          {trace.log.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      <section aria-label="Counters">
        <h2 className="h-section">Counters</h2>
        <DataTable
          table={table(
            ["map in", "map out", "combine out", "shuffled records", "shuffled bytes", "reduce groups", "reduce out"],
            [[c.map_input_records, c.map_output_records, c.combine_input_records ? c.combine_output_records : "no combiner", c.shuffled_records, c.shuffled_bytes, c.reduce_input_groups, c.reduce_output_records]],
          )}
        />
      </section>
      <section aria-label="Map tasks">
        <h2 className="h-section">Map tasks</h2>
        <DataTable table={table(["task", "input", "map output", "after combine", "to each reducer"], trace.splits.map((s) => [s.task, s.input, s.map_output, s.combine_output ?? "", s.to_partition.join(" / ")]))} />
        <details className="mt-1 text-sm">
          <summary className="muted cursor-pointer">Map output of each task (first records)</summary>
          {trace.splits.map((s) => (
            <div key={s.task} className="mt-1">
              <div className="font-mono text-xs font-semibold">{s.task}</div>
              <pre className={pre}>{(s.combine_sample ?? s.map_sample).map((x) => JSON.stringify(x)).join("  ")}</pre>
            </div>
          ))}
        </details>
      </section>
      <section aria-label="Reduce tasks">
        <h2 className="h-section">Shuffle and reduce</h2>
        {trace.partitions.map((p) => (
          <details key={p.task} className="text-sm">
            <summary className="cursor-pointer">
              <span className="font-mono">{p.task}</span>: {p.records} records in {p.groups} groups, {p.output} output pairs
            </summary>
            <pre className={pre}>{p.group_sample.map(([k, vs, n]) => `${JSON.stringify(k)} <- ${JSON.stringify(vs)}${n > vs.length ? ` ... (${n})` : ""}`).join("\n")}</pre>
          </details>
        ))}
      </section>
      <section aria-label="Output">
        <h2 className="h-section">Output ({out.length} pairs)</h2>
        <DataTable table={table(["reducer", "key", "value"], trace.output.flatMap((part, i) => part.slice(0, 60).map(([k, v]) => [i, JSON.stringify(k), JSON.stringify(v)])), out.length)} />
      </section>
      {printed.trim() && (
        <details className="text-sm">
          <summary className="muted cursor-pointer">Printed output</summary>
          <pre className={pre}>{printed}</pre>
        </details>
      )}
    </div>
  );
}

/* --------------------------------- Pregel ------------------------------- */

/** A small graph drawn on a circle (or at given positions), with optional values under the labels. */
/** What GraphView draws: a Pregel graph, or a property graph whose edge labels are relationship types. */
interface DrawableGraph {
  directed?: boolean;
  vertices: (string | number)[];
  edges: [string | number, string | number, (number | string)?][];
  positions?: Record<string, [number, number]>;
}

export function GraphView({ graph, values }: { graph: DrawableGraph; values?: Record<string, unknown> | null }) {
  const ids = graph.vertices.map(String);
  const W = 360;
  const H = 260;
  const pos = useMemo(() => {
    const out: Record<string, [number, number]> = {};
    ids.forEach((id, i) => {
      const given = graph.positions?.[id];
      if (given) out[id] = [given[0] * W, given[1] * H];
      else {
        const a = (2 * Math.PI * i) / ids.length - Math.PI / 2;
        out[id] = [W / 2 + Math.cos(a) * (W / 2 - 40), H / 2 + Math.sin(a) * (H / 2 - 34)];
      }
    });
    return out;
  }, [graph, ids]);
  const directed = graph.directed !== false;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--panel-2)]" role="img" aria-label={`Graph with ${ids.length} vertices and ${graph.edges.length} edges`}>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--muted)" />
        </marker>
      </defs>
      {graph.edges.map((e, i) => {
        const [x1, y1] = pos[String(e[0])];
        const [x2, y2] = pos[String(e[1])];
        const d = Math.hypot(x2 - x1, y2 - y1) || 1;
        const r = 15;
        const sx = x1 + ((x2 - x1) / d) * r;
        const sy = y1 + ((y2 - y1) / d) * r;
        const tx = x2 - ((x2 - x1) / d) * r;
        const ty = y2 - ((y2 - y1) / d) * r;
        return (
          <g key={i}>
            <line x1={sx} y1={sy} x2={tx} y2={ty} stroke="var(--muted)" strokeWidth={1.2} markerEnd={directed ? "url(#arrow)" : undefined} />
            {e[2] !== undefined && (
              <text x={(sx + tx) / 2} y={(sy + ty) / 2 - 3} fontSize={10} textAnchor="middle" fill="var(--muted)">
                {e[2]}
              </text>
            )}
          </g>
        );
      })}
      {ids.map((id) => (
        <g key={id}>
          <circle cx={pos[id][0]} cy={pos[id][1]} r={15} fill="var(--panel)" stroke="var(--accent)" strokeWidth={1.5} />
          <text x={pos[id][0]} y={pos[id][1] + 4} fontSize={11} textAnchor="middle" fill="var(--text)" fontWeight={600}>
            {id}
          </text>
          {values && values[id] !== undefined && (
            <text x={pos[id][0]} y={pos[id][1] + 28} fontSize={10} textAnchor="middle" fill="var(--accent)">
              {typeof values[id] === "number" ? Number((values[id] as number).toFixed(3)) : typeof values[id] === "string" ? (values[id] as string) : JSON.stringify(values[id])}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function PregelFixturePanel({ graph }: { graph: PregelGraph }) {
  return (
    <section className="panel space-y-2 p-3 text-sm" aria-label="Graph">
      <div className="font-semibold">
        {graph.directed === false ? "Undirected" : "Directed"} graph: {graph.vertices.length} vertices, {graph.edges.length} edges
      </div>
      {graph.description && <p className="muted">{graph.description}</p>}
      <GraphView graph={graph} values={graph.values} />
      <p className="muted text-xs">
        compute(vertex, messages, superstep) reads and sets vertex.value, reads vertex.edges ((target, weight) pairs) and vertex.num_vertices, and calls vertex.send_message(target, m),
        vertex.send_to_neighbors(m), vertex.vote_to_halt(), vertex.aggregate(name, v) and vertex.get_aggregate(name). Optional: combiner(a, b) and AGGREGATORS = {"{"}"name": "sum"{"}"}. The module math is
        available.
      </p>
    </section>
  );
}

export function PregelOutput({ trace, graph, printed }: { trace: PregelTrace; graph: PregelGraph; printed: string }) {
  const [step, setStep] = useState(trace.steps.length - 1);
  const ids = graph.vertices.map(String);
  const cur = trace.steps[Math.min(step, trace.steps.length - 1)];
  const fmt = (v: unknown) => (typeof v === "number" ? String(Number(v.toFixed(4))) : JSON.stringify(v));
  return (
    <div className="space-y-4">
      <p className="text-sm">
        Halted after <strong>{trace.supersteps}</strong> supersteps; {trace.totals.messages_sent} messages sent, {trace.totals.messages_delivered} delivered (after combining), {trace.totals.network_messages} between workers.
      </p>
      {cur && (
        <section aria-label="Values by superstep" className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            Superstep
            <input type="range" min={0} max={trace.steps.length - 1} value={step} onChange={(e) => setStep(Number(e.target.value))} aria-label="Superstep to show" />
            <span className="font-mono">{cur.superstep}</span>
          </label>
          <GraphView graph={graph} values={cur.values ?? trace.values} />
        </section>
      )}
      <section aria-label="Supersteps">
        <h2 className="h-section">Supersteps</h2>
        <DataTable
          table={table(
            ["step", "active", "sent", "delivered", "network", ...(ids.length <= 10 ? ids : [])],
            trace.steps.map((s) => [s.superstep, s.active, s.sent, s.delivered, s.network, ...(ids.length <= 10 ? ids.map((id) => (s.values ? fmt(s.values[id]) : "")) : [])]),
          )}
        />
        <p className="muted text-xs">Values are shown at the end of each superstep. Messages sent in one superstep arrive in the next.</p>
      </section>
      {printed.trim() && (
        <details className="text-sm">
          <summary className="muted cursor-pointer">Printed output</summary>
          <pre className={pre}>{printed}</pre>
        </details>
      )}
    </div>
  );
}

/* ------------------------------ Distributed ----------------------------- */

export function DistributedWork({
  problem,
  answers,
  onChange,
  disabled,
  showModel,
}: {
  problem: DProblem;
  answers: Record<string, string>;
  onChange: (id: string, v: string) => void;
  disabled: boolean;
  showModel: boolean;
}) {
  return (
    <div className="space-y-4">
      <section className="panel space-y-2 p-4 text-sm" aria-label="Problem">
        <div className="font-semibold">{problem.title}</div>
        {problem.given.map((g, i) => (
          <p key={i}>{g}</p>
        ))}
        {problem.table && <DataTable table={table(problem.table.columns, problem.table.rows)} />}
        <p className="muted text-xs">Problem #{problem.seed}</p>
      </section>
      {problem.questions.map((q) => (
        <QuestionField key={q.id} q={q} value={answers[q.id] ?? ""} onChange={(v) => onChange(q.id, v)} disabled={disabled} showModel={showModel} />
      ))}
    </div>
  );
}

function QuestionField({ q, value, onChange, disabled, showModel }: { q: DQuestion; value: string; onChange: (v: string) => void; disabled: boolean; showModel: boolean }) {
  const id = `dq-${q.id}`;
  return (
    <div className="space-y-1">
      {q.kind === "bool" || q.kind === "choice" ? (
        <fieldset>
          <legend className="text-sm font-medium">{q.label}</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {(q.kind === "bool" ? ["yes", "no"] : q.choices!).map((c) => (
              <label key={c} className="flex items-center gap-1.5 text-sm">
                <input type="radio" name={id} value={c} checked={value === c} onChange={() => onChange(c)} disabled={disabled} />
                <span className="font-mono">{c}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <>
          <label htmlFor={id} className="block text-sm font-medium">
            {q.label}
            {q.unit ? ` (${q.unit})` : ""}
          </label>
          <input id={id} className="input font-mono" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} inputMode={q.kind === "number" ? "decimal" : undefined} autoComplete="off" />
        </>
      )}
      {showModel && (
        <p className="text-sm">
          <span className="muted">Answer: </span>
          <span className="font-mono">{formatAnswer(q.answer)}</span>. <span className="muted">{q.explain}</span>
        </p>
      )}
    </div>
  );
}

/** A property graph for Cypher items: the drawing, then every node's labels and properties and every relationship. */
export function PropertyGraphView({ graph }: { graph: PropertyGraphT }) {
  const asPregel: DrawableGraph = {
    directed: true,
    vertices: graph.nodes.map((n) => n.id),
    edges: graph.rels.map((r) => [r.from, r.to, r.type]),
    positions: graph.positions,
  };
  const labels = Object.fromEntries(graph.nodes.map((n) => [n.id, n.labels.map((l) => `:${l}`).join("")]));
  const fmt = (props: Record<string, string | number | boolean>) =>
    Object.keys(props).length ? `{${Object.entries(props).map(([k, v]) => `${k}: ${typeof v === "string" ? `'${v}'` : String(v)}`).join(", ")}}` : "";
  return (
    <section className="panel space-y-2 p-3 text-sm" aria-label="Graph">
      {graph.description && <p className="muted">{graph.description}</p>}
      <GraphView graph={asPregel} values={labels} />
      <details>
        <summary className="cursor-pointer text-xs font-medium">Nodes and relationships as text</summary>
        <ul className="mt-1 space-y-0.5 font-mono text-xs">
          {graph.nodes.map((n) => (
            <li key={n.id}>
              ({n.id}
              {labels[n.id]} {fmt(n.props)})
            </li>
          ))}
          {graph.rels.map((r, i) => (
            <li key={i}>
              ({r.from})-[:{r.type}
              {Object.keys(r.props).length ? ` ${fmt(r.props)}` : ""}]-&gt;({r.to})
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
