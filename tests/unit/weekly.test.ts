import { describe, expect, it } from "vitest";
import { planWeek, streak, weekStart, type WeeklyInput } from "../../src/planner/weekly";

const base: WeeklyInput = {
  now: Date.parse("2026-03-04T10:00:00"),
  activeTracks: ["B"],
  trackWeights: { B: 1 },
  focusModules: [],
  weekModules: [],
  labs: [
    { id: "lab-a", title: "A", tracks: ["A"], modules: ["D3"], estimated_minutes: 60 },
    { id: "lab-b", title: "B", tracks: ["B"], modules: ["S4"], estimated_minutes: 60 },
    { id: "lab-c", title: "C", tracks: ["B"], modules: ["D3"], estimated_minutes: 60 },
  ],
  labsDone: new Set(),
  projects: [
    { id: "p1", title: "P1", tracks: ["B"], milestones: [{ id: "m1", title: "M1" }, { id: "m2", title: "M2" }], estimated_hours: 10 },
    { id: "p2", title: "P2", tracks: ["A"], milestones: [{ id: "m1", title: "M1" }], estimated_hours: 10 },
  ],
  projectState: new Map(),
  modules: [
    { id: "D3", skills: ["transform.filter"] },
    { id: "S4", skills: ["model.linear"] },
  ],
  levels: new Map(),
  targets: { drill_minutes: 120, labs: 1, project_hours: 3 },
};

describe("planWeek", () => {
  it("proposes labs for active tracks and skips done labs", () => {
    const plan = planWeek(base);
    expect(plan.labs).toHaveLength(1);
    expect(["lab-b", "lab-c"]).toContain(plan.labs[0].id);
    const done = planWeek({ ...base, labsDone: new Set(["lab-b", "lab-c"]) });
    expect(done.labs).toHaveLength(0);
  });

  it("favours labs that match the focus modules", () => {
    expect(planWeek({ ...base, focusModules: ["D3"] }).labs[0].id).toBe("lab-c");
    expect(planWeek({ ...base, focusModules: ["S4"] }).labs[0].id).toBe("lab-b");
  });

  it("continues an open project with its next milestone", () => {
    const projectState = new Map([["p1", { status: "in_progress", milestones: { m1: Date.now() } as Record<string, number | undefined> }]]);
    const plan = planWeek({ ...base, projectState });
    expect(plan.project).toMatchObject({ id: "p1", milestone: { id: "m2" } });
  });

  it("starts the project of the highest-weight track when none is open", () => {
    expect(planWeek(base).project?.id).toBe("p1");
  });
});

describe("calendar helpers", () => {
  it("returns Monday as the week start", () => {
    expect(weekStart(Date.parse("2026-03-04T10:00:00"))).toBe("2026-03-02");
    expect(weekStart(Date.parse("2026-03-08T23:00:00"))).toBe("2026-03-02");
  });
  it("counts the streak ending today or yesterday", () => {
    const now = Date.parse("2026-03-04T10:00:00");
    expect(streak(new Set(["2026-03-02", "2026-03-03", "2026-03-04"]), now)).toBe(3);
    expect(streak(new Set(["2026-03-02", "2026-03-03"]), now)).toBe(2);
    expect(streak(new Set(["2026-03-01"]), now)).toBe(0);
  });
});
