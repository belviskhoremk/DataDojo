import { describe, expect, it } from "vitest";
import { computeMastery, frontier, overallLevels } from "../../src/planner/mastery";

const DAY = 86_400_000;
const now = Date.parse("2026-03-20T12:00:00Z");
const att = (itemId: string, daysAgo: number, passed = true, hints = 0, solutionViewed = false) => ({
  itemId,
  timestamp: now - daysAgo * DAY,
  skills: ["s.a"],
  language: "r",
  passed,
  hintsUsed: hints,
  solutionViewed,
});

describe("mastery", () => {
  it("is Learning after one failed attempt", () => {
    expect(computeMastery([att("i1", 1, false)], now).get("s.a|r")?.level).toBe("learning");
  });
  it("is Practiced after one clean solve", () => {
    expect(computeMastery([att("i1", 1)], now).get("s.a|r")?.level).toBe("practiced");
  });
  it("needs 3 distinct clean items over 2 days for Mastered", () => {
    const sameDay = [att("i1", 10), att("i2", 10), att("i3", 10)];
    expect(computeMastery(sameDay, now).get("s.a|r")?.level).toBe("practiced");
    const twoDays = [att("i1", 10), att("i2", 10), att("i3", 9)];
    expect(computeMastery(twoDays, now).get("s.a|r")?.level).toBe("mastered");
  });
  it("does not count the same item three times", () => {
    expect(computeMastery([att("i1", 10), att("i1", 9), att("i1", 8)], now).get("s.a|r")?.level).toBe("practiced");
  });
  it("blocks Mastered after a recent failure", () => {
    const list = [att("i1", 10), att("i2", 9), att("i3", 8), att("i4", 2, false)];
    expect(computeMastery(list, now).get("s.a|r")?.level).toBe("practiced");
  });
  it("does not count solves with hints as clean", () => {
    const list = [att("i1", 10, true, 1), att("i2", 9, true, 1), att("i3", 8, true, 1)];
    expect(computeMastery(list, now).get("s.a|r")?.cleanItems).toBe(0);
  });
  it("tracks languages separately and takes the best for the overall level", () => {
    const m = computeMastery([att("i1", 1), { ...att("i2", 1, false), language: "python" }], now);
    expect(m.get("s.a|python")?.level).toBe("learning");
    expect(overallLevels(m).get("s.a")).toBe("practiced");
  });
  it("puts skills on the frontier once prerequisites are practiced", () => {
    const skills = [
      { id: "a", prereqs: [] },
      { id: "b", prereqs: ["a"] },
      { id: "c", prereqs: ["b"] },
    ];
    const f1 = frontier(skills, new Map());
    expect(f1.has("a")).toBe(true);
    expect(f1.has("b")).toBe(false);
    const f2 = frontier(skills, new Map([["a", "practiced"]]));
    expect(f2.has("b")).toBe(true);
    expect(f2.has("c")).toBe(false);
    const f3 = frontier(skills, new Map([["a", "mastered"], ["b", "practiced"]]));
    expect(f3.has("a")).toBe(false);
  });
});
