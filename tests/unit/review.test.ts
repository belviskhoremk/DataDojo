import { describe, expect, it } from "vitest";
import { MAX_FOCUS, WEIGHT_MAX, plannedWeekStart, suggestReview, type ReviewInput } from "../../src/planner/review";

const now = new Date(2026, 2, 6, 18, 0).getTime(); // Friday 6 March 2026, local time
const DAY = 86_400_000;

function input(over: Partial<ReviewInput> = {}): ReviewInput {
  return {
    now,
    attempts: [],
    drillTarget: 150,
    drillDone: 140,
    activeTracks: ["A", "B"],
    trackWeights: { A: 1, B: 1 },
    defaultWeights: { A: 1, B: 1 },
    plannedWeekModules: [],
    exams: [],
    milestones: [],
    moduleScores: new Map(),
    ...over,
  };
}

const att = (module: string, passed: boolean, daysAgo = 1, hints = 0) => ({
  module,
  passed,
  hintsUsed: hints,
  solutionViewed: false,
  timestamp: now - daysAgo * DAY,
});

describe("suggestReview", () => {
  it("summarises the last seven days only, counting help as not clean", () => {
    const s = suggestReview(
      input({
        attempts: [att("D3", true), att("D3", true, 2, 1), att("D3", false, 10)],
      }),
    );
    expect(s.week.attempts).toBe(2);
    expect(s.week.passRate).toBe(0.5);
  });

  it("focuses weak exam modules first, then the course calendar, then weak spots, at most three", () => {
    const s = suggestReview(
      input({
        exams: [
          {
            title: "Databases exam",
            date: "2026-03-16",
            modules: ["DB3", "DB1", "DB2"],
          },
        ],
        moduleScores: new Map([
          ["DB1", 0.2],
          ["DB2", 0.9],
          ["DB3", 0.5],
        ]),
        plannedWeekModules: ["D5"],
        attempts: [att("V1", false), att("V1", false), att("V1", true)],
      }),
    );
    expect(s.focus.map((f) => f.module)).toEqual(["DB1", "DB3", "D5"]);
    expect(s.focus[0].reason).toBe("Databases exam in 10 days");
    expect(s.focus).toHaveLength(MAX_FOCUS);
  });

  it("names weak spots with their counts and needs at least three attempts", () => {
    const s = suggestReview(
      input({
        attempts: [att("V1", false), att("V1", false), att("V1", true), att("D2", false), att("D2", false)],
      }),
    );
    expect(s.focus).toEqual([
      {
        module: "V1",
        reason: "2 of 3 attempts needed help or failed last week",
      },
    ]);
  });

  it("raises the weight of a track whose milestone is behind schedule, within bounds", () => {
    const s = suggestReview(
      input({
        milestones: [
          {
            trackId: "B",
            title: "Six labs completed",
            target: "2026-03-27",
            progress: 0.2,
          },
        ],
      }),
    );
    const b = s.weights.find((w) => w.track === "B")!;
    expect(b.to).toBeGreaterThan(b.from);
    expect(b.to).toBeLessThanOrEqual(WEIGHT_MAX);
    expect(b.reason).toContain("Six labs completed");
    expect(s.weights.find((w) => w.track === "A")).toBeUndefined();
  });

  it("lets a raised weight drift back to the default when nothing is behind", () => {
    const s = suggestReview(input({ trackWeights: { A: 2, B: 1 } }));
    expect(s.weights).toEqual([
      {
        track: "A",
        from: 2,
        to: 1.7,
        reason: "No milestone is behind schedule: back toward the default 1",
      },
    ]);
  });

  it("flags overdue milestones instead of piling on weight", () => {
    const s = suggestReview(
      input({
        milestones: [
          {
            trackId: "A",
            title: "Course exam ready",
            target: "2026-03-01",
            progress: 0.4,
          },
        ],
      }),
    );
    expect(s.notes.some((n) => n.includes("Course exam ready") && n.includes("40%"))).toBe(true);
    expect(s.weights).toEqual([]);
  });

  it("lowers a missed drill target to one that can be met, and raises an easy one", () => {
    expect(suggestReview(input({ drillDone: 40 })).drillTarget).toMatchObject({
      from: 150,
      to: 60,
    });
    expect(suggestReview(input({ drillDone: 100 })).drillTarget).toBeUndefined();
    expect(suggestReview(input({ drillDone: 0 })).drillTarget).toBeUndefined();
    expect(suggestReview(input({ drillDone: 200 })).drillTarget).toMatchObject({
      from: 150,
      to: 170,
    });
  });

  it("notes an empty week", () => {
    expect(suggestReview(input()).notes.some((n) => n.includes("No practice"))).toBe(true);
  });
});

describe("plannedWeekStart", () => {
  it("plans next week from Friday on, and the current week earlier in the week", () => {
    expect(plannedWeekStart(now)).toBe("2026-03-09");
    expect(plannedWeekStart(new Date(2026, 2, 3, 9).getTime())).toBe("2026-03-02");
    expect(plannedWeekStart(new Date(2026, 2, 8, 21).getTime())).toBe("2026-03-09");
  });
});
