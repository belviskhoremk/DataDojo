import { describe, expect, it } from "vitest";
import { bruteClosure, bruteKeys, bruteNormalForm } from "../../../src/sandboxes/normalization/brute";
import {
  candidateKeys,
  closure,
  decomposeBCNF,
  equivalentMask,
  highestNormalForm,
  losslessMask,
  minimalCover,
  normalFormMask,
  parseFDs,
  preservesMask,
  projectMask,
  synthesize3NF,
  Universe,
} from "../../../src/sandboxes/normalization/fd";
import { generate, PRESETS, solve } from "../../../src/sandboxes/normalization/generator";
import { gradeProblem, gradeQuestion, modelAnswer } from "../../../src/sandboxes/normalization/grade";

const S = (attrs: string, fds: string) => ({ attrs: [...attrs], fds: parseFDs(fds) });

describe("textbook cases", () => {
  it("computes closures", () => {
    const s = S("ABCDE", "A -> B; B -> C; CD -> E");
    expect(closure(s, ["A"])).toEqual(["A", "B", "C"]);
    expect(closure(s, ["A", "D"])).toEqual(["A", "B", "C", "D", "E"]);
  });

  it("finds every candidate key", () => {
    expect(candidateKeys(S("ABCD", "A -> B; B -> C; C -> A"))).toEqual([["A", "D"], ["B", "D"], ["C", "D"]]);
    expect(candidateKeys(S("ABC", "AB -> C; C -> B"))).toEqual([["A", "B"], ["A", "C"]]);
  });

  it("detects normal forms with a reason", () => {
    expect(highestNormalForm(S("ABC", "A -> B; B -> C")).form).toBe("2NF"); // transitive
    expect(highestNormalForm(S("ABCD", "AB -> C; B -> D")).form).toBe("1NF"); // partial
    expect(highestNormalForm(S("ABC", "AB -> C; C -> B")).form).toBe("3NF"); // C -> B, B prime
    const bcnf = highestNormalForm(S("ABC", "A -> B; A -> C"));
    expect(bcnf.form).toBe("BCNF");
    expect(highestNormalForm(S("ABC", "A -> B; B -> C")).reason).toContain("not a superkey");
  });

  it("computes a minimal cover", () => {
    const cover = minimalCover(S("ABC", "A -> BC; B -> C; AB -> C"));
    expect(cover.map((f) => `${f.lhs.join("")}->${f.rhs.join("")}`).sort()).toEqual(["A->B", "B->C"]);
  });

  it("runs the chase", () => {
    const u = new Universe([..."ABC"]);
    const fds = parseFDs("A -> B").map((f) => u.fd(f));
    expect(losslessMask(u.all, [u.mask(["A", "B"]), u.mask(["A", "C"])], fds, 3)).toBe(true);
    expect(losslessMask(u.all, [u.mask(["A", "B"]), u.mask(["B", "C"])], fds, 3)).toBe(false);
  });

  it("checks dependency preservation", () => {
    const u = new Universe([..."ABC"]);
    const fds = parseFDs("AB -> C; C -> B").map((f) => u.fd(f));
    // The classic case: BCNF on C -> B loses AB -> C.
    expect(preservesMask([u.mask(["A", "C"]), u.mask(["B", "C"])], fds)).toBe(false);
  });

  it("synthesises 3NF and decomposes into BCNF", () => {
    const s = S("ABCDE", "A -> B; B -> C; CD -> E");
    const bcnf = decomposeBCNF(s);
    const u = new Universe(s.attrs);
    const fds = s.fds.map((f) => u.fd(f));
    expect(losslessMask(u.all, bcnf.map((p) => u.mask(p)), fds, 5)).toBe(true);
    const nf3 = synthesize3NF(s);
    expect(preservesMask(nf3.map((p) => u.mask(p)), fds)).toBe(true);
    expect(nf3.some((p) => p.includes("A") && p.includes("D"))).toBe(true); // a key relation
  });
});

