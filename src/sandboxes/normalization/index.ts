import type { DbGenerator } from "../../content/schemas";
import type { DbItem, Sandbox, SandboxCheck } from "../types";
import { generate, type Problem } from "./generator";
import { gradeProblem, QUESTION_LABELS, type UserAnswers } from "./grade";
import { resolveSpec } from "./selfcheck";

/** Normalization sandbox: the fixture is a generator setting and a seed, producing one problem. */
export class NormalizationSandbox implements Sandbox<{ generator: DbGenerator; seed: number }, UserAnswers, SandboxCheck[], Problem | null> {
  private problem: Problem | null = null;

  load({ generator, seed }: { generator: DbGenerator; seed: number }) {
    const spec = resolveSpec(generator);
    if (!spec) throw new Error("Unknown normalization preset or incomplete generator settings.");
    this.problem = generate(spec, seed);
  }

  /** Grading is the only meaningful "run" for answers: it returns one result per question. */
  run(answers: UserAnswers): SandboxCheck[] {
    if (!this.problem) throw new Error("Load a problem first.");
    return gradeProblem(this.problem, answers).map((r) => ({ name: QUESTION_LABELS[r.question], passed: r.passed, message: r.message }));
  }

  state() {
    return this.problem;
  }

  grade(_item: DbItem, answers: UserAnswers): SandboxCheck[] {
    return this.run(answers);
  }
}
