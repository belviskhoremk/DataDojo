import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";

export interface RawFile<T = unknown> {
  file: string;
  data: T;
}

export interface RawContent {
  curriculum: unknown;
  goals: unknown;
  rosetta: unknown;
  items: RawFile[];
  cards: RawFile[];
  labs: RawFile[];
  projects: RawFile[];
  usecases: RawFile[];
  gallery: RawFile[];
  ecosystem: RawFile[];
  fixtures: Record<string, string>;
}

function walk(dir: string, ext: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p, ext));
    else if (ext.some((e) => entry.name.endsWith(e))) out.push(p);
  }
  return out.sort();
}

function readYaml(file: string): unknown {
  return parseYaml(fs.readFileSync(file, "utf8"), { prettyErrors: true });
}

/** Splits a Markdown file with YAML front matter into an object with a `body` field. */
export function parseFrontMatter(text: string): Record<string, unknown> {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) return { body: text };
  const meta = (parseYaml(m[1]) ?? {}) as Record<string, unknown>;
  return { ...meta, body: m[2].trim() };
}

/** Reads every content file from disk without validating it. */
export function readRawContent(root: string): { content: RawContent; files: string[] } {
  const files: string[] = [];
  const many = (sub: string, ext = [".yaml", ".yml"], skip: string[] = []) =>
    walk(path.join(root, sub), ext)
      .filter((file) => !skip.some((d) => file.startsWith(path.join(root, d) + path.sep)))
      .map((file) => {
      files.push(file);
      const rel = path.relative(root, file);
      const data = ext.includes(".md") ? parseFrontMatter(fs.readFileSync(file, "utf8")) : readYaml(file);
      return { file: rel, data };
    });
  const one = (name: string) => {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) return null;
    files.push(file);
    return readYaml(file);
  };
  const content: RawContent = {
    curriculum: one("curriculum.yaml"),
    goals: one("goals.yaml"),
    rosetta: one("rosetta.yaml"),
    items: [...many("exercises"), ...many("db", [".yaml", ".yml"], ["db/cards", "db/fixtures"])],
    cards: [...many("cards"), ...many("db/cards")],
    labs: many("labs"),
    projects: many("projects"),
    usecases: many("usecases"),
    gallery: many("viz/gallery"),
    ecosystem: many("ecosystem", [".md"]),
    fixtures: Object.fromEntries(
      walk(path.join(root, "db/fixtures"), [".sql", ".json", ".redis"]).map((file) => {
        files.push(file);
        return [path.relative(path.join(root, "db/fixtures"), file).split(path.sep).join("/"), fs.readFileSync(file, "utf8")];
      }),
    ),
  };
  return { content, files };
}
