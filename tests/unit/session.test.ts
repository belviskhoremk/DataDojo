import { describe, expect, it } from "vitest";
import { applyStartingPoint } from "../../src/planner/mastery";
import { MIN_SESSION_MINUTES, generateSession, type PlanItem, type SessionInput } from "../../src/planner/session";

const now = Date.parse("2026-03-02T08:00:00Z");
const item = (id: string, over: Partial<PlanItem> = {}): PlanItem => ({
  id,
  type: "write",
  language: "r",
  module: "D3",
  skills: ["transform.filter"],
  tracks: ["A"],
  difficulty: 2,
  estimated_minutes: 4,
  ...over,
});

function input(over: Partial<SessionInput> = {}): SessionInput {
  const items: PlanItem[] = [
    item("w1", { difficulty: 1 }),
    item("w2", { language: "python" }),
    item("w3", { skills: ["transform.mutate"] }),
    item("w4", {
      language: "python",
      skills: ["transform.mutate"],
      difficulty: 3,
    }),
    item("w5", { module: "D4", skills: ["group.summarise"], difficulty: 2 }),
    item("w6", {
      module: "D4",
      language: "python",
      skills: ["group.summarise"],
    }),
    item("t1", { type: "translate", estimated_minutes: 6 }),
    item("s1", { type: "sql", language: "sql", estimated_minutes: 5 }),
    item("c1", { type: "choose", estimated_minutes: 2 }),
    item("b1", { tracks: ["C"] }),
  ];
  return {
    now,
    minutes: 30,
    seed: 7,
    items,
    cards: [{ id: "k1", module: "D3", skills: ["transform.filter"], tracks: ["A"] }],
    skills: [
      { id: "transform.filter", prereqs: [], module: "D3" },
      { id: "transform.mutate", prereqs: [], module: "D3" },
      { id: "group.summarise", prereqs: ["transform.mutate"], module: "D4" },
    ],
    reviews: [{ itemId: "k1", kind: "card", due: now - 1000 }],
    levels: new Map(),
    history: new Map(),
    activeTracks: ["A"],
    trackWeights: { A: 1 },
    weekModules: [],
    focusModules: [],
    languageBalance: 0.5,
    ...over,
  };
}

describe("generateSession", () => {
  it("is deterministic for the same input", () => {
    expect(generateSession(input())).toEqual(generateSession(input()));
  });

  it("starts with due reviews and includes one bilingual and one thinking item", () => {
    const plan = generateSession(input());
    expect(plan.entries[0]).toMatchObject({ ref: "card:k1", kind: "card" });
    expect(plan.entries.filter((e) => e.kind === "translate")).toHaveLength(1);
    expect(plan.entries.filter((e) => e.kind === "thinking")).toHaveLength(1);
  });

  it("counts SQL sandbox items as the SQL slot, but not other database items", () => {
    const items = [
      item("w1", { difficulty: 1 }),
      item("c1", { type: "choose", estimated_minutes: 2 }),
      item("dbsql", {
        type: "db",
        sandbox: "sql",
        language: "sql",
        estimated_minutes: 5,
      }),
      item("dbnorm", {
        type: "db",
        sandbox: "normalization",
        language: "sql",
        estimated_minutes: 5,
      }),
    ];
    const plan = generateSession(input({ items }));
    const slot = plan.entries.filter((e) => e.kind === "translate");
    expect(slot.map((e) => e.ref)).toEqual(["item:dbsql"]);
  });

  it("respects the session length", () => {
    for (const minutes of [10, 20, 30, 45]) {
      const plan = generateSession(input({ minutes }));
      expect(plan.minutes).toBeLessThanOrEqual(minutes + 1);
    }
  });

  it("never repeats an item and skips inactive tracks", () => {
    const plan = generateSession(input({ minutes: 60 }));
    const refs = plan.entries.map((e) => e.ref);
    expect(new Set(refs).size).toBe(refs.length);
    expect(refs).not.toContain("item:b1");
  });

  it("always offers a minimum session of about 10 minutes", () => {
    const plan = generateSession(input({ minutes: 60 }));
    const m = plan.minimum.reduce((a, e) => a + e.minutes, 0);
    expect(plan.minimum.length).toBeGreaterThan(0);
    expect(m).toBeLessThanOrEqual(MIN_SESSION_MINUTES + 0.01);
  });

  it("prefers this week's modules", () => {
    let d4 = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const plan = generateSession(
        input({
          seed,
          weekModules: ["D4"],
          levels: new Map([["transform.mutate", "practiced"]]),
        }),
      );
      d4 += plan.entries.filter((e) => e.ref === "item:w5" || e.ref === "item:w6").length;
    }
    expect(d4).toBeGreaterThan(15);
  });

  it("does not schedule recently solved items again", () => {
    const history = new Map(["w1", "w2", "w3", "w4", "w5", "w6"].map((id) => [id, { lastAttempt: now - 3600_000, lastPassed: true }]));
    const plan = generateSession(input({ history, minutes: 15 }));
    const frontierRefs = plan.entries.filter((e) => e.kind === "frontier").map((e) => e.ref);
    expect(frontierRefs.length).toBeLessThanOrEqual(2);
  });
});

