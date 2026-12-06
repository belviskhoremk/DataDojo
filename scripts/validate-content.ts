/**
 * Validates all content. Fails (exit 1) on any error.
 *
 *   npm run validate:content                 # everything
 *   npm run validate:content -- --static     # schemas and references only (no runtimes)
 *   npm run validate:content -- --only r-    # execute only items whose id starts with "r-"
 *   npm run validate:content -- --force      # ignore the execution cache
 *
 * Execution results are cached in .cache/validate.json, keyed by a hash of the item, the data manifest
 * and the grading code, so unchanged content is not re-run.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseContent, type LabT } from "../src/content/parse";
import { Manifest } from "../src/content/schemas";
import {
  gradeCode,
  gradeLabStep,
  gradeSql,
  gradeTranslate,
  freshEnvId,
  normalizeAnswer,
  prepare,
  R_PACKAGES,
  sqlTables,
  type Engines,
  type GradeResult,
} from "../src/grading/grade";
import { compareCanonical } from "../src/grading/canonical";
import type { EngineAPI } from "../src/runtimes/protocol";
import { readRawContent } from "./lib/content-files";
import { listFigures } from "./lib/figures";
import { createNodePython, createNodeR, nodeDataSource, nodePyExec } from "./lib/node-engines";
import { DIST_PRESETS, distSelfCheck } from "../src/sandboxes/distributed";
import { skippedDockerPacks, validatePacks } from "./lib/packs";

import { isDb, runDbItem, staticDbErrors } from "./lib/db-validate";
import { PRESETS } from "../src/sandboxes/normalization/generator";
import { selfCheck } from "../src/sandboxes/normalization/selfcheck";
import { nodeSqlExecutor } from "../src/sandboxes/sql/node-executor";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const STATIC = args.includes("--static");
const FORCE = args.includes("--force");
const onlyIdx = args.indexOf("--only");
const ONLY = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
const SKIP_PACKS = args.includes("--no-packs");

const errors: string[] = [];
const warnings: string[] = [];
const err = (where: string, msg: string) => errors.push(`${where}: ${msg}`);

/* ------------------------------------------------------------------ */
/* Load                                                                */
/* ------------------------------------------------------------------ */

const { content: raw, files } = readRawContent(path.join(ROOT, "content"));
const { content: c, errors: schemaErrors } = parseContent(raw);
for (const e of schemaErrors) err(e.file, `schema: ${e.message}`);

const manifestPath = path.join(ROOT, "public/data/manifest.json");
const manifest = fs.existsSync(manifestPath) ? Manifest.parse(JSON.parse(fs.readFileSync(manifestPath, "utf8"))) : { generated: "", datasets: [] };
const datasetNames = new Set(manifest.datasets.map((d) => d.name));
const matrix: { packages: { pkg: string; language: "r" | "python"; available: boolean }[] } = JSON.parse(
  fs.readFileSync(path.join(ROOT, "src/content/package-matrix.json"), "utf8"),
);
const available = { r: new Set<string>(), python: new Set<string>() };
for (const p of matrix.packages) if (p.available) available[p.language].add(p.pkg);

/* ------------------------------------------------------------------ */
/* Text rules                                                          */
/* ------------------------------------------------------------------ */

for (const f of files) {
  const text = fs.readFileSync(f, "utf8");
  const lines = text.split("\n");
  lines.forEach((l, i) => {
    if (l.includes("—")) err(path.relative(ROOT, f), `line ${i + 1}: em dash; use a comma, colon or parentheses`);
  });
}

/* ------------------------------------------------------------------ */
/* Uniqueness                                                          */
/* ------------------------------------------------------------------ */

function unique(kind: string, ids: { id: string; file?: string }[]) {
  const seen = new Map<string, string>();
  for (const x of ids) {
    if (seen.has(x.id)) err(x.file ?? kind, `duplicate ${kind} id "${x.id}" (also in ${seen.get(x.id)})`);
    else seen.set(x.id, x.file ?? kind);
  }
}
unique("item", c.items);
unique("card", c.cards);
unique("lab", c.labs);
unique("project", c.projects);
unique("usecase", c.usecases);
unique("gallery", c.gallery);
unique("rosetta", c.rosetta);
unique("ecosystem", c.ecosystem);
unique("module", c.modules);
unique("skill", c.skills.map((s) => ({ id: s.id, file: `curriculum.yaml (${s.module})` })));

