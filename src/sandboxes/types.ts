/**
 * Common interface of the database sandboxes (CLAUDE.md, "Database sandboxes"):
 * `load(fixture)`, `run(input)`, `state()`, `grade(item, input)`.
 */
import type { ItemT } from "../content/parse";

export type DbItem = Extract<ItemT, { type: "db" }>;

export interface SandboxCheck {
  name: string;
  passed: boolean;
  message: string;
}

export interface Sandbox<Fixture, Input, Output, State> {
  /** Loads the data the sandbox works on (SQL script, relations, generated problem...). */
  load(fixture: Fixture): Promise<void> | void;
  /** Runs one input against the loaded fixture without grading it. */
  run(input: Input): Promise<Output> | Output;
  /** What the learner can inspect: tables, relations, the problem statement. */
  state(): State;
  /** Grades an input for an item against the item's reference solution and checks. */
  grade(item: DbItem, input: Input): Promise<SandboxCheck[]> | SandboxCheck[];
}

/** Static code checks shared by the text-based sandboxes. */
export function codeChecks(checks: DbItem["checks"], code: string): SandboxCheck[] {
  const out: SandboxCheck[] = [];
  for (const c of checks) {
    if (c.kind !== "code_uses" && c.kind !== "code_avoids") continue;
    const hit = new RegExp(c.pattern, "im").test(code);
    const ok = c.kind === "code_uses" ? hit : !hit;
    out.push({ name: c.label ?? (c.kind === "code_uses" ? "Uses the required construct" : "Avoids the construct"), passed: ok, message: ok ? "Done." : c.message });
  }
  return out;
}
