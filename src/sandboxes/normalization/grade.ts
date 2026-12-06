import {
  closureMask,
  equivalentMask,
  formatFD,
  impliesMask,
  isSubset,
  isSuperkey,
  losslessMask,
  NORMAL_FORMS,
  normalFormMask,
  parseAttrList,
  parseFDs,
  preservesMask,
  projectMask,
  Universe,
  type MFD,
} from "./fd";
import { solve, type Answers, type Problem, type Question } from "./generator";

export type UserAnswers = Partial<Record<Question, string>>;

export interface QuestionResult {
  question: Question;
  passed: boolean;
  message: string;
}

export const QUESTION_LABELS: Record<Question, string> = {
  closure: "Attribute closure",
  candidate_keys: "Candidate keys",
  highest_normal_form: "Highest normal form",
  minimal_cover: "Minimal cover",
  lossless: "Lossless join",
  dependency_preserving: "Dependency preservation",
  bcnf_decomposition: "BCNF decomposition",
  "3nf_synthesis": "3NF synthesis",
};

/** "ABC; CD" or "R1(A, B, C)\nR2(C, D)" -> [[A,B,C],[C,D]]. */
export function parseRelations(s: string, attrs: string[]): string[][] {
  return s
    .split(/[;\n]+|\)\s*,\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const m = /\(([^)]*)\)?/.exec(x);
      return parseAttrList(m ? m[1] : x, attrs);
    })
    .filter((r) => r.length);
}

/** Keys separated by semicolons, newlines or "or": "AB; AC" or "{A,B}, {A,C}". */
export function parseKeys(s: string, attrs: string[]): string[][] {
  return s
    .split(/[;\n]+|\}\s*,\s*\{|\bor\b/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => parseAttrList(x, attrs));
}

function parseYesNo(s: string | undefined): boolean | null {
  const t = (s ?? "").trim().toLowerCase();
  if (["yes", "y", "true", "1", "lossless", "preserving"].includes(t)) return true;
  if (["no", "n", "false", "0", "lossy"].includes(t)) return false;
  return null;
}

const setKey = (m: number) => String(m);

