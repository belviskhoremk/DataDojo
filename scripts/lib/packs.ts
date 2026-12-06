import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";

const ROOT = path.resolve(import.meta.dirname, "../..");
export const TEMPLATES = path.join(ROOT, "templates/projects");
export const PACKS_OUT = path.join(ROOT, "public/packs");

/** Files and folders that never go into a pack. */
const EXCLUDE = new Set([".solution", "__pycache__", ".pytest_cache", ".venv", "renv/library", ".Rproj.user", ".quarto"]);

function walk(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    const rel = path.relative(base, full);
    if (EXCLUDE.has(e.name) || EXCLUDE.has(rel)) continue;
    if (e.isDirectory()) out.push(...walk(full, base));
    else out.push(rel);
  }
  return out.sort();
}

export function packFiles(id: string): string[] {
  return walk(path.join(TEMPLATES, id));
}

/** Builds public/packs/<id>.zip with a top-level <id>/ folder. Deterministic file order and dates. */
export async function buildPack(id: string): Promise<{ path: string; bytes: number; files: number }> {
  const dir = path.join(TEMPLATES, id);
  const zip = new JSZip();
  const files = packFiles(id);
  const date = new Date("2026-01-01T00:00:00Z");
  for (const f of files) zip.file(`${id}/${f.split(path.sep).join("/")}`, fs.readFileSync(path.join(dir, f)), { date });
  const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
  fs.mkdirSync(PACKS_OUT, { recursive: true });
  const out = path.join(PACKS_OUT, `${id}.zip`);
  fs.writeFileSync(out, buf);
  return { path: out, bytes: buf.length, files: files.length };
}

const REQUIRED_COMMON = ["README.md", "report.qmd", ".gitignore"];

function run(cmd: string, args: string[], cwd: string, env: Record<string, string> = {}): { ok: boolean; out: string } {
  try {
    const out = execFileSync(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"], timeout: 600_000, env: { ...process.env, NO_COLOR: "1", ...env } });
    return { ok: true, out: out.toString() };
  } catch (e) {
    const x = e as { stdout?: Buffer; stderr?: Buffer; message: string };
    return { ok: false, out: `${x.stdout?.toString() ?? ""}${x.stderr?.toString() ?? ""}${x.message}`.slice(-1500) };
  }
}

/**
 * Checks each pack: required files, fetch script syntax, the zip builds without .solution,
 * and the acceptance tests pass when the reference solution (.solution/) is laid over the pack.
 */
function dockerAvailable(): boolean {
  return process.env.DOJO_DOCKER !== "0" && run("docker", ["compose", "version"], ROOT).ok && run("docker", ["info"], ROOT).ok;
}

/**
 * Database packs ship a docker-compose.yml. Reuse the pack's stack if it is already running, otherwise start a
 * throwaway copy (removed afterwards with its volumes). Returns a stop function, or an error.
 */
function startStack(dir: string, id: string): { stop: () => void } | { error: string } {
  const running = run("docker", ["compose", "ps", "--status", "running", "-q"], dir);
  if (running.ok && running.out.trim()) return { stop: () => {} };
  const project = `dojo-validate-${id}`;
  const up = run("docker", ["compose", "-p", project, "up", "-d", "--wait"], dir);
  const stop = () => void run("docker", ["compose", "-p", project, "down", "-v"], dir);
  if (!up.ok) {
    stop();
    return { error: `docker compose up failed: ${up.out}` };
  }
  return { stop };
}

/** Packs whose database tests were skipped because Docker is not available (reported, not an error). */
export const skippedDockerPacks: string[] = [];

export async function validatePacks(projects: { id: string; language: "r" | "python" }[]): Promise<string[]> {
  const errors: string[] = [];
  for (const p of projects) {
    const dir = path.join(TEMPLATES, p.id);
    const w = `templates/projects/${p.id}`;
    if (!fs.existsSync(dir)) continue; // reported by the reference checks
    const required = [...REQUIRED_COMMON, ...(p.language === "python" ? ["pyproject.toml", "data/fetch_data.py"] : ["data/fetch_data.R", "renv-setup.R"])];
    for (const f of required) if (!fs.existsSync(path.join(dir, f))) errors.push(`${w}: missing ${f}`);
    if (!fs.existsSync(path.join(dir, "tests"))) errors.push(`${w}: missing tests/`);
    if (!fs.existsSync(path.join(dir, ".solution"))) errors.push(`${w}: missing .solution/ (reference solution for the tests)`);
    const fetch = path.join(dir, p.language === "python" ? "data/fetch_data.py" : "data/fetch_data.R");
    if (fs.existsSync(fetch)) {
      const r =
        p.language === "python"
          ? run("python3", ["-c", "import ast,sys; ast.parse(open(sys.argv[1]).read())", fetch], dir)
          : run("Rscript", ["-e", `invisible(parse(file = commandArgs(TRUE)[1]))`, fetch], dir);
      if (!r.ok) errors.push(`${w}: fetch script does not parse: ${r.out}`);
    }
    const built = await buildPack(p.id);
    if (packFiles(p.id).some((f) => f.startsWith(".solution"))) errors.push(`${w}: .solution leaked into the pack`);
    if (built.bytes > 5 * 1024 * 1024) errors.push(`${w}: pack is ${(built.bytes / 1e6).toFixed(1)} MB; keep packs small (data is fetched, not bundled)`);
    if (!fs.existsSync(path.join(dir, ".solution")) || !fs.existsSync(path.join(dir, "tests"))) continue;
    const docker = fs.existsSync(path.join(dir, "docker-compose.yml"));
    let stack: { stop: () => void } | null = null;
    if (docker) {
      if (!dockerAvailable()) skippedDockerPacks.push(p.id);
      else {
        const s = startStack(dir, p.id);
        if ("error" in s) {
          errors.push(`${w}: ${s.error}`);
          continue;
        }
        stack = s;
      }
    }
    // Lay the solution over a copy of the pack and run the tests.
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `pack-${p.id}-`));
    try {
      fs.cpSync(dir, tmp, { recursive: true, filter: (src) => !src.includes(`${path.sep}.solution`) });
      fs.cpSync(path.join(dir, ".solution"), tmp, { recursive: true });
      const r =
        p.language === "python"
          ? run("uv", ["run", "--quiet", "--with", "pytest", "pytest", "-q", "tests"], tmp, stack ? { DOJO_REQUIRE_DB: "1" } : {})
          : run("Rscript", ["-e", "testthat::test_dir('tests/testthat', reporter = 'summary', stop_on_failure = TRUE)"], tmp);
      if (!r.ok) errors.push(`${w}: acceptance tests fail against .solution: ${r.out}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
      stack?.stop();
    }
  }
  return errors;
}