/* ------------------------------------------------------------------ */
/* References                                                          */
/* ------------------------------------------------------------------ */

const modules = new Set(c.modules.map((m) => m.id));
const skills = new Set(c.skills.map((s) => s.id));
const items = new Set(c.items.map((i) => i.id));
const labs = new Set(c.labs.map((l) => l.id));
const projects = new Set(c.projects.map((p) => p.id));
const usecases = new Set(c.usecases.map((u) => u.id));

const refSkills = (where: string, list: string[]) => list.forEach((s) => skills.has(s) || err(where, `unknown skill "${s}"`));
const refModules = (where: string, list: string[]) => list.forEach((m) => modules.has(m) || err(where, `unknown module "${m}"`));
const refDatasets = (where: string, list: string[]) =>
  list.forEach((d) => datasetNames.has(d) || err(where, `dataset "${d}" is not in public/data/manifest.json (run npm run data:build)`));
const refPackages = (where: string, lang: "r" | "python", list: string[]) =>
  list.forEach((p) => {
    if (!available[lang].has(p)) err(where, `package "${p}" is not marked available for ${lang === "r" ? "R" : "Python"} in docs/package-matrix.md`);
  });

for (const s of c.skills) for (const p of s.prereqs) if (!skills.has(p)) err(`curriculum.yaml (${s.id})`, `unknown prerequisite "${p}"`);
for (const l of c.curriculum.course.lectures) refModules(`curriculum.yaml (lecture ${l.id})`, l.modules);
for (const oc of c.curriculum.other_courses) for (const l of oc.lectures) refModules(`curriculum.yaml (${oc.id} ${l.id})`, l.modules);
for (const b of [...c.curriculum.books.r4ds, ...c.curriculum.books.pda]) refModules(`curriculum.yaml (book chapter ${b.n})`, b.modules);
for (const t of c.goals.tracks) {
  refModules(`goals.yaml (${t.id})`, t.modules);
  for (const m of t.milestones) refModules(`goals.yaml (${m.id})`, m.criteria.modules ?? []);
}

/** Packages of an item, split by runtime. */
function packagesByRuntime(item: { language: string; packages: string[]; type?: string }): { r: string[]; python: string[] } {
  if (item.type === "translate") return { r: item.packages.filter((p) => R_PACKAGES.has(p)), python: item.packages.filter((p) => !R_PACKAGES.has(p)) };
  if (item.language === "r") return { r: item.packages, python: [] };
  if (item.language === "python") return { r: [], python: item.packages };
  return { r: item.packages.filter((p) => R_PACKAGES.has(p)), python: item.packages.filter((p) => !R_PACKAGES.has(p)) };
}