export function gradeQuestion(p: Problem, q: Question, raw: string | undefined, answers: Answers = solve(p)): QuestionResult {
  const u = new Universe(p.attrs);
  const fds: MFD[] = p.fds.map((f) => u.fd(f));
  const all = u.all;
  const fmt = (m: number) => `{${u.names(m).join(u.attrs.every((a) => a.length === 1) ? "" : ", ")}}`;
  const fail = (message: string): QuestionResult => ({ question: q, passed: false, message });
  const ok = (message: string): QuestionResult => ({ question: q, passed: true, message });
  const input = (raw ?? "").trim();
  if (!input && q !== "lossless" && q !== "dependency_preserving") return fail("No answer given.");
  try {
    switch (q) {
      case "closure": {
        const got = u.mask(parseAttrList(input, p.attrs));
        const want = u.mask(answers.closure);
        if (got === want) return ok(`Correct: ${fmt(want)}.`);
        const missing = want & ~got;
        const extra = got & ~want;
        return fail(
          [
            missing ? `${fmt(missing)} is also in the closure: keep applying FDs until nothing changes.` : "",
            extra ? `${fmt(extra)} is not determined by ${fmt(u.mask(p.closureOf))}.` : "",
          ]
            .filter(Boolean)
            .join(" "),
        );
      }
      case "candidate_keys": {
        const got = parseKeys(input, p.attrs).map((k) => u.mask(k));
        const want = answers.candidate_keys.map((k) => u.mask(k));
        const wantSet = new Set(want.map(setKey));
        for (const k of got) {
          if (wantSet.has(setKey(k))) continue;
          if (!isSuperkey(k, all, fds)) return fail(`${fmt(k)} is not a key: its closure is ${fmt(closureMask(k, fds))}, not every attribute.`);
          return fail(`${fmt(k)} is a superkey but not minimal: a smaller subset already determines everything.`);
        }
        const gotSet = new Set(got.map(setKey));
        const missing = want.filter((k) => !gotSet.has(setKey(k)));
        if (missing.length) return fail(`${got.length ? "Some keys are missing" : "No key given"}: there are ${want.length} candidate keys in total.`);
        return ok(`Correct: ${want.map(fmt).join(", ")}.`);
      }
      case "highest_normal_form": {
        const g = input.toUpperCase().replace(/\s+/g, "");
        const form = NORMAL_FORMS.find((f) => f === g || f === g.replace("NORMALFORM", "NF"));
        if (!form) return fail("Answer with 1NF, 2NF, 3NF or BCNF.");
        if (form === answers.highest_normal_form) return ok(`Correct: ${form}.${answers.normal_form_reason ? ` It is not higher because ${answers.normal_form_reason}` : ""}`);
        const higher = NORMAL_FORMS.indexOf(form) > NORMAL_FORMS.indexOf(answers.highest_normal_form);
        return fail(
          higher
            ? `Not ${form}: ${answers.normal_form_reason ?? ""}`
            : `It is in a higher normal form than ${form}. Check the definition of the next form against every FD.`,
        );
      }
      case "minimal_cover": {
        const got = parseFDs(input, p.attrs).map((f) => u.fd(f));
        if (got.some((f) => f.r & (f.r - 1))) return fail("Split the right sides: a minimal cover has one attribute on each right side.");
        if (!equivalentMask(got, fds)) {
          const lost = fds.find((f) => !impliesMask(got, f));
          const extra = got.find((f) => !impliesMask(fds, f));
          if (extra) return fail(`${formatFD(u.unfd(extra))} does not follow from the original FDs.`);
          return fail(`Your cover does not imply ${formatFD(u.unfd(lost!))}.`);
        }
        for (const f of got) {
          for (let b = f.l; b; b &= b - 1) {
            const smaller = f.l & ~(b & -b);
            if (smaller && isSubset(f.r, closureMask(smaller, fds)))
              return fail(`In ${formatFD(u.unfd(f))}, ${fmt(b & -b)} is extraneous: ${fmt(smaller)} already determines ${fmt(f.r)}.`);
          }
        }
        for (let i = 0; i < got.length; i++) {
          if (impliesMask(got.filter((_, j) => j !== i), got[i])) return fail(`${formatFD(u.unfd(got[i]))} is redundant: the other FDs imply it.`);
        }
        return ok(`Correct: equivalent to the original FDs, and minimal (${got.length} FDs).`);
      }
      case "lossless":
      case "dependency_preserving": {
        const v = parseYesNo(input);
        if (v === null) return fail("Answer yes or no.");
        const want = q === "lossless" ? answers.lossless : answers.dependency_preserving;
        if (v === want) return ok(`Correct: ${want ? "yes" : "no"}.`);
        return fail(
          q === "lossless"
            ? want
              ? "It is lossless: run the chase; one row of the tableau becomes all distinguished."
              : "It is lossy: the chase never produces a row of distinguished symbols, so joining the parts can create spurious tuples."
            : want
              ? "It preserves dependencies: every FD follows from the FDs that hold inside the parts."
              : "Some FD can only be checked by joining parts: it is not implied by the FDs projected onto the parts.",
        );
      }
      case "bcnf_decomposition":
      case "3nf_synthesis": {
        const parts = parseRelations(input, p.attrs).map((r) => u.mask(r));
        const covered = parts.reduce((a, r) => a | r, 0);
        if (covered !== all) return fail(`The relations do not cover ${fmt(all & ~covered)}.`);
        if (!losslessMask(all, parts, fds, p.attrs.length)) return fail("The decomposition is lossy: no relation contains a key of the original schema, or the shared attributes do not determine either side.");
        const target = q === "bcnf_decomposition" ? "BCNF" : "3NF";
        for (const r of parts) {
          const local = projectMask(r, fds);
          const nf = normalFormMask(r, local, u);
          if ((target === "BCNF" && nf.form !== "BCNF") || (target === "3NF" && (nf.form === "1NF" || nf.form === "2NF")))
            return fail(`${fmt(r)} is not in ${target}: ${nf.violation?.reason ?? ""}`);
        }
        if (q === "3nf_synthesis" && !preservesMask(parts, fds)) return fail("Every relation is in 3NF, but some FD is lost: 3NF synthesis must preserve all dependencies.");
        const preserved = preservesMask(parts, fds);
        return ok(
          `Correct: lossless and every relation is in ${target}.${q === "bcnf_decomposition" && !preserved ? " Note that some FD is not preserved, which BCNF sometimes forces." : ""}`,
        );
      }
    }
  } catch (e) {
    return fail((e as Error).message);
  }
}

export function gradeProblem(p: Problem, user: UserAnswers): QuestionResult[] {
  const answers = solve(p);
  return p.ask.map((q) => gradeQuestion(p, q, user[q], answers));
}

/** Formats the model answer of one question for display. */
export function modelAnswer(p: Problem, q: Question, a: Answers = solve(p)): string {
  const single = p.attrs.every((x) => x.length === 1);
  const set = (s: string[]) => (single ? s.join("") : `{${s.join(", ")}}`);
  switch (q) {
    case "closure":
      return set(a.closure);
    case "candidate_keys":
      return a.candidate_keys.map(set).join("; ");
    case "highest_normal_form":
      return a.highest_normal_form;
    case "minimal_cover":
      return a.minimal_cover.map(formatFD).join("; ");
    case "lossless":
      return a.lossless ? "yes" : "no";
    case "dependency_preserving":
      return a.dependency_preserving ? "yes" : "no";
    case "bcnf_decomposition":
      return a.bcnf_decomposition.map(set).join("; ");
    case "3nf_synthesis":
      return a["3nf_synthesis"].map(set).join("; ");
  }
}
