import { describe, expect, it } from "vitest";
import { exportAll, importAll } from "../../src/store/backup";
import { DojoDB } from "../../src/store/db";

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
});
