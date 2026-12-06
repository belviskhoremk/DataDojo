/** Redis sandbox: command scripts against the emulator, graded on replies (see emulator.ts and README.md). */
import { compareValues } from "../compare-docs";
import { codeChecks, type DbItem, type Sandbox, type SandboxCheck } from "../types";
import { RedisDatabase, replyToJson, type CommandResult } from "./emulator";

export interface RedisRun {
  results: CommandResult[];
  /** Commands of the fixture that failed (an authoring error). */
  fixtureErrors: string[];
}

export interface RedisState {
  keys: ReturnType<RedisDatabase["dump"]>;
  clock: number;
}

const DEFAULT_CHECKS: DbItem["checks"] = [{ kind: "redis_last" }];

export class RedisSandbox implements Sandbox<string, string, RedisRun, RedisState> {
  private base = new RedisDatabase();
  private fixtureErrors: string[] = [];
  private db = new RedisDatabase();
  private solutions = new Map<string, { run: RedisRun; db: RedisDatabase }>();

  /** The fixture is itself a command script, run once. */
  load(fixture: string) {
    this.base = new RedisDatabase();
    this.fixtureErrors = this.base
      .run(fixture)
      .filter((r) => r.reply.t === "error")
      .map((r) => `${r.command}: ${r.reply.v}`);
    this.db = this.base.clone();
    this.solutions.clear();
  }

  runWithDb(script: string): { run: RedisRun; db: RedisDatabase } {
    const db = this.base.clone();
    return { run: { results: db.run(script), fixtureErrors: this.fixtureErrors }, db };
  }

  run(script: string): RedisRun {
    const r = this.runWithDb(script);
    this.db = r.db;
    return r.run;
  }

  state(): RedisState {
    return { keys: this.db.dump(), clock: this.db.now };
  }

  private solution(item: DbItem) {
    let s = this.solutions.get(item.id);
    if (!s) {
      s = this.runWithDb(item.solution ?? "");
      if (this.fixtureErrors.length) throw new Error(`The fixture has errors: ${this.fixtureErrors.join("; ")}`);
      this.solutions.set(item.id, s);
    }
    return s;
  }

  grade(item: DbItem, script: string): SandboxCheck[] {
    return this.gradeWithRun(item, script).checks;
  }

  gradeWithRun(item: DbItem, script: string): { checks: SandboxCheck[]; run: RedisRun } {
    const sol = this.solution(item);
    const mine = this.runWithDb(script);
    this.db = mine.db;
    const out: SandboxCheck[] = [];
    const last = (r: RedisRun) => r.results[r.results.length - 1];
    for (const c of item.checks.length ? item.checks : DEFAULT_CHECKS) {
      if (c.kind === "redis_last") {
        const g = last(mine.run);
        const w = last(sol.run);
        if (!g) {
          out.push({ name: c.label ?? "Last reply", passed: false, message: "No commands ran. End with the command whose reply is the answer." });
          continue;
        }
        const msg = compareValues(replyToJson(g.reply), w ? replyToJson(w.reply) : null, c.options, "elements");
        out.push({
          name: c.label ?? "Last reply",
          passed: !msg,
          message: msg ? `The reply to ${g.command}: ${msg}${c.hint ? ` ${c.hint}` : ""}` : "The last reply is the expected one.",
        });
      } else if (c.kind === "redis_query") {
        const g = mine.db.clone().run(c.command)[0];
        const w = sol.db.clone().run(c.command)[0];
        const msg = compareValues(replyToJson(g.reply), replyToJson(w.reply), c.options, "elements");
        out.push({
          name: c.label ?? c.command,
          passed: !msg,
          message: msg ? `After your commands, ${c.command} gives: ${msg}${c.hint ? ` ${c.hint}` : ""}` : `${c.command} gives the expected reply.`,
        });
      }
    }
    out.push(...codeChecks(item.checks, script));
    return { checks: out, run: mine.run };
  }
}