for (const it of c.items) {
  const w = `${it.file} (${it.id})`;
  if (!modules.has(it.module)) err(w, `unknown module "${it.module}"`);
  refSkills(w, it.skills);
  refDatasets(w, it.datasets);
  const pk = packagesByRuntime(it);
  refPackages(w, "r", pk.r);
  refPackages(w, "python", pk.python);
  const fileLang = it.file.split(path.sep).includes("exercises") ? it.file.split(path.sep)[it.file.split(path.sep).indexOf("exercises") + 1] : null;
  if (fileLang && fileLang !== "pair" && fileLang !== it.language) err(w, `file is under exercises/${fileLang} but language is ${it.language}`);
  if (it.type === "sql") refDatasets(w, it.schema_datasets);
  if (it.type === "critique_chart" && it.fix_item && !items.has(it.fix_item)) err(w, `fix_item "${it.fix_item}" does not exist`);
  if ((it.type === "choose" || it.type === "interpret") && !it.choices.some((ch) => ch.correct)) err(w, "no correct choice");
  if (it.type === "critique_chart" && !it.problems.some((ch) => ch.correct)) err(w, "no correct problem");
  if (it.type === "predict" && !it.answer && !it.choices) err(w, "predict items need an answer or choices");
  if (it.hints.length === 0 && ["write", "fix", "translate", "sql", "recreate_chart"].includes(it.type)) warnings.push(`${w}: no hints`);
  if (isDb(it)) for (const e of staticDbErrors(it, c.fixtures)) err(w, e);
  const underDb = it.file.split(path.sep)[0] === "db";
  if (underDb && !it.module.startsWith("DB")) err(w, "files under content/db must belong to a DB module");
  if (isDb(it) && !underDb) err(w, "db items live under content/db/<module>/");
}
for (const cd of c.cards) {
  const w = `${cd.file} (${cd.id})`;
  if (!modules.has(cd.module)) err(w, `unknown module "${cd.module}"`);
  refSkills(w, cd.skills);
}
for (const l of c.labs) {
  const w = `labs/${l.id}`;
  if (!usecases.has(l.usecase)) err(w, `unknown use case "${l.usecase}"`);
  refModules(w, l.modules);
  refSkills(w, l.skills);
  refDatasets(w, l.datasets);
  refPackages(w, "r", l.packages.r);
  refPackages(w, "python", l.packages.python);
  for (const s of l.steps) {
    if (s.type !== "code") continue;
    for (const lang of l.languages) if (!s.variants[lang]) err(w, `step ${s.id} has no ${lang} version`);
  }
}
for (const p of c.projects) {
  const w = `projects/${p.id}`;
  if (!usecases.has(p.usecase)) err(w, `unknown use case "${p.usecase}"`);
  refModules(w, p.modules);
  refSkills(w, p.skills);
  const dir = path.join(ROOT, "templates/projects", p.id);
  if (!fs.existsSync(dir)) err(w, `missing pack folder templates/projects/${p.id}`);
  else {
    // `requires` must match what the pack contains, both ways.
    const has = (f: string) => fs.existsSync(path.join(dir, f));
    const evidence: Record<string, boolean> = {
      python: has("pyproject.toml"),
      uv: has("pyproject.toml"),
      r: has("R") || has("renv-setup.R") || has("renv.lock"),
      renv: has("renv-setup.R") || has("renv.lock"),
      quarto: has("report.qmd"),
      docker: has("docker-compose.yml"),
    };
    for (const [tool, present] of Object.entries(evidence)) {
      const declared = p.requires.includes(tool as (typeof p.requires)[number]);
      if (present && !declared) err(w, `pack needs ${tool} but \`requires\` does not list it`);
      if (!present && declared) err(w, `\`requires\` lists ${tool} but nothing in the pack uses it`);
    }
  }
}
for (const u of c.usecases) {
  const w = `usecases/${u.id}`;
  refSkills(w, u.skills);
  u.datasets.forEach((d) => d.startsWith("external:") || datasetNames.has(d) || err(w, `dataset "${d}" is neither bundled nor marked external:`));
  u.labs.forEach((x) => labs.has(x) || err(w, `unknown lab "${x}"`));
  u.projects.forEach((x) => projects.has(x) || err(w, `unknown project "${x}"`));
}
for (const g of c.gallery) {
  const w = `viz/gallery/${g.id}`;
  refDatasets(w, g.datasets);
  refPackages(w, g.language, g.packages);
}
/* Every figure drawn from code has a pre-rendered image (content-addressed, so it matches the code). */
for (const f of listFigures(c)) {
  if (!fs.existsSync(path.join(ROOT, "public/figures", `${f.key}.png`)))
    err(f.where, "figure has no pre-rendered image; run `npm run figures:build`");
}
for (const r of c.rosetta) r.exercises.forEach((x) => items.has(x) || err(`rosetta.yaml (${r.id})`, `unknown exercise "${x}"`));

/* Datasets in use have a license. */
const used = new Set([...c.items.flatMap((i) => [...i.datasets, ...(i.type === "sql" ? i.schema_datasets : [])]), ...c.labs.flatMap((l) => l.datasets), ...c.gallery.flatMap((g) => g.datasets)]);
for (const d of used) {
  const e = manifest.datasets.find((x) => x.name === d);
  if (e && (!e.license || !e.attribution)) err(`manifest (${d})`, "missing license or attribution");
}

