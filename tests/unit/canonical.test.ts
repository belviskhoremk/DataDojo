import { describe, expect, it } from "vitest";
import { compareCanonical, type Canonical } from "../../src/grading/canonical";

const df = (cols: Record<string, (number | string | null)[]>, dtypes: Record<string, string> = {}): Canonical => {
  const names = Object.keys(cols);
  return {
    type: "dataframe",
    nrow: cols[names[0]].length,
    columns: names.map((n) => ({
      name: n,
      dtype: (dtypes[n] ?? (typeof cols[n].find((v) => v !== null) === "string" ? "str" : "float")) as never,
      values: cols[n],
    })),
  };
};

describe("compareCanonical: data frames", () => {
  it("accepts identical frames", () => {
    const a = df({ x: [1, 2, 3], g: ["a", "b", "c"] });
    expect(compareCanonical(a, a, "result").equal).toBe(true);
  });

  it("reports a specific row count difference", () => {
    const r = compareCanonical(df({ x: [1, 2, 3, 4] }), df({ x: [1, 2, 3] }), "result");
    expect(r.equal).toBe(false);
    expect(r.message).toContain("has 4 rows, expected 3");
    expect(r.message).toContain("should have been removed");
  });

  it("names missing and extra columns", () => {
    const r = compareCanonical(df({ x: [1], y: [2] }), df({ x: [1], z: [2] }), "result");
    expect(r.equal).toBe(false);
    expect(r.message).toMatch(/`z`/);
  });

  it("ignores row order only when asked", () => {
    const u = df({ x: [2, 1], g: ["b", "a"] });
    const s = df({ x: [1, 2], g: ["a", "b"] });
    expect(compareCanonical(u, s, "result").equal).toBe(false);
    expect(compareCanonical(u, s, "result").message).toContain("different order");
    expect(compareCanonical(u, s, "result", { ignore_row_order: true }).equal).toBe(true);
  });

  it("ignores column order only when asked", () => {
    const u = df({ g: ["a"], x: [1] });
    const s = df({ x: [1], g: ["a"] });
    expect(compareCanonical(u, s, "result").equal).toBe(false);
    expect(compareCanonical(u, s, "result", { ignore_col_order: true }).equal).toBe(true);
  });

  it("uses the tolerance for floats", () => {
    const u = df({ x: [1.0000001] });
    const s = df({ x: [1] });
    expect(compareCanonical(u, s, "result", { tolerance: 1e-3 }).equal).toBe(true);
    expect(compareCanonical(df({ x: [1.1] }), s, "result", { tolerance: 1e-3 }).equal).toBe(false);
  });

  it("treats NA as equal to NA and different from a value", () => {
    expect(compareCanonical(df({ x: [null, 1] }), df({ x: [null, 1] }), "r").equal).toBe(true);
    const r = compareCanonical(df({ x: [0, 1] }), df({ x: [null, 1] }), "r");
    expect(r.equal).toBe(false);
    expect(r.message).toContain("row 1");
  });

  it("checks types only when asked", () => {
    const u = df({ code: [7] }, { code: "int" });
    const s = df({ code: ["007"] }, { code: "str" });
    expect(compareCanonical(u, s, "stations", { check_types: true }).equal).toBe(false);
  });
});

describe("compareCanonical: scalars, vectors, cross-language", () => {
  it("compares an int scalar with a float scalar by value", () => {
    const u: Canonical = { type: "scalar", dtype: "int", value: 3 };
    const s: Canonical = { type: "scalar", dtype: "float", value: 3 };
    expect(compareCanonical(u, s, "n").equal).toBe(true);
  });

  it("detects a wrong scalar", () => {
    const r = compareCanonical({ type: "scalar", dtype: "float", value: 0.5 }, { type: "scalar", dtype: "float", value: 0.4 }, "share");
    expect(r.equal).toBe(false);
  });

  it("reports a missing object", () => {
    const r = compareCanonical({ type: "missing" }, { type: "scalar", dtype: "int", value: 1 }, "n_rows");
    expect(r.equal).toBe(false);
    expect(r.message).toContain("n_rows");
  });

  it("matches a Python dict with an R named vector", () => {
    const py: Canonical = { type: "list", names: ["a", "b"], items: [{ type: "scalar", dtype: "int", value: 1 }, { type: "scalar", dtype: "int", value: 2 }] };
    const r: Canonical = { type: "vector", dtype: "float", values: [1, 2], names: ["a", "b"] };
    expect(compareCanonical(py, r, "x").equal).toBe(true);
    expect(compareCanonical(r, py, "x").equal).toBe(true);
  });

  it("never accepts objects that could not be serialized", () => {
    const o: Canonical = { type: "other", repr: "could not serialize: boom" };
    expect(compareCanonical(o, o, "x").equal).toBe(false);
  });
});
