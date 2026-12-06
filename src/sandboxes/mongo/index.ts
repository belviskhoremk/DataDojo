/** MongoDB sandbox: a mongosh-like shell over JSON collections (see shell.ts and README.md). */
import { compareValues } from "../compare-docs";
import { codeChecks, type DbItem, type Sandbox, type SandboxCheck } from "../types";
import { MongoDatabase, type Doc, type MongoFixture, type ShellRun } from "./shell";

export type { MongoFixture } from "./shell";

export interface MongoState {
  collections: { name: string; count: number; sample: Doc[]; indexes: { name: string; key: Record<string, unknown>; unique: boolean }[] }[];
}

function lastValue(run: ShellRun): { value: unknown; sorted: boolean } | null {
  const r = run.results[run.results.length - 1];
  if (!r) return null;
  return { value: r.docs ?? r.value, sorted: r.sorted };
}

const DEFAULT_CHECKS: DbItem["checks"] = [{ kind: "mongo_result" }];

export class MongoSandbox implements Sandbox<MongoFixture, string, ShellRun, MongoState> {
  private fixture: MongoFixture = { collections: {} };
  private db = new MongoDatabase();
  private solutions = new Map<string, { run: ShellRun; db: MongoDatabase }>();

  load(fixture: MongoFixture) {
    this.fixture = fixture;
    this.db = new MongoDatabase(fixture);
    this.solutions.clear();
  }

  /** Runs a script on a fresh copy of the fixture. */
  run(src: string): ShellRun {
    this.db = new MongoDatabase(this.fixture);
    return this.db.run(src);
  }

  /** Runs a script and returns the database it left behind. */
  runWithDb(src: string): { run: ShellRun; db: MongoDatabase } {
    const db = new MongoDatabase(this.fixture);
    return { run: db.run(src), db };
  }

  state(): MongoState {
    return {
      collections: [...this.db.collections.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, docs]) => ({
          name,
          count: docs.length,
          sample: docs.slice(0, 3),
          indexes: (this.db.indexes.get(name) ?? []).map((i) => ({ name: i.name, key: i.key, unique: i.unique })),
        })),
    };
  }

  private solution(item: DbItem) {
    let s = this.solutions.get(item.id);
    if (!s) {
      s = this.runWithDb(item.solution ?? "");
      if (s.run.error) throw new Error(`The reference solution fails: ${s.run.error.message}`);
      this.solutions.set(item.id, s);
    }
    return s;
  }

  grade(item: DbItem, src: string): SandboxCheck[] {
    return this.gradeWithRun(item, src).checks;
  }

  gradeWithRun(item: DbItem, src: string): { checks: SandboxCheck[]; run: ShellRun } {
    const sol = this.solution(item);
    const mine = this.runWithDb(src);
    this.db = mine.db;
    const out: SandboxCheck[] = [];
    if (mine.run.error) {
      out.push({ name: "The script runs", passed: false, message: `${mine.run.error.message}${mine.run.error.statement ? ` In: ${mine.run.error.statement}` : ""}` });
      return { checks: out, run: mine.run };
    }
    const checks = item.checks.length ? item.checks : DEFAULT_CHECKS;
    for (const c of checks) {
      switch (c.kind) {
        case "mongo_result": {
          let want: { value: unknown; sorted: boolean } | null;
          let got: { value: unknown; sorted: boolean } | null;
          if (c.query) {
            const wr = sol.db.clone().run(c.query);
            const gr = mine.db.clone().run(c.query);
            if (gr.error) {
              out.push({ name: c.label ?? "Result", passed: false, message: `Checking with ${c.query} failed: ${gr.error.message}` });
              continue;
            }
            want = lastValue(wr);
            got = lastValue(gr);
          } else {
            want = lastValue(sol.run);
            got = lastValue(mine.run);
          }
          if (!got) {
            out.push({ name: c.label ?? "Result", passed: false, message: "The script produced no result. End with the query whose result is the answer." });
            continue;
          }
          const ignore_order = c.options?.ignore_order ?? !want?.sorted;
          const msg = compareValues(got.value, want?.value, { ...c.options, ignore_order });
          out.push({ name: c.label ?? (c.query ? `Result of ${c.query}` : "Result"), passed: !msg, message: msg ? (c.hint ? `${msg} ${c.hint}` : msg) : "Matches the expected result." });
          break;
        }
        case "mongo_state": {
          const msg = compareValues(mine.db.coll(c.collection), sol.db.coll(c.collection), { ignore_order: true, ...c.options });
          out.push({
            name: c.label ?? `Collection ${c.collection}`,
            passed: !msg,
            message: msg ? `${c.collection} after your script: ${msg}${c.hint ? ` ${c.hint}` : ""}` : `${c.collection} has the expected contents.`,
          });
          break;
        }
        case "mongo_index": {
          const want = JSON.stringify(c.key);
          const ix = (mine.db.indexes.get(c.collection) ?? []).find((i) => JSON.stringify(i.key) === want);
          const ok = !!ix && (c.unique === undefined || ix.unique === c.unique);
          out.push({
            name: c.label ?? `Index on ${c.collection}`,
            passed: ok,
            message: ok
              ? `An index ${want}${c.unique ? " (unique)" : ""} exists.`
              : ix
                ? `The index ${want} exists but is ${ix.unique ? "" : "not "}unique.`
                : `No index with key ${want} on ${c.collection}. Field order and direction matter in a compound index.${c.hint ? ` ${c.hint}` : ""}`,
          });
          break;
        }
        default:
          break;
      }
    }
    out.push(...codeChecks(item.checks, src));
    return { checks: out, run: mine.run };
  }
}