describe("exam weighting", () => {
  const exam = (days: number) => generateSession(input({ examModules: { D4: days } }));
  const d4 = (p: ReturnType<typeof generateSession>) => p.entries.filter((e) => e.ref === "item:w5" || e.ref === "item:w6");

  it("pulls exam modules into the session in the last two weeks, with the countdown as the reason", () => {
    const plan = exam(3);
    expect(d4(plan).length).toBeGreaterThan(0);
    expect(d4(plan).some((e) => e.reason === "Exam in 3 days (D4)")).toBe(true);
  });

  it("ignores exams outside the window and exams that have passed", () => {
    for (const days of [20, -1]) expect(exam(days).entries.some((e) => e.reason.startsWith("Exam"))).toBe(false);
  });

  it("says tomorrow and today", () => {
    expect(exam(1).entries.some((e) => e.reason === "Exam tomorrow (D4)")).toBe(true);
    expect(exam(0).entries.some((e) => e.reason === "Exam today (D4)")).toBe(true);
  });
});

describe("exam share", () => {
  it("reserves a share of practice for exam modules even when they are a small part of the content", () => {
    const many = Array.from({ length: 40 }, (_, k) => item(`d3-${k}`, { estimated_minutes: 3 }));
    const exam = Array.from({ length: 6 }, (_, k) =>
      item(`d4-${k}`, {
        module: "D4",
        skills: ["group.summarise"],
        estimated_minutes: 3,
      }),
    );
    const plan = generateSession(input({ items: [...many, ...exam], examModules: { D4: 7 }, reviews: [] }));
    const frontier = plan.entries.filter((e) => e.kind === "frontier");
    const examMin = frontier.filter((e) => e.ref.startsWith("item:d4-")).reduce((a, e) => a + e.minutes, 0);
    const total = frontier.reduce((a, e) => a + e.minutes, 0);
    expect(examMin / total).toBeGreaterThanOrEqual(0.4); // 0.3 + 0.3 * (1 - 7/14) = 0.45, within one item
    expect(generateSession(input({ items: [...many, ...exam], reviews: [] })).entries.some((e) => e.ref.startsWith("item:d4-"))).toBe(false);
  });
});

