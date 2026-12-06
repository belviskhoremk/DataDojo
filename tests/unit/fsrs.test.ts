import { describe, expect, it } from "vitest";
import { formatInterval, outcomeLabel, outcomeToRating, Rating, schedule } from "../../src/planner/fsrs";

const base = { passed: true, firstTry: true, hintsUsed: 0, solutionViewed: false, gaveUp: false, durationMs: 200_000, estimatedMinutes: 4 };

describe("outcome to rating", () => {
  it("maps a clean first-try solve to Good, or Easy when fast", () => {
    expect(outcomeToRating(base)).toBe(Rating.Good);
    expect(outcomeToRating({ ...base, durationMs: 60_000 })).toBe(Rating.Easy);
  });
  it("maps hints or retries to Hard", () => {
    expect(outcomeToRating({ ...base, hintsUsed: 1 })).toBe(Rating.Hard);
    expect(outcomeToRating({ ...base, firstTry: false })).toBe(Rating.Hard);
  });
  it("maps giving up, viewing the solution or failing to Again", () => {
    expect(outcomeToRating({ ...base, gaveUp: true })).toBe(Rating.Again);
    expect(outcomeToRating({ ...base, solutionViewed: true })).toBe(Rating.Again);
    expect(outcomeToRating({ ...base, passed: false })).toBe(Rating.Again);
  });
  it("uses self ratings directly", () => {
    expect(outcomeToRating({ ...base, selfRating: Rating.Hard })).toBe(Rating.Hard);
    expect(outcomeLabel({ ...base, selfRating: Rating.Hard })).toBe("self_rated");
  });
  it("labels outcomes", () => {
    expect(outcomeLabel(base)).toBe("solved");
    expect(outcomeLabel({ ...base, hintsUsed: 2 })).toBe("solved_with_help");
    expect(outcomeLabel({ ...base, passed: false })).toBe("failed");
    expect(outcomeLabel({ ...base, gaveUp: true })).toBe("gave_up");
  });
});

describe("scheduling", () => {
  const now = new Date("2026-03-01T09:00:00Z");
  it("schedules Again sooner than Good, and Good sooner than Easy", () => {
    const again = schedule(undefined, "i1", "item", Rating.Again, now);
    const good = schedule(undefined, "i1", "item", Rating.Good, now);
    const easy = schedule(undefined, "i1", "item", Rating.Easy, now);
    expect(again.due).toBeLessThan(good.due);
    expect(good.due).toBeLessThan(easy.due);
  });
  it("grows intervals after repeated Good reviews", () => {
    const first = schedule(undefined, "i1", "item", Rating.Good, now);
    const second = schedule(first, "i1", "item", Rating.Good, new Date(first.due));
    expect(second.due - first.due).toBeGreaterThan(first.due - now.getTime());
  });
  it("formats intervals", () => {
    expect(formatInterval(0.01)).toMatch(/min/);
    expect(formatInterval(3)).toMatch(/3/);
  });
});