/* Coverage of complete modules. */
for (const m of c.modules) {
  if (m.status !== "complete") continue;
  for (const s of m.skills) {
    const n = c.items.filter((i) => i.skills.includes(s.id)).length;
    if (n < 3) err(`curriculum.yaml (${m.id})`, `module is complete but skill ${s.id} has ${n} item(s); at least 3 needed`);
  }
}

/* ------------------------------------------------------------------ */
/* Execution                                                           */
/* ------------------------------------------------------------------ */

const CACHE_PATH = path.join(ROOT, ".cache/validate.json");
const cache: Record<string, string> = !FORCE && fs.existsSync(CACHE_PATH) ? JSON.parse(fs.readFileSync(CACHE_PATH, "utf8")) : {};
const hashFiles = (files: string[]) =>
  crypto
    .createHash("sha256")
    .update(files.map((f) => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), "utf8") : "")).join("\n"))
    .digest("hex");
// Two hashes so that a change to a sandbox re-runs only database items, and a grading change only the others.
const runtimeHash = hashFiles([
  "src/grading/python/dojo_checks.py",
  "src/grading/r/dojo_checks.R",
  "src/grading/grade.ts",
  "src/grading/canonical.ts",
  "src/grading/plot-checks.ts",
  "src/runtimes/python-engine.ts",
  "src/runtimes/r-engine.ts",
  "public/data/manifest.json",
]);
const sandboxHash = hashFiles([
  "src/runtimes/python-engine.ts",
  ...fs
    .readdirSync(path.join(ROOT, "src/sandboxes"), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".ts") || f.endsWith(".py"))
    .sort()
    .map((f) => `src/sandboxes/${f}`),
]);
const keyOf = (x: unknown, h = runtimeHash) => crypto.createHash("sha256").update(h + JSON.stringify(x)).digest("hex").slice(0, 24);

function describeFail(r: GradeResult): string {
  return r.checks
    .filter((x) => !x.passed)
    .map((x) => `${x.name}: ${x.message}`)
    .join(" | ")
    .slice(0, 600);
}

type Job = { id: string; key: string; langs: ("r" | "python")[]; run: (e: Engines) => Promise<string[]> };
const jobs: Job[] = [];

function runtimeLangs(language: string, extra: string[] = []): ("r" | "python")[] {
  const s = new Set<"r" | "python">();
  for (const l of [language, ...extra]) s.add(l === "r" ? "r" : "python");
  return [...s];
}

