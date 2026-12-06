/** Distributed reasoning: generated problems with computed answers (see generators.ts and brute.ts). */
import type { DbItem, Sandbox, SandboxCheck } from "../types";
import { bruteForce } from "./brute";
import { distPreset, generateDist, type AnswerValue, type DProblem, type DQuestion } from "./generators";

export { DIST_PRESETS, FAMILIES, generateDist, distPreset } from "./generators";
export type { DProblem, DQuestion } from "./generators";

export type DistAnswers = Record<string, string>;

const norm = (s: string) => s.trim().replace(/^["'`]|["'`]$/g, "").trim();

/** Grades one raw answer; returns null when correct, otherwise what was wrong. */
export function checkAnswer(q: DQuestion, raw: string | undefined): string | null {
  const s = norm(raw ?? "");
  if (!s) return "No answer.";
  switch (q.kind) {
    case "number": {
      const m = /^-?\d+(\.\d+)?/.exec(s.replace(/,/g, ""));
      if (!m) return `"${s}" is not a number.`;
      const v = Number(m[0]);
      return Math.abs(v - Number(q.answer)) <= (q.tolerance ?? 1e-9) ? null : `${v} is not right.`;
    }
    case "bool": {
      const t = s.toLowerCase();
      const v = ["yes", "y", "true"].includes(t) ? true : ["no", "n", "false"].includes(t) ? false : null;
      if (v === null) return "Answer yes or no.";
      return v === q.answer ? null : `"${t}" is not right.`;
    }
    case "choice":
      return s.toLowerCase() === String(q.answer).toLowerCase() ? null : `${s} is not right.`;
    case "text":
      return s === q.answer ? null : `"${s}" is not right.`;
    case "list": {
      const got = s
        .split(/[,;\s]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      const want = q.answer as string[];
      const lower = (xs: string[]) => xs.map((x) => x.toLowerCase());
      if (q.ordered) return lower(got).join(",") === lower(want).join(",") ? null : `${got.join(", ")} is not the right list (order matters).`;
      const a = new Set(lower(got));
      const b = new Set(lower(want));
      const missing = [...b].filter((x) => !a.has(x));
      const extra = [...a].filter((x) => !b.has(x));
      if (!missing.length && !extra.length) return null;
      return `${extra.length ? `Not expected: ${extra.join(", ")}. ` : ""}${missing.length ? `${missing.length} missing.` : ""}`.trim();
    }
  }
}

export function formatAnswer(v: AnswerValue): string {
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "boolean") return v ? "yes" : "no";
  return String(v);
}

/** Grades answers to a generated problem: one check per question, with the explanation. */
export function gradeDistProblem(problem: DProblem, answers: DistAnswers): SandboxCheck[] {
  return problem.questions.map((q) => {
    const err = checkAnswer(q, answers[q.id]);
    return { name: q.label, passed: !err, message: err ? `${err} ${q.explain}` : q.explain };
  });
}

export interface DistFixture {
  preset: string;
  seed: number;
}

export class DistributedSandbox implements Sandbox<DistFixture, DistAnswers, SandboxCheck[], DProblem> {
  private problem: DProblem | null = null;

  load({ preset, seed }: DistFixture) {
    const p = distPreset(preset);
    if (!p) throw new Error(`Unknown distributed preset "${preset}"`);
    this.problem = generateDist(p.family, seed);
  }

  state(): DProblem {
    if (!this.problem) throw new Error("No problem loaded");
    return this.problem;
  }

  run(answers: DistAnswers): SandboxCheck[] {
    return gradeDistProblem(this.state(), answers);
  }

  grade(_item: DbItem, answers: DistAnswers): SandboxCheck[] {
    return this.run(answers);
  }
}

/** Generator answers against brute force, and model answers against the grader, for `n` seeds. */
export function distSelfCheck(preset: string, n = 1000): string[] {
  const p = distPreset(preset);
  if (!p) return [`unknown preset ${preset}`];
  const problems: string[] = [];
  for (let seed = 1; seed <= n && problems.length < 5; seed++) {
    let prob: DProblem;
    try {
      prob = generateDist(p.family, seed);
    } catch (e) {
      problems.push(`seed ${seed}: generator throws ${(e as Error).message}`);
      continue;
    }
    let brute: Record<string, AnswerValue>;
    try {
      brute = bruteForce(prob);
    } catch (e) {
      problems.push(`seed ${seed}: brute force throws ${(e as Error).message}`);
      continue;
    }
    const ids = new Set(prob.questions.map((q) => q.id));
    if (ids.size !== prob.questions.length) problems.push(`seed ${seed}: duplicate question ids`);
    for (const q of prob.questions) {
      if (!(q.id in brute)) problems.push(`seed ${seed}: brute force has no answer for ${q.id}`);
      else if (JSON.stringify(brute[q.id]) !== JSON.stringify(q.answer)) problems.push(`seed ${seed} ${q.id}: generator ${JSON.stringify(q.answer)}, brute force ${JSON.stringify(brute[q.id])}`);
      if (checkAnswer(q, formatAnswer(q.answer)) !== null) problems.push(`seed ${seed} ${q.id}: the model answer does not grade as correct`);
      if (q.kind === "choice" && !q.choices?.includes(String(q.answer))) problems.push(`seed ${seed} ${q.id}: answer not among the choices`);
      if (/—/.test(q.label + q.explain)) problems.push(`seed ${seed} ${q.id}: em dash in text`);
    }
  }
  return problems;
}
