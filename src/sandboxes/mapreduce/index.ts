/** MapReduce sandbox: learner-defined mapper, reducer, combiner and partitioner run by framework.py in Pyodide. */
import { compareValues } from "../compare-docs";
import { runPython, type PyExec, type PyOutcome } from "../python-sandbox";
import { codeChecks, type DbItem, type Sandbox, type SandboxCheck } from "../types";

export interface MrFixture {
  /** Text input: one record per line, keyed by line number. */
  lines?: string[];
  /** Or explicit [key, value] records. */
  records?: [unknown, unknown][];
  splits?: number;
  reducers?: number;
  fail_task?: string;
  slow_task?: string;
  description?: string;
}

export interface MrTrace {
  splits: { task: string; input: number; input_sample: unknown[]; map_output: number; map_sample: unknown[]; combine_output: number | null; combine_sample: unknown[] | null; to_partition: number[] }[];
  partitions: { task: string; records: number; groups: number; group_sample: [unknown, unknown[], number][]; output: number }[];
  log: string[];
  counters: Record<string, number>;
  /** Output per reduce task: [key, value] pairs in the order the reducer wrote them. */
  output: [unknown, unknown][][];
}

export type MrRun = PyOutcome<MrTrace>;

const DEFAULT_CHECKS: DbItem["checks"] = [{ kind: "mr_output" }];

export class MapReduceSandbox implements Sandbox<MrFixture, string, MrRun, MrFixture> {
  private fx: MrFixture = { lines: [] };
  private solutions = new Map<string, MrRun>();

  constructor(
    private exec: PyExec,
    private framework: string,
  ) {}

  load(fixture: MrFixture) {
    this.fx = fixture;
    this.solutions.clear();
  }

  run(code: string): Promise<MrRun> {
    return runPython<MrTrace>(this.exec, this.framework, code, this.fx);
  }

  state(): MrFixture {
    return this.fx;
  }

  async grade(item: DbItem, code: string): Promise<SandboxCheck[]> {
    return (await this.gradeWithRun(item, code)).checks;
  }

  async gradeWithRun(item: DbItem, code: string): Promise<{ checks: SandboxCheck[]; run: MrRun }> {
    let sol = this.solutions.get(item.id);
    if (!sol) {
      sol = await this.run(item.solution_python ?? item.solution ?? "");
      if (!sol.result.ok) throw new Error(`The reference solution fails: ${sol.result.error}`);
      this.solutions.set(item.id, sol);
    }
    const mine = await this.run(code);
    if (!mine.result.ok) return { checks: [{ name: "The job runs", passed: false, message: mine.result.error }], run: mine };
    const got = mine.result;
    const want = sol.result as MrTrace & { ok: true };
    const out: SandboxCheck[] = [];
    for (const c of item.checks.length ? item.checks : DEFAULT_CHECKS) {
      if (c.kind === "mr_output") {
        const msg = compareValues(got.output.flat(), want.output.flat(), { ignore_order: true, ...c.options }, "output pairs");
        out.push({ name: c.label ?? "Job output", passed: !msg, message: msg ? `${msg}${c.hint ? ` ${c.hint}` : ""}` : `${want.output.flat().length} output pairs, as expected.` });
      } else if (c.kind === "mr_shuffle_max") {
        const n = got.counters.shuffled_records;
        out.push({
          name: c.label ?? `At most ${c.value} records shuffled`,
          passed: n <= c.value,
          message: n <= c.value ? `${n} records crossed the network.` : `${n} records crossed the network; at most ${c.value} allowed. Aggregate on the map side (a combiner or in-mapper combining) before the shuffle.${c.hint ? ` ${c.hint}` : ""}`,
        });
      } else if (c.kind === "mr_total_order") {
        const parts = got.output.filter((p) => p.length);
        let bad: string | null = null;
        const cmp = (a: unknown, b: unknown) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);
        for (let i = 0; i + 1 < parts.length && !bad; i++) {
          const lastKey = parts[i][parts[i].length - 1][0];
          const firstNext = parts[i + 1][0][0];
          const ordered = typeof lastKey === "number" && typeof firstNext === "number" ? lastKey <= firstNext : cmp(lastKey, firstNext) < 0;
          if (!ordered) bad = `reduce output ${i} ends with key ${JSON.stringify(lastKey)} but the next non-empty output starts with ${JSON.stringify(firstNext)}`;
        }
        out.push({
          name: c.label ?? "Outputs are globally sorted",
          passed: !bad,
          message: bad ? `Not globally sorted: ${bad}. Each reducer sorts only its own keys; the partitioner must send key ranges to reducers in order.${c.hint ? ` ${c.hint}` : ""}` : "Concatenating the reducers' outputs gives one sorted list.",
        });
      }
    }
    out.push(...codeChecks(item.checks, code));
    return { checks: out, run: mine };
  }
}