for (const it of c.items) {
  if (ONLY && !it.id.startsWith(ONLY)) continue;
  const w = `${it.file} (${it.id})`;
  if (isDb(it)) {
    if (staticDbErrors(it, c.fixtures).length) continue;
    const key = keyOf(it.fixture ? { it, fixture: c.fixtures[it.fixture] } : it, sandboxHash);
    // MapReduce and Pregel run in Pyodide, so they share the Python lane; the other sandboxes are pure TypeScript.
    const langs: ("python" | "r")[] = it.sandbox === "mapreduce" || it.sandbox === "pregel" ? ["python"] : [];
    jobs.push({
      id: it.id,
      key,
      langs,
      run: async (e) => (await runDbItem(it, c.fixtures, sqlEngine, () => nodePyExec(e.python!))).map((m) => `${w}: ${m}`),
    });
    continue;
  }
  const key = keyOf(it);
  switch (it.type) {
    case "write":
    case "fix":
    case "recreate_chart":
      jobs.push({
        id: it.id,
        key,
        langs: runtimeLangs(it.language),
        run: async (e) => {
          const out: string[] = [];
          const timeoutMs = (it.timeout_s ?? 60) * 1000;
          const sol = await gradeCode(e, it, it.solution, { images: false, timeoutMs });
          if (!sol.passed) out.push(`${w}: reference solution fails its checks: ${describeFail(sol)}`);
          const bad = it.type === "fix" ? it.broken_code : it.starter;
          const st = await gradeCode(e, it, bad, { images: false, timeoutMs });
          if (st.passed) out.push(`${w}: ${it.type === "fix" ? "broken_code" : "starter"} passes all checks; it must fail at least one`);
          return out;
        },
      });
      break;
    case "parsons":
      jobs.push({
        id: it.id,
        key,
        langs: runtimeLangs(it.language),
        run: async (e) => {
          const code = it.lines.join("\n");
          const g = { ...it, language: it.language, solution: code, checks: it.checks.length ? it.checks : [{ kind: "output" as const }] };
          const r = await gradeCode(e, g, code, { images: false });
          if (r.run.error) return [`${w}: the lines in order fail to run: ${r.run.error.message}`];
          if (!r.passed) return [`${w}: the lines in order fail their checks: ${describeFail(r)}`];
          return [];
        },
      });
      break;
    case "translate":
      jobs.push({
        id: it.id,
        key,
        langs: runtimeLangs(it.from, [it.to]),
        run: async (e) => {
          const tables = sqlTables(manifest, it.datasets);
          const out: string[] = [];
          const r = await gradeTranslate(e, it, it.solution, { timeoutMs: 60000, tables });
          if (!r.passed) out.push(`${w}: solution does not reproduce the source result: ${describeFail(r)}`);
          const s = await gradeTranslate(e, it, it.starter, { timeoutMs: 60000, tables });
          if (s.passed) out.push(`${w}: starter already reproduces the result`);
          return out;
        },
      });
      break;
    case "sql":
      jobs.push({
        id: it.id,
        key,
        langs: runtimeLangs("python", it.solution_r ? ["r"] : []),
        run: async (e) => {
          const out: string[] = [];
          const tables = sqlTables(manifest, it.schema_datasets);
          const r = await gradeSql(e, it, it.solution_sql, tables);
          if (!r.passed) out.push(`${w}: solution_sql fails: ${describeFail(r)}`);
          const s = await gradeSql(e, it, it.starter, tables);
          if (s.passed) out.push(`${w}: starter query already matches`);
          // Compare R and Python solutions with the SQL result.
          const py = e.python!;
          const env = freshEnvId("sqlv");
          await py.newEnv(env);
          await py.sql!(env, it.solution_sql, tables);
          const sqlRes = (await py.serialize(env, ["result"])).result;
          await py.dropEnv(env);
          const opts = it.options ?? { ignore_row_order: !/order\s+by/i.test(it.solution_sql) };
          for (const [lang, code] of [
            ["python", it.solution_python],
            ["r", it.solution_r],
          ] as const) {
            if (!code) continue;
            const eng = e[lang]!;
            await prepare(eng, { packages: packagesByRuntime({ language: "sql", packages: it.packages })[lang], datasets: it.schema_datasets });
            const env2 = freshEnvId("sqlv");
            await eng.newEnv(env2);
            const run = await eng.exec(env2, code, { images: false, timeoutMs: 60000 });
            if (run.error) out.push(`${w}: solution_${lang} fails: ${run.error.message}`);
            else {
              const v = (await eng.serialize(env2, ["result"])).result;
              const cmp = compareCanonical(v, sqlRes, "result", { ...opts, ignore_names: false, tolerance: 1e-6 });
              if (!cmp.equal) out.push(`${w}: solution_${lang} differs from solution_sql: ${cmp.message}`);
            }
            await eng.dropEnv(env2);
          }
          return out;
        },
      });
      break;
    case "predict":
      if (it.answer && it.verify_output && it.language !== "sql") {
        jobs.push({
          id: it.id,
          key,
          langs: runtimeLangs(it.language),
          run: async (e) => {
            const eng = e[it.language as "r" | "python"]!;
            await prepare(eng, it);
            const env = freshEnvId("pred");
            await eng.newEnv(env);
            const r = await eng.exec(env, it.code, { images: false });
            await eng.dropEnv(env);
            const got = normalizeAnswer(r.error ? `Error: ${r.error.message}` : r.stdout);
            const want = [it.answer!, ...it.accept].map(normalizeAnswer);
            const ok = want.some((x) => x === got || (r.error && got.toLowerCase().includes(x.toLowerCase())));
            return ok ? [] : [`${w}: running the code prints ${JSON.stringify(got.slice(0, 200))}, but the answer is ${JSON.stringify(want[0])}`];
          },
        });
      }
      break;
    case "critique_chart":
    case "choose":
    case "interpret": {
      const fig = "figure" in it ? it.figure : undefined;
      if (fig) {
        jobs.push({
          id: it.id,
          key,
          langs: runtimeLangs(fig.language),
          run: async (e) => {
            const eng = e[fig.language]!;
            await prepare(eng, it);
            const env = freshEnvId("fig");
            await eng.newEnv(env);
            const r = await eng.exec(env, fig.code, { images: false });
            const specs = await eng.plotSpecs(env);
            await eng.dropEnv(env);
            if (r.error) return [`${w}: figure code fails: ${r.error.message}`];
            if (!specs.length) return [`${w}: figure code produces no plot`];
            return [];
          },
        });
      }
      break;
    }
  }
}

