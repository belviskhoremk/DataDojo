import fs from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { parse } from "yaml";

const ROOT = path.resolve(import.meta.dirname, "../..");

export function readItem(rel: string): { id: string; solution: string } {
  return parse(fs.readFileSync(path.join(ROOT, "content/exercises", rel), "utf8"));
}

/** A database item (content/db/<module>/<id>.yaml) with its reference solution, whatever the sandbox. */
export function readDbItem(rel: string): { id: string; solution: string } {
  const item = parse(fs.readFileSync(path.join(ROOT, "content/db", rel), "utf8"));
  return { id: item.id, solution: item.solution_python ?? item.solution_sql ?? item.solution };
}

export function readLab(id: string) {
  return parse(fs.readFileSync(path.join(ROOT, "content/labs", `${id}.yaml`), "utf8"));
}

/** Replaces the content of the n-th code editor on the page. */
export async function setEditor(page: Page, code: string, nth = 0) {
  const editor = page.getByTestId("code-editor").nth(nth).locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(code);
  await expect(editor).toContainText(code.split("\n")[0].trim().slice(0, 20));
}

/** Writes today's plan into IndexedDB so the session is known in advance. */
export async function seedPlan(page: Page, refs: string[]) {
  await page.evaluate(async (refs) => {
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const plan = { date, minutes: 8, entries: refs.map((ref) => ({ ref, kind: "frontier", reason: "e2e" })), completed: [], minimum: refs };
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open("datadojo");
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction("plans", "readwrite");
        tx.objectStore("plans").put(plan);
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, refs);
}

export async function countAttempts(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open("datadojo");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const c = req.result.transaction("attempts").objectStore("attempts").count();
          c.onsuccess = () => {
            req.result.close();
            resolve(c.result);
          };
        };
      }),
  );
}
