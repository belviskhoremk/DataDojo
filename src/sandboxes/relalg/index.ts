import { codeChecks, type DbItem, type Sandbox, type SandboxCheck } from "../types";
import { compareRelations, Evaluator, type Fixture, type Relation, type TreeNode } from "./eval";

export type RelalgOutput = { result: Relation; tree: TreeNode; steps: { name: string; tree: TreeNode }[] };

/** Relational algebra sandbox: an in-house evaluator with set semantics over JSON fixtures. */
export class RelalgSandbox implements Sandbox<Fixture, string, RelalgOutput, Fixture> {
  private fixture: Fixture = { relations: {} };

  load(fixture: Fixture) {
    this.fixture = fixture;
  }

  /** Evaluates an expression or program; throws RelAlgError with a readable message. */
  run(src: string): RelalgOutput {
    return new Evaluator(this.fixture).run(src);
  }

  state(): Fixture {
    return this.fixture;
  }

  grade(item: DbItem, src: string): SandboxCheck[] {
    const expected = this.run(item.solution ?? "").result;
    const out: SandboxCheck[] = [];
    try {
      const cmp = compareRelations(this.run(src).result, expected);
      out.push({ name: "Result relation matches", passed: cmp.equal, message: cmp.message });
    } catch (e) {
      out.push({ name: "The expression evaluates", passed: false, message: (e as Error).message });
    }
    return [...out, ...codeChecks(item.checks, src)];
  }
}