for (const g of c.gallery) {
  if (ONLY && !g.id.startsWith(ONLY)) continue;
  jobs.push({
    id: g.id,
    key: keyOf(g),
    langs: [g.language],
    run: async (e) => {
      const eng = e[g.language]!;
      await prepare(eng, g);
      const out: string[] = [];
      for (const [label, code] of [
        ["code", g.code],
        ["fix_code", g.fix_code],
      ] as const) {
        if (!code) continue;
        const env = freshEnvId("gal");
        await eng.newEnv(env);
        const r = await eng.exec(env, code, { images: false });
        const specs = await eng.plotSpecs(env);
        await eng.dropEnv(env);
        if (r.error) out.push(`viz/gallery/${g.id}: ${label} fails: ${r.error.message}`);
        else if (!specs.length) out.push(`viz/gallery/${g.id}: ${label} produces no plot`);
      }
      return out;
    },
  });
}

function labJobs(l: LabT) {
  for (const lang of l.languages) {
    jobs.push({
      id: `${l.id}:${lang}`,
      key: keyOf({ l, lang }),
      langs: [lang],
      run: async (e) => {
        const eng = e[lang]!;
        const w = `labs/${l.id} (${lang})`;
        await prepare(eng, { packages: l.packages[lang], datasets: l.datasets });
        const steps = l.steps.flatMap((s) => (s.type === "code" && s.variants[lang] ? [{ id: s.id, variant: s.variants[lang]! }] : []));
        const session = { labId: l.id, language: lang, userEnv: freshEnvId("labu"), solEnv: freshEnvId("labs"), solProgress: -1 };
        await eng.newEnv(session.userEnv);
        await eng.newEnv(session.solEnv);
        const out: string[] = [];
        for (let i = 0; i < steps.length; i++) {
          const r = await gradeLabStep(e, session, steps, i, steps[i].variant.solution, { timeoutMs: 120000, images: false });
          if (!r.passed) {
            out.push(`${w}: step ${steps[i].id} solution fails: ${describeFail(r)}`);
            break;
          }
          // Idempotence: learners re-run steps. Running the same solution again must still pass.
          const again = await gradeLabStep(e, session, steps, i, steps[i].variant.solution, { timeoutMs: 120000, images: false });
          if (!again.passed) {
            out.push(`${w}: step ${steps[i].id} is not idempotent (fails when run twice): ${describeFail(again)}`);
            break;
          }
        }
        await eng.dropEnv(session.userEnv);
        await eng.dropEnv(session.solEnv);
        return out;
      },
    });
  }
}
for (const l of c.labs) if (!ONLY || l.id.startsWith(ONLY)) labJobs(l);
if (!ONLY)
  for (const p of PRESETS)
    jobs.push({ id: `norm-preset-${p.id}`, key: keyOf({ preset: p }, sandboxHash), langs: [], run: async () => selfCheck(p.spec, 1000).map((m) => `normalization preset ${p.id}: ${m}`) });
if (!ONLY)
  for (const p of DIST_PRESETS)
    jobs.push({ id: `dist-preset-${p.id}`, key: keyOf({ preset: p }, sandboxHash), langs: [], run: async () => distSelfCheck(p.id, 1000).map((m) => `distributed preset ${p.id}: ${m}`) });

let sqlEngineInstance: ReturnType<typeof nodeSqlExecutor> | null = null;
function sqlEngine() {
  sqlEngineInstance ??= nodeSqlExecutor();
  return sqlEngineInstance;
}

