import { describe, expect, it } from "vitest";
import { labCards } from "../../src/lib/lab-cards";
import { masteryAttempts } from "../../src/planner/mastery";
import { exportAll, importAll } from "../../src/store/backup";
import { DojoDB } from "../../src/store/db";

const lab = {
  id: "lab-x",
  title: "A lab",
  modules: ["D4"],
  skills: ["group.summarise"],
  tracks: ["A"],
  model_conclusion: "Model  text.",
  steps: [
    { id: "s1", title: "Code", task: "..." },
    {
      id: "q1",
      type: "interpret",
      question: "What   should we do?",
      choices: [
        { text: "This", correct: true, why: "Because." },
        { text: "That", correct: false, why: "No." },
      ],
    },
  ],
};

describe("lab cards", () => {
  it("makes one card per question and one for the conclusion, with stable ids", () => {
    const cards = labCards(lab, "My finding.", 1);
    expect(cards.map((k) => k.id)).toEqual(["my-lab-lab-x-q1", "my-lab-lab-x-conclusion"]);
    expect(cards[0]).toMatchObject({ front: 'Lab "A lab": What should we do?', back: "This\n\nBecause.", module: "D4", source: { kind: "lab", id: "lab-x" } });
    expect(cards[1].back).toBe("Your conclusion: My finding.\n\nModel conclusion: Model text.");
    expect(labCards(lab, "  ", 1)).toHaveLength(1);
  });
});

describe("mastery attempts", () => {
  it("leaves out lab completions and own cards", () => {
    const a = (itemId: string, kind: string) => ({ itemId, kind, timestamp: 1, skills: ["s"], passed: true, hintsUsed: 0, solutionViewed: false });
    const kept = masteryAttempts([a("r-1", "item"), a("card-1", "card"), a("my-abc", "card"), a("lab-x", "lab")]);
    expect(kept.map((x) => x.itemId)).toEqual(["r-1", "card-1"]);
  });
});

describe("own cards in backups", () => {
  it("exports and imports own cards, and imports version 1 backups with an empty deck", async () => {
    const d = new DojoDB("memory-test");
    await d.delete();
    await d.open();
    await d.myCards.add({ id: "my-1", front: "Q", back: "A", module: "F1", skills: [], tracks: ["A"], createdAt: 1 });
    const b = await exportAll(d);
    expect(b.version).toBe(2);
    expect(b.tables.myCards).toHaveLength(1);
    await d.myCards.clear();
    await importAll(JSON.parse(JSON.stringify(b)), d);
    expect(await d.myCards.count()).toBe(1);
    const v1 = { app: "datadojo", version: 1, exportedAt: "x", tables: { attempts: [] } };
    const { counts } = await importAll(v1, d);
    expect(counts.myCards).toBe(0);
    d.close();
  });
});
