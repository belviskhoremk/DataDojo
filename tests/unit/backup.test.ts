import { describe, expect, it } from "vitest";
import { exportAll, importAll, resetProgress } from "../../src/store/backup";
import { DojoDB, getSettings, saveSettings } from "../../src/store/db";

describe("backup", () => {
  it("round-trips progress through JSON", async () => {
    const a = new DojoDB();
    await a.delete();
    await a.open();
    await a.table("attempts").add({ itemId: "r-x-001", kind: "item", timestamp: 1, passed: true, hintsUsed: 0 } as never);
    await a.table("reviews").put({ itemId: "r-x-001", kind: "item", due: 5 } as never);
    const backup = await exportAll(a);
    expect(backup.app).toBe("datadojo");
    expect(backup.tables.attempts).toHaveLength(1);

    const json = JSON.parse(JSON.stringify(backup));
    await a.table("attempts").clear();
    await a.table("attempts").add({ itemId: "other", kind: "item", timestamp: 2, passed: false, hintsUsed: 0 } as never);
    const { counts } = await importAll(json, a);
    expect(counts.attempts).toBe(1);
    const rows = await a.table("attempts").toArray();
    expect(rows.map((r) => (r as { itemId: string }).itemId)).toEqual(["r-x-001"]);
    a.close();
  });

  it("rejects files that are not backups", async () => {
    const d = new DojoDB();
    await expect(importAll({ hello: "world" }, d)).rejects.toThrow(/not a DataDojo backup/);
    await expect(importAll({ app: "datadojo", version: 99, exportedAt: "x", tables: {} }, d)).rejects.toThrow(/newer version/);
    d.close();
  });

  it("starts over: deletes progress, keeps preferences, asks for the starting point again", async () => {
    const d = new DojoDB();
    await d.delete();
    await d.open();
    await d.table("attempts").add({ itemId: "r-x-001", kind: "item", timestamp: 1, passed: true, hintsUsed: 0 } as never);
    await d.table("reviews").put({ itemId: "r-x-001", kind: "item", due: 5 } as never);
    await d.table("plans").put({ date: "2026-12-08", entries: [] } as never);
    await d.table("myCards").put({ id: "my-1", front: "f", back: "b", createdAt: 1 } as never);
    await saveSettings({ sessionMinutes: 45, theme: "dark", knownModules: ["F1"], startingPointSet: true }, d);

    await resetProgress(d);

    for (const t of ["attempts", "reviews", "plans", "myCards"]) expect(await d.table(t).count()).toBe(0);
    const s = await getSettings(d);
    expect(s.sessionMinutes).toBe(45);
    expect(s.theme).toBe("dark");
    expect(s.knownModules).toEqual([]);
    expect(s.startingPointSet).toBe(false);
    d.close();
  });
});