async function execute() {
  const todo = jobs.filter((j) => cache[j.id] !== j.key);
  const cached = jobs.length - todo.length;
  console.log(`Execution: ${jobs.length} jobs (${cached} unchanged and cached, ${todo.length} to run).`);
  if (!todo.length) return;
  const needR = todo.some((j) => j.langs.includes("r"));
  const needPy = todo.some((j) => j.langs.includes("python"));
  const data = nodeDataSource();
  const t0 = Date.now();
  const [py, r] = await Promise.all([needPy ? createNodePython(data) : null, needR ? createNodeR(data) : null]);
  const engines: Engines = {};
  if (py) engines.python = py as EngineAPI;
  if (r) engines.r = r.engine as EngineAPI;
  console.log(`Runtimes ready in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);

  const VERBOSE = args.includes("--verbose");
  const JOB_LIMIT_MS = 240_000;
  let sinceSave = 0;
  const runOne = async (j: Job) => {
    const t = Date.now();
    if (VERBOSE) console.log(`start ${j.id}`);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const limit = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`did not finish within ${JOB_LIMIT_MS / 1000} s`)), JOB_LIMIT_MS);
      });
      const out = await Promise.race([j.run(engines), limit]);
      if (out.length) errors.push(...out);
      else {
        cache[j.id] = j.key;
        // Save progress as we go: a crash in a WebAssembly runtime then only costs a rerun of the rest.
        if (++sinceSave >= 10) {
          sinceSave = 0;
          fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
          fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));
        }
      }
    } catch (e) {
      errors.push(`${j.id}: ${(e as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
    const secs = (Date.now() - t) / 1000;
    if (VERBOSE || secs > 20) console.log(`\n${j.id}: ${secs.toFixed(1)} s`);
  };
  // R-only and Python-only jobs run in parallel lanes; jobs needing both run afterwards.
  const lane = async (lang: "r" | "python") => {
    for (const j of todo.filter((x) => x.langs.length === 1 && x.langs[0] === lang)) {
      await runOne(j);
      process.stdout.write(".");
    }
  };
  const dbLane = async () => {
    for (const j of todo.filter((x) => x.langs.length === 0)) {
      await runOne(j);
      process.stdout.write(".");
    }
  };
  await Promise.all([lane("python"), lane("r"), dbLane()]);
  for (const j of todo.filter((x) => x.langs.length > 1)) {
    await runOne(j);
    process.stdout.write(".");
  }
  process.stdout.write("\n");
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));
  r?.webR.close();
  await sqlEngineInstance?.close();
}

if (!STATIC) await execute();
if (!STATIC && !SKIP_PACKS && !ONLY) {
  errors.push(...(await validatePacks(c.projects.map((p) => ({ id: p.id, language: p.language })))));
  if (skippedDockerPacks.length)
    console.warn(`Docker is not available: the database tests of ${skippedDockerPacks.join(", ")} were skipped. Run them by hand (see each pack's README).`);
}

/* ------------------------------------------------------------------ */
/* Report                                                              */
/* ------------------------------------------------------------------ */

const count = (t: string) => c.items.filter((i) => i.type === t).length;
console.log(
  `Content: ${c.modules.length} modules, ${c.skills.length} skills, ${c.items.length} exercises (` +
    ["write", "fix", "predict", "translate", "sql", "parsons", "choose", "interpret", "recreate_chart", "critique_chart", "explain", "db"]
      .map((t) => `${t} ${count(t)}`)
      .join(", ") +
    `), database items by sandbox: ${JSON.stringify(Object.fromEntries([...new Set(c.items.filter(isDb).map((i) => i.sandbox))].map((s) => [s, c.items.filter((i) => isDb(i) && i.sandbox === s).length])))}, ${c.cards.length} cards, ${c.labs.length} labs, ${c.projects.length} projects, ${c.usecases.length} use cases, ${c.gallery.length} gallery, ${c.rosetta.length} rosetta rows, ${c.ecosystem.length} ecosystem entries.`,
);
if (warnings.length && args.includes("--warnings")) for (const w of warnings) console.log(`warning: ${w}`);
if (errors.length) {
  console.error(`\n${errors.length} error(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log("Content is valid.");
process.exit(0);
