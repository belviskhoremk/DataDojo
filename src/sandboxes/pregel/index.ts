/** Pregel sandbox: a learner-defined compute() run superstep by superstep by framework.py in Pyodide. */
import { compareValues } from "../compare-docs";
import { runPython, type PyExec, type PyOutcome } from "../python-sandbox";
import { codeChecks, type DbItem, type Sandbox, type SandboxCheck } from "../types";

export interface PregelGraph {
  directed?: boolean;
  vertices: (string | number)[];
  edges: [string | number, string | number, number?][];
  /** Initial vertex values (default None). */
  values?: Record<string, unknown>;
  workers?: number;
  max_supersteps?: number;
  description?: string;
  /** Layout hints for the graph view. */
  positions?: Record<string, [number, number]>;
}

export interface PregelTrace {
  values: Record<string, unknown>;
  supersteps: number;
  steps: { superstep: number; active: number; sent: number; delivered: number; network: number; halted: number; values: Record<string, unknown> | null; aggregates: Record<string, unknown> }[];
  totals: { messages_sent: number; messages_delivered: number; network_messages: number; compute_calls: number };
  workers: Record<string, number>;
}

export type PregelRun = PyOutcome<PregelTrace>;

const DEFAULT_CHECKS: DbItem["checks"] = [{ kind: "pregel_result" }];

export class PregelSandbox implements Sandbox<PregelGraph, string, PregelRun, PregelGraph> {
  private graph: PregelGraph = { vertices: [], edges: [] };
  private solutions = new Map<string, PregelRun>();

  constructor(
    private exec: PyExec,
    private framework: string,
  ) {}

  load(graph: PregelGraph) {
    this.graph = graph;
    this.solutions.clear();
  }

  run(code: string): Promise<PregelRun> {
    return runPython<PregelTrace>(this.exec, this.framework, code, this.graph);
  }

  state(): PregelGraph {
    return this.graph;
  }

  async grade(item: DbItem, code: string): Promise<SandboxCheck[]> {
    return (await this.gradeWithRun(item, code)).checks;
  }

  async gradeWithRun(item: DbItem, code: string): Promise<{ checks: SandboxCheck[]; run: PregelRun }> {
    let sol = this.solutions.get(item.id);
    if (!sol) {
      sol = await this.run(item.solution_python ?? item.solution ?? "");
      if (!sol.result.ok) throw new Error(`The reference solution fails: ${sol.result.error}`);
      this.solutions.set(item.id, sol);
    }
    const mine = await this.run(code);
    if (!mine.result.ok) return { checks: [{ name: "The program runs", passed: false, message: mine.result.error }], run: mine };
    const got = mine.result;
    const want = sol.result as PregelTrace & { ok: true };
    const out: SandboxCheck[] = [];
    for (const c of item.checks.length ? item.checks : DEFAULT_CHECKS) {
      if (c.kind === "pregel_result") {
        const ids = Object.keys(want.values);
        const wrong = ids.filter((id) => compareValues(got.values[id], want.values[id], c.options) !== null);
        out.push({
          name: c.label ?? "Final vertex values",
          passed: wrong.length === 0,
          message: wrong.length
            ? `${wrong.length} of ${ids.length} vertices end with a wrong value, for example ${wrong[0]}: ${JSON.stringify(got.values[wrong[0]])}, expected ${JSON.stringify(want.values[wrong[0]])}.${c.hint ? ` ${c.hint}` : ""}`
            : `All ${ids.length} vertices end with the expected value.`,
        });
      } else if (c.kind === "pregel_supersteps_max") {
        out.push({
          name: c.label ?? `At most ${c.value} supersteps`,
          passed: got.supersteps <= c.value,
          message: got.supersteps <= c.value ? `Finished after ${got.supersteps} supersteps.` : `Took ${got.supersteps} supersteps; at most ${c.value} allowed.${c.hint ? ` ${c.hint}` : ""}`,
        });
      } else if (c.kind === "pregel_messages_max") {
        const n = got.totals.messages_delivered;
        out.push({
          name: c.label ?? `At most ${c.value} messages delivered`,
          passed: n <= c.value,
          message: n <= c.value ? `${n} messages delivered.` : `${n} messages delivered; at most ${c.value} allowed. Send only when your value changes, or add a combiner.${c.hint ? ` ${c.hint}` : ""}`,
        });
      }
    }
    out.push(...codeChecks(item.checks, code));
    return { checks: out, run: mine };
  }
}
