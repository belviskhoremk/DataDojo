import { z } from "zod";
import { db, getSettings, type DojoDB } from "./db";

/** Version 2 added `myCards`; version 1 backups import with an empty deck of own cards. */
export const BACKUP_VERSION = 2;
const TABLES = ["attempts", "reviews", "labs", "projects", "weeklyReviews", "settings", "goals", "drafts", "plans", "myCards"] as const;

const Backup = z.object({
  app: z.literal("datadojo"),
  version: z.number().int(),
  exportedAt: z.string(),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});
export type Backup = z.infer<typeof Backup>;

/** Every table as plain JSON. */
export async function exportAll(d: DojoDB = db): Promise<Backup> {
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const t of TABLES) tables[t] = (await d.table(t).toArray()) as Record<string, unknown>[];
  return { app: "datadojo", version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tables };
}

/** Replaces all progress with the backup's content, after validating its shape. */
export async function importAll(json: unknown, d: DojoDB = db): Promise<{ counts: Record<string, number> }> {
  const parsed = Backup.safeParse(json);
  if (!parsed.success) throw new Error("This file is not a DataDojo backup.");
  if (parsed.data.version > BACKUP_VERSION) throw new Error("This backup comes from a newer version of DataDojo.");
  const counts: Record<string, number> = {};
  await d.transaction("rw", TABLES.map((t) => d.table(t)), async () => {
    for (const t of TABLES) {
      const rows = parsed.data.tables[t] ?? [];
      await d.table(t).clear();
      if (rows.length) await d.table(t).bulkPut(rows);
      counts[t] = rows.length;
    }
  });
  return { counts };
}

/**
 * Starts over: deletes every attempt, review schedule, plan, lab, project, goal edit, draft and own card.
 * Preferences (session length, language balance, tracks, theme, AI tutor) are kept; the starting point is
 * cleared so the first-launch question comes back.
 */
export async function resetProgress(d: DojoDB = db): Promise<void> {
  const keep = await getSettings(d);
  await d.transaction("rw", TABLES.map((t) => d.table(t)), async () => {
    for (const t of TABLES) await d.table(t).clear();
    await d.settings.put({ ...keep, id: "settings", knownModules: [], startingPointSet: false });
  });
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
