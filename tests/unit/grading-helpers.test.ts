import { describe, expect, it } from "vitest";
import { gradeChoices, gradeParsonsOrder, gradePredictAnswer, namesNeeded, normalizeAnswer, sqlTables, stripComments } from "../../src/grading/grade";

describe("predict answers", () => {
  it("normalises R print prefixes, quotes, case and spaces", () => {
    expect(normalizeAnswer('[1] "Hello  World"')).toBe("hello world");
    expect(gradePredictAnswer(" 2 ", "2")).toBe(true);
    expect(gradePredictAnswer("(2, 2) [2020, 2021]", "(2, 2) [2020, 2021]")).toBe(true);
    expect(gradePredictAnswer("3", "2")).toBe(false);
    expect(gradePredictAnswer("two", "2", ["two"])).toBe(true);
  });
});

describe("choices and parsons", () => {
  it("requires exactly the correct choices", () => {
    const ch = [{ correct: true }, { correct: false }, { correct: true }];
    expect(gradeChoices([0, 2], ch)).toBe(true);
    expect(gradeChoices([0], ch)).toBe(false);
    expect(gradeChoices([0, 1, 2], ch)).toBe(false);
  });

  it("explains parsons mistakes", () => {
    const lines = ["a <- 1", "b <- a + 1"];
    expect(gradeParsonsOrder(lines, lines).passed).toBe(true);
    expect(gradeParsonsOrder(["b <- a + 1", "a <- 1"], lines).message).toContain("Line 1");
    expect(gradeParsonsOrder(["a <- 1"], lines).message).toContain("Use 2 lines");
  });
});

describe("static helpers", () => {
  it("strips comments but keeps # inside strings", () => {
    expect(stripComments('x <- "#tag" # comment')).toBe('x <- "#tag" ');
  });

  it("collects object names needed by checks", () => {
    const names = namesNeeded([
      { kind: "compare_object", name: "result" },
      { kind: "columns", name: "df", columns: ["a"], mode: "exact" },
      { kind: "code_uses", pattern: "x", message: "m" },
    ]);
    expect(names).toEqual(expect.arrayContaining(["result", "df"]));
  });

  it("maps CSV files to SQL view names", () => {
    const manifest = { datasets: [{ name: "flights-sample", files: [{ path: "flights.csv" }, { path: "airlines.csv" }, { path: "notes.txt" }] }] };
    expect(sqlTables(manifest, ["flights-sample"])).toEqual({
      flights: "/data/flights-sample/flights.csv",
      airlines: "/data/flights-sample/airlines.csv",
    });
  });
});