describe("generator against brute force (1,000 seeds per preset)", () => {
  for (const preset of PRESETS) {
    it(`preset ${preset.id}`, () => {
      for (let seed = 1; seed <= 1000; seed++) {
        const p = generate(preset.spec, seed);
        expect(generate(preset.spec, seed)).toEqual(p); // deterministic
        const u = new Universe(p.attrs);
        const fds = p.fds.map((f) => u.fd(f));
        const all = u.all;
        const a = solve(p);
        expect(u.mask(a.closure)).toBe(bruteClosure(u.mask(p.closureOf), fds));
        expect(a.candidate_keys.map((k) => u.mask(k)).sort((x, y) => x - y)).toEqual(bruteKeys(all, fds));
        expect(a.highest_normal_form).toBe(bruteNormalForm(all, fds));
        const cover = a.minimal_cover.map((f) => u.fd(f));
        expect(equivalentMask(cover, fds)).toBe(true);
        const bcnf = a.bcnf_decomposition.map((d) => u.mask(d));
        expect(bcnf.reduce((x, y) => x | y, 0)).toBe(all);
        expect(losslessMask(all, bcnf, fds, p.attrs.length)).toBe(true);
        for (const r of bcnf) expect(bruteNormalForm(r, projectMask(r, fds))).toBe("BCNF");
        const nf3 = a["3nf_synthesis"].map((d) => u.mask(d));
        expect(nf3.reduce((x, y) => x | y, 0)).toBe(all);
        expect(losslessMask(all, nf3, fds, p.attrs.length)).toBe(true);
        expect(preservesMask(nf3, fds)).toBe(true);
        for (const r of nf3) expect(["3NF", "BCNF"]).toContain(normalFormMask(r, projectMask(r, fds)).form);
        // Model answers grade as correct.
        for (const q of p.ask) expect(gradeQuestion(p, q, modelAnswer(p, q, a), a).passed, `${preset.id} seed ${seed} ${q}`).toBe(true);
      }
    });
  }
});

describe("grading messages", () => {
  const p = { seed: 0, attrs: [..."ABCD"], fds: parseFDs("A -> B; B -> C"), ask: ["closure", "candidate_keys", "highest_normal_form", "minimal_cover", "bcnf_decomposition"] as const, closureOf: ["A"], decomposition: [["A", "B"], ["B", "C", "D"]] };
  const prob = { ...p, ask: [...p.ask] };
  it("explains wrong closures and keys", () => {
    expect(gradeQuestion(prob, "closure", "AB").message).toContain("{C} is also in the closure");
    expect(gradeQuestion(prob, "candidate_keys", "A").message).toContain("not a key");
    expect(gradeQuestion(prob, "candidate_keys", "ABD").message).toContain("not minimal");
    expect(gradeQuestion(prob, "candidate_keys", "AD").passed).toBe(true);
  });
  it("accepts any valid BCNF decomposition", () => {
    expect(gradeQuestion(prob, "bcnf_decomposition", "AB; BC; AD").passed).toBe(true);
    expect(gradeQuestion(prob, "bcnf_decomposition", "R1(A, B)\nR2(B, C)\nR3(A, D)").passed).toBe(true);
    expect(gradeQuestion(prob, "bcnf_decomposition", "ABC; AD").message).toContain("not in BCNF");
    expect(gradeQuestion(prob, "bcnf_decomposition", "AB; BC; CD").message).toContain("lossy");
  });
  it("rejects redundant FDs in a minimal cover", () => {
    expect(gradeQuestion(prob, "minimal_cover", "A -> B; B -> C; A -> C").message).toContain("redundant");
    expect(gradeQuestion(prob, "minimal_cover", "A -> BC").message).toContain("Split");
    expect(gradeProblem(prob, { minimal_cover: "A->B; B->C" }).find((r) => r.question === "minimal_cover")?.passed).toBe(true);
  });
});