describe("memory features", () => {
  const DAY = 86_400_000;
  const passed = (ago: number) => ({ lastAttempt: now - ago * DAY, lastPassed: true });

  it("starts new cards, own cards first, and only on active tracks", () => {
    const cards = [
      { id: "k1", module: "D3", skills: ["transform.filter"], tracks: ["A"] },
      { id: "k2", module: "D3", skills: ["transform.filter"], tracks: ["A"] },
      { id: "kc", module: "D3", skills: ["transform.filter"], tracks: ["C"] },
      { id: "my-1", module: "D3", skills: ["transform.filter"], tracks: ["C"], mine: true },
    ];
    const plan = generateSession(input({ cards, reviews: [], newCardsPerDay: 2 }));
    const fresh = plan.entries.filter((e) => e.kind === "new_card").map((e) => e.ref);
    expect(fresh).toEqual(["card:my-1", "card:k1"]);
    expect(generateSession(input({ cards, reviews: [] })).entries.some((e) => e.kind === "new_card")).toBe(false);
  });

  it("does not start a card that already has a review schedule", () => {
    const plan = generateSession(input({ newCardsPerDay: 5, reviews: [{ itemId: "k1", kind: "card", due: now + DAY }] }));
    expect(plan.entries.some((e) => e.ref === "card:k1")).toBe(false);
  });

  it("reviews a solved exercise with another exercise on the same skill", () => {
    const history = new Map([["w1", passed(10)]]);
    const base = input();
    const items = [...base.items, item("s-sib", { difficulty: 2 })].filter((i) => i.id !== "b1");
    // Only s-sib matches: w2 is Python, w3 and w4 train another skill, t1, s1 and c1 are other kinds of work.
    const plan = generateSession(input({ items: items.filter((i) => !["w5", "w6"].includes(i.id)), reviews: [{ itemId: "w1", kind: "item", due: now - 1000 }], history }));
    const rev = plan.entries.find((e) => e.kind === "review")!;
    expect(rev.reviewOf).toBe("w1");
    expect(rev.ref).not.toBe("item:w1");
    // The only exercise with the same language, kind of work and main skill is "s-sib".
    expect(rev.ref).toBe("item:s-sib");
    expect(plan.entries.some((e) => e.ref === "item:w1")).toBe(false);
  });

  it("redoes the same exercise after a failure, and when no fresh sibling exists", () => {
    const failed = new Map([["w1", { lastAttempt: now - 3 * DAY, lastPassed: false }]]);
    const a = generateSession(input({ reviews: [{ itemId: "w1", kind: "item", due: now - 1000 }], history: failed }));
    expect(a.entries.find((e) => e.kind === "review")).toMatchObject({ ref: "item:w1", reason: "Due for review: last attempt failed" });
    const onlyOne = [item("w1"), item("x", { skills: ["transform.mutate"] })];
    const b = generateSession(input({ items: onlyOne, reviews: [{ itemId: "w1", kind: "item", due: now - 1000 }], history: new Map([["w1", passed(10)]]) }));
    expect(b.entries.find((e) => e.kind === "review")?.ref).toBe("item:w1");
  });

  it("does not use a sibling attempted in the last two weeks", () => {
    const items = [item("w1"), item("w1b")];
    const history = new Map([["w1", passed(10)], ["w1b", passed(3)]]);
    const plan = generateSession(input({ items, reviews: [{ itemId: "w1", kind: "item", due: now - 1000 }], history }));
    expect(plan.entries.find((e) => e.kind === "review")?.ref).toBe("item:w1");
  });

  it("puts carried-over items first after reviews", () => {
    const plan = generateSession(input({ carryOver: ["w5", "missing"] }));
    const i = plan.entries.findIndex((e) => e.kind === "carry");
    expect(plan.entries[i]).toMatchObject({ ref: "item:w5", reason: "Carried over from your last plan" });
    expect(plan.entries.slice(0, i).every((e) => e.kind === "card" || e.kind === "review")).toBe(true);
    expect(plan.entries.filter((e) => e.ref === "item:w5")).toHaveLength(1);
  });

  it("lets a catch-up session spend the whole budget on reviews", () => {
    const reviews = Array.from({ length: 60 }, (_, k) => ({ itemId: `k${k}`, kind: "card" as const, due: now - k * 1000 }));
    const cards = reviews.map((r) => ({ id: r.itemId, module: "D3", skills: ["transform.filter"], tracks: ["A"] }));
    const normal = generateSession(input({ reviews, cards }));
    const catchUp = generateSession(input({ reviews, cards, reviewShare: 1 }));
    const count = (p: typeof normal) => p.entries.filter((e) => e.kind === "card").length;
    expect(count(normal)).toBe(16); // 40% of 30 minutes at 0.75 min a card
    expect(count(catchUp)).toBe(40);
    // Most overdue first.
    expect(catchUp.entries[0].ref).toBe("card:k59");
  });
});

