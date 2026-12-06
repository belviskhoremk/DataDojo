import { describe, expect, it } from "vitest";
import { isWebUrl, logTime, portfolioMarkdown, projectHoursSince, unlogTime } from "../../src/lib/projects";
import type { ProjectProgress } from "../../src/store/db";

const base = (over: Partial<ProjectProgress> = {}): ProjectProgress => ({
  projectId: "p1",
  status: "in_progress",
  milestones: {},
  links: {},
  rubric: {},
  notes: "",
  hours: 0,
  ...over,
});

describe("time log", () => {
  it("appends sessions in date order and keeps the total in step", () => {
    let p = base({ hours: 2 }); // 2 h entered before the log existed
    p = { ...p, ...logTime(p, { date: "2026-12-03", hours: 1.5, note: " cleaning " }) };
    p = { ...p, ...logTime(p, { date: "2026-12-01", hours: 2, note: "" }) };
    expect(p.hours).toBe(5.5);
    expect(p.log!.map((e) => e.date)).toEqual(["2026-12-01", "2026-12-03"]);
    expect(p.log![1].note).toBe("cleaning");
    p = { ...p, ...unlogTime(p, 0) };
    expect(p.hours).toBe(3.5);
    expect(p.log).toHaveLength(1);
  });

  it("rejects zero, negative and implausible hours", () => {
    for (const hours of [0, -1, 25, Number.NaN]) expect(() => logTime(base(), { date: "2026-12-01", hours, note: "" })).toThrow();
  });

  it("counts hours from the local date of `since`, across projects", () => {
    const a = base({ log: [{ date: "2026-11-30", hours: 1, note: "" }, { date: "2026-12-02", hours: 2, note: "" }] });
    const b = base({ projectId: "p2", log: [{ date: "2026-12-04", hours: 0.5, note: "" }] });
    const monday = new Date(2026, 11, 1, 0, 0).getTime();
    expect(projectHoursSince([a, b, base()], monday)).toBe(2.5);
  });
});

describe("isWebUrl", () => {
  it("accepts only absolute http(s) addresses", () => {
    expect(isWebUrl("https://github.com/me/repo")).toBe(true);
    expect(isWebUrl("http://example.org")).toBe(true);
    for (const bad of ["github.com/me/repo", "javascript:alert(1)", "ftp://x.org/f", "", "file:///home/me"]) expect(isWebUrl(bad)).toBe(false);
  });
});

describe("portfolioMarkdown", () => {
  it("writes a section per project with links, metadata and skills", () => {
    const md = portfolioMarkdown(
      [
        {
          project: { title: "Bike demand", summary: "Forecast hourly rentals.\n\nSecond paragraph is dropped.", language: "python", tracks: ["B", "D"] },
          state: { links: { repo: "https://github.com/me/bikes", report: "not a url", writeup: " https://me.dev/bikes " }, hours: 12, completedAt: Date.UTC(2026, 10, 20) },
          skills: ["Time series features", "Cross-validation"],
        },
      ],
      { B: "Internship ready", D: "Builder and founder" },
    );
    expect(md).toContain("## Bike demand");
    expect(md).toContain("Forecast hourly rentals.");
    expect(md).not.toContain("Second paragraph");
    expect(md).toContain("[Repository](https://github.com/me/bikes) | [Write-up](https://me.dev/bikes)");
    expect(md).toContain("*Python. 12 hours. 2026-11. Internship ready, Builder and founder.*");
    expect(md).toContain("Skills: Time series features, Cross-validation.");
    expect(md).not.toMatch(/[–—]/);
  });
});
