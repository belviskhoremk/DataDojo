import { describe, expect, it } from "vitest";
import { compareRelations, evaluate, type Fixture } from "../../../src/sandboxes/relalg/eval";
import { parse } from "../../../src/sandboxes/relalg/parse";

const fx: Fixture = {
  relations: {
    Student: { columns: ["sid", "name", "major"], rows: [[1, "Ama", "CS"], [2, "Kofi", "Math"], [3, "Lena", "CS"], [4, "Marc", null]] },
    Course: { columns: ["cid", "title"], rows: [["db", "Databases"], ["ml", "Machine learning"]] },
    Enrolled: { columns: ["sid", "cid", "grade"], rows: [[1, "db", 17], [1, "ml", 15], [2, "db", 12], [3, "db", 9]] },
  },
};
const rows = (src: string) => evaluate(fx, src).result.rows;
const names = (src: string) => evaluate(fx, src).result.attrs.map((a) => a.name);

describe("parser", () => {
  it("accepts Unicode and ASCII forms of the same query", () => {
    const a = rows("π[name](σ[major = 'CS'](Student))");
    expect(a).toEqual([["Ama"], ["Lena"]]);
    expect(rows("project[name](select[major = 'CS'](Student))")).toEqual(a);
    expect(rows("π_{name}(σ_{major = 'CS'}(Student))")).toEqual(a);
  });
  it("reports helpful syntax errors", () => {
    expect(() => parse("π[name](Student")).toThrow(/Expected \)/);
    expect(() => evaluate(fx, "Studnt")).toThrow(/Unknown relation Studnt/);
    expect(() => evaluate(fx, "π[nme](Student)")).toThrow(/Unknown attribute nme/);
  });
});

describe("operators", () => {
  it("uses set semantics for projection", () => {
    expect(rows("π[major](Student)")).toEqual([["CS"], ["Math"], [null]]);
  });
  it("treats comparisons with null as unknown", () => {
    expect(rows("π[sid](σ[major <> 'CS'](Student))")).toEqual([[2]]);
    expect(rows("π[sid](σ[not (major = 'CS')](Student))")).toEqual([[2]]);
  });
  it("combines conditions and arithmetic", () => {
    expect(rows("π[sid](σ[grade + 3 >= 18 or cid = 'ml'](Enrolled))")).toEqual([[1]]);
    expect(rows("π[sid](σ[cid = 'db' ∧ grade > 10](Enrolled))")).toEqual([[1], [2]]);
  });
  it("does natural and theta joins", () => {
    expect(names("Student ⋈ Enrolled")).toEqual(["sid", "name", "major", "cid", "grade"]);
    expect(rows("π[name](Student ⋈ σ[cid = 'ml'](Enrolled))")).toEqual([["Ama"]]);
    expect(rows("π[name](Student join[Student.sid = Enrolled.sid and grade < 10] Enrolled)")).toEqual([["Lena"]]);
  });
  it("requires renaming for self products", () => {
    expect(() => evaluate(fx, "Student × Student")).toThrow(/rename one side/);
    // Pairs of students with the same major.
    expect(rows("π[S1.name, S2.name](σ[S1.major = S2.major ∧ S1.sid < S2.sid](ρ[S1](Student) × ρ[S2](Student)))")).toEqual([["Ama", "Lena"]]);
  });
  it("does set operations with compatibility checks", () => {
    expect(rows("π[sid](Student) − π[sid](Enrolled)")).toEqual([[4]]);
    expect(rows("π[sid](Student) minus π[sid](Enrolled)")).toEqual([[4]]);
    expect(rows("π[sid](σ[cid = 'db'](Enrolled)) ∩ π[sid](σ[cid = 'ml'](Enrolled))")).toEqual([[1]]);
    expect(() => evaluate(fx, "π[sid](Student) ∪ π[cid](Enrolled)")).toThrow(/same attribute names/);
    expect(rows("π[sid](Student) ∪ ρ[cid -> sid](π[cid](Course))").length).toBe(6);
  });
  it("divides", () => {
    // Students enrolled in every course.
    expect(rows("π[sid, cid](Enrolled) ÷ ρ[c(cid)](π[cid](Course))")).toEqual([[1]]);
    expect(rows("π[sid, cid](Enrolled) div π[cid](Course)")).toEqual([[1]]);
  });
  it("does outer joins with nulls", () => {
    const r = evaluate(fx, "π[sid, cid](Student ⟕ Enrolled)").result.rows;
    expect(r).toContainEqual([4, null]);
    expect(rows("π[cid, sid](Course ⟗ σ[cid = 'db'](Enrolled))")).toContainEqual(["ml", null]);
  });
  it("supports assignments and returns a query tree", () => {
    const out = evaluate(fx, "CS := σ[major = 'CS'](Student); π[name](CS ⋈ Enrolled)");
    expect(out.steps[0].name).toBe("CS");
    expect(out.result.rows).toEqual([["Ama"], ["Lena"]]);
    expect(out.tree.op).toBe("π");
    expect(out.tree.children[0].op).toBe("⋈");
  });
});

describe("compareRelations", () => {
  it("ignores attribute order and explains differences", () => {
    const exp = evaluate(fx, "π[sid, name](Student)").result;
    expect(compareRelations(evaluate(fx, "π[name, sid](Student)").result, exp).equal).toBe(true);
    const r = compareRelations(evaluate(fx, "π[sid, name](σ[major = 'CS'](Student))").result, exp);
    expect(r.message).toContain("2 tuples, expected 4");
    expect(compareRelations(evaluate(fx, "π[sid](Student)").result, exp).message).toContain("lacks attribute name");
  });
});
