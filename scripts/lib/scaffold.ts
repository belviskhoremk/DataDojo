import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../..");

/** Parses `--key value` and `--flag` arguments. */
export function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[a.slice(2)] = next;
      i++;
    } else out[a.slice(2)] = "true";
  }
  return out;
}

export function need(args: Record<string, string>, key: string, usage: string): string {
  const v = args[key];
  if (!v) {
    console.error(`Missing --${key}.\n${usage}`);
    process.exit(1);
  }
  return v;
}

/** Writes a file, refusing to overwrite an existing one. */
export function writeNew(file: string, text: string) {
  if (fs.existsSync(file)) {
    console.error(`${path.relative(ROOT, file)} already exists; not overwriting.`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  console.log(`created ${path.relative(ROOT, file)}`);
}
