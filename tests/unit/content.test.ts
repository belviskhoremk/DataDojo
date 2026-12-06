import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readRawContent } from "../../scripts/lib/content-files";
import { parseContent } from "../../src/content/parse";
import { ManifestEntry } from "../../src/content/schemas";

const root = path.resolve(__dirname, "../..");
const { content: raw } = readRawContent(path.join(root, "content"));
const { content, errors } = parseContent(raw);

describe("content loader", () => {
  it("parses every content file without errors", () => {
    expect(errors).toEqual([]);
  });

  it("loads every kind of content", () => {
    expect(content.items.length).toBeGreaterThan(100);
    expect(content.cards.length).toBeGreaterThan(100);
    expect(content.labs.length).toBeGreaterThanOrEqual(6);
    expect(content.projects.length).toBeGreaterThanOrEqual(6);
    expect(content.gallery.length).toBeGreaterThanOrEqual(30);
    expect(content.rosetta.length).toBeGreaterThanOrEqual(100);
    expect(content.ecosystem.length).toBeGreaterThanOrEqual(20);
  });

  it("normalises labs into per-language variants", () => {
    const both = content.labs.filter((l) => l.languages.length === 2);
    expect(both.length).toBeGreaterThanOrEqual(3);
    for (const lab of both) {
      for (const step of lab.steps) if (step.type === "code") expect(Object.keys(step.variants).sort()).toEqual(["python", "r"]);
    }
  });

  it("has unique ids across items and cards", () => {
    const ids = [...content.items.map((i) => i.id), ...content.cards.map((c) => c.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every module and skill a known id", () => {
    const skills = new Set(content.curriculum.modules.flatMap((m) => m.skills.map((s) => s.id)));
    for (const it of content.items) for (const s of it.skills) expect(skills.has(s), `${it.id}: ${s}`).toBe(true);
  });
});

describe("data manifest", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "public/data/manifest.json"), "utf8"));

  it("matches the schema and lists a license for every dataset", () => {
    for (const d of manifest.datasets) {
      const r = ManifestEntry.safeParse(d);
      expect(r.success, `${d.name}: ${r.success ? "" : r.error.message}`).toBe(true);
      expect(d.license.length).toBeGreaterThan(2);
    }
  });

  it("lists files that exist and respects size limits", () => {
    for (const d of manifest.datasets) {
      let total = 0;
      for (const f of d.files) {
        const p = path.join(root, "public/data", d.name, f.path);
        expect(fs.existsSync(p), p).toBe(true);
        const size = fs.statSync(p).size;
        expect(size).toBeLessThan(5 * 1024 * 1024);
        total += size;
      }
      expect(total).toBeLessThan(20 * 1024 * 1024);
    }
  });

  it("covers every dataset that content uses", () => {
    const names = new Set(manifest.datasets.map((d: { name: string }) => d.name));
    for (const it of content.items) for (const ds of it.datasets) expect(names.has(ds), `${it.id}: ${ds}`).toBe(true);
    for (const l of content.labs) for (const ds of l.datasets) expect(names.has(ds), `${l.id}: ${ds}`).toBe(true);
  });
});