describe("plans that follow the learner's level", () => {
  // D3 skills have no prerequisites; D4 needs transform.mutate; D5 needs group.summarise.
  const skills = [
    { id: "transform.filter", prereqs: [], module: "D3" },
    { id: "transform.mutate", prereqs: [], module: "D3" },
    { id: "group.summarise", prereqs: ["transform.mutate"], module: "D4" },
    { id: "join.keys", prereqs: ["group.summarise"], module: "D5" },
  ];
  const many = (module: string, skill: string, n: number, over: Partial<PlanItem> = {}) =>
    Array.from({ length: n }, (_, k) => item(`${module}-${skill}-${k}`, { module, skills: [skill], difficulty: 1 + (k % 3), ...over }));
  const items = [
    ...many("D3", "transform.filter", 6),
    ...many("D3", "transform.mutate", 6, { language: "python" }),
    ...many("D4", "group.summarise", 6),
    ...many("D5", "join.keys", 6),
    item("d5-choose", { type: "choose", module: "D5", skills: ["join.keys"], estimated_minutes: 2 }),
    item("d3-choose", { type: "choose", module: "D3", skills: ["transform.filter"], estimated_minutes: 2 }),
  ];
  const cards = [
    { id: "k-d3", module: "D3", skills: ["transform.filter"], tracks: ["A"] },
    { id: "k-d5", module: "D5", skills: ["join.keys"], tracks: ["A"] },
  ];
  const base = (over: Partial<SessionInput> = {}) => input({ items, cards, skills, reviews: [], newCardsPerDay: 5, ...over });
  const moduleOf = (ref: string) => items.find((i) => `item:${i.id}` === ref)?.module ?? cards.find((k) => `card:${k.id}` === ref)?.module;

  it("never plans items or cards whose prerequisites are not met", () => {
    for (let d = 0; d < 10; d++) {
      const plan = generateSession(base({ now: now + d * 86_400_000 }));
      expect(plan.entries.length).toBeGreaterThan(0);
      for (const e of plan.entries) expect(["D3"]).toContain(moduleOf(e.ref));
    }
  });

  it("takes new practice from at most two modules and names them", () => {
    const levels = new Map<string, "practiced">([["transform.mutate", "practiced"]]);
    const plan = generateSession(base({ levels }));
    expect(plan.modules.length).toBeGreaterThan(0);
    expect(plan.modules.length).toBeLessThanOrEqual(2);
    const fresh = plan.entries.filter((e) => e.kind === "frontier" && e.reason.startsWith("Today's module"));
    for (const e of fresh) expect(plan.modules).toContain(moduleOf(e.ref));
  });

  it("keeps known modules out of the day's modules and moves on to what follows", () => {
    const levels = applyStartingPoint(new Map(), ["transform.filter", "transform.mutate"]);
    const plan = generateSession(base({ levels }));
    expect(plan.modules).toEqual(["D4"]);
    expect(plan.entries.some((e) => moduleOf(e.ref) === "D4" && e.kind === "frontier")).toBe(true);
    expect(plan.entries.some((e) => moduleOf(e.ref) === "D5")).toBe(false);
  });

  it("consolidates started skills from other modules in a small share", () => {
    const levels = applyStartingPoint(new Map(), ["transform.filter", "transform.mutate"]);
    const plan = generateSession(base({ levels, minutes: 30 }));
    const consolidate = plan.entries.filter((e) => e.reason.startsWith("Consolidate"));
    const practice = plan.entries.filter((e) => e.kind === "frontier");
    expect(consolidate.length).toBeGreaterThan(0);
    for (const e of consolidate) expect(moduleOf(e.ref)).toBe("D3");
    // About a fifth of new-practice minutes; when today's modules run out, the rest is consolidation too.
    expect(consolidate.length / practice.length).toBeLessThanOrEqual(1 / 3);
  });

  it("allows modules beyond reach when the learner chose them (focus or exam)", () => {
    expect(generateSession(base({ focusModules: ["D5"] })).entries.some((e) => moduleOf(e.ref) === "D5")).toBe(true);
    expect(generateSession(base({ examModules: { D5: 3 } })).entries.some((e) => moduleOf(e.ref) === "D5")).toBe(true);
  });
});

describe("starting point", () => {
  it("counts known skills as practiced unless the learner's attempts say otherwise", () => {
    const levels = applyStartingPoint(new Map([["b", "learning"]]), ["a", "b"]);
    expect(levels.get("a")).toBe("practiced");
    expect(levels.get("b")).toBe("learning");
  });
});
