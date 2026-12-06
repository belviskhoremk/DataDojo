import type { Check, CompareOptions } from "../content/schemas";
import type { CodeVariant, Language } from "../content/schemas";
import type { EngineAPI, ExecResult, RuntimeLanguage } from "../runtimes/protocol";
import { asNumber, columnNames, compareCanonical, type Canonical } from "./canonical";
import { checkPlot } from "./plot-checks";

export interface CheckResult {
  name: string;
  passed: boolean;
  message: string;
}

export interface GradeResult {
  passed: boolean;
  checks: CheckResult[];
  run: ExecResult;
}

export type Engines = Partial<Record<RuntimeLanguage, EngineAPI>>;

export interface Gradable {
  id: string;
  language: Language;
  packages?: string[];
  datasets?: string[];
  setup?: string;
  solution: string;
  checks: Check[];
}

let envCounter = 0;
export function freshEnvId(prefix: string): string {
  envCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${envCounter}`;
}

function engineFor(engines: Engines, language: Language): EngineAPI {
  const lang: RuntimeLanguage = language === "sql" ? "python" : language;
  const e = engines[lang];
  if (!e) throw new Error(`No ${lang} runtime available.`);
  return e;
}

/** Removes comments so static checks do not match commented-out code. */
export function stripComments(code: string): string {
  return code
    .split("\n")
    .map((line) => {
      let inS: string | null = null;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inS) {
          if (ch === "\\") i++;
          else if (ch === inS) inS = null;
        } else if (ch === '"' || ch === "'") inS = ch;
        else if (ch === "#") return line.slice(0, i);
      }
      return line;
    })
    .join("\n");
}

export function normalizeOutput(s: string): string {
  return s
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim().replace(/\s+/g, " "))
    .filter((l) => l.length)
    .join("\n");
}

function checkLabel(c: Check): string {
  if (c.label) return c.label;
  switch (c.kind) {
    case "compare_object":
      return `\`${c.name}\` matches the expected result`;
    case "exists":
      return `\`${c.name}\` exists${c.class ? ` (${c.class})` : ""}`;
    case "columns":
      return `\`${c.name}\` has the right columns`;
    case "value_range":
      return `\`${c.name}\` is in the accepted range`;
    case "code_uses":
      return `Uses ${c.pattern.replace(/\\b|\\\(|\\s\*|\\/g, "")}`;
    case "code_avoids":
      return `Avoids ${c.pattern.replace(/\\b|\\\(|\\s\*|\\/g, "")}`;
    case "plot":
      return "The plot has the expected structure";
    case "output":
      return "Printed output is correct";
    case "sql_result":
      return "Query result matches";
    case "custom":
      return c.name;
  }
}

/** Objects the solution must keep for the checks. */
export function namesNeeded(checks: Check[]): string[] {
  const out = new Set<string>();
  for (const c of checks) {
    if (c.kind === "compare_object" || c.kind === "value_range" || c.kind === "columns" || c.kind === "exists") out.add(c.name);
  }
  return [...out];
}

export interface RunChecksArgs {
  engine: EngineAPI;
  checks: Check[];
  userEnv: string;
  solEnv: string;
  userCode: string;
  userRun: ExecResult;
  solRun?: ExecResult;
}

/** Evaluates checks once both environments have run. */
export async function runChecks(a: RunChecksArgs): Promise<CheckResult[]> {
  const names = namesNeeded(a.checks);
  const compareNames = a.checks.filter((c) => c.kind === "compare_object").map((c) => (c as { name: string }).name);
  const userObjs = names.length ? await a.engine.serialize(a.userEnv, names) : {};
  const solObjs = compareNames.length ? await a.engine.serialize(a.solEnv, compareNames) : {};
  const results: CheckResult[] = [];
  const code = stripComments(a.userCode);
  for (const c of a.checks) {
    const name = checkLabel(c);
    try {
      switch (c.kind) {
        case "compare_object": {
          const r = compareCanonical(userObjs[c.name], solObjs[c.name], c.name, c.options ?? {});
          results.push({ name, passed: r.equal, message: r.equal ? "Matches the reference result." : withHint(r.message, c.hint) });
          break;
        }
        case "exists": {
          const o = userObjs[c.name] as Canonical;
          if (!o || o.type === "missing") {
            results.push({ name, passed: false, message: `\`${c.name}\` was not created.` });
          } else if (c.class && !(o.classes ?? [o.class ?? ""]).some((k) => k.toLowerCase() === c.class!.toLowerCase())) {
            results.push({ name, passed: false, message: withHint(`\`${c.name}\` has class ${o.class}, expected ${c.class}.`, c.hint) });
          } else results.push({ name, passed: true, message: "Found." });
          break;
        }
        case "columns": {
          const cols = columnNames(userObjs[c.name] as Canonical);
          if (!cols) {
            results.push({ name, passed: false, message: `\`${c.name}\` is not a data frame.` });
            break;
          }
          const missing = c.columns.filter((x) => !cols.includes(x));
          const extra = cols.filter((x) => !c.columns.includes(x));
          if (missing.length) results.push({ name, passed: false, message: withHint(`\`${c.name}\` is missing ${missing.map((m) => `\`${m}\``).join(", ")}.`, c.hint) });
          else if (c.mode === "exact" && extra.length)
            results.push({ name, passed: false, message: withHint(`\`${c.name}\` has extra columns: ${extra.map((m) => `\`${m}\``).join(", ")}. Keep only ${c.columns.join(", ")}.`, c.hint) });
          else results.push({ name, passed: true, message: "Columns are correct." });
          break;
        }
        case "value_range": {
          const o = userObjs[c.name] as Canonical;
          const v = o ? asNumber(o) : null;
          if (o?.type === "missing") results.push({ name, passed: false, message: `\`${c.name}\` was not created.` });
          else if (v === null) results.push({ name, passed: false, message: `\`${c.name}\` should be a single number.` });
          else if ((c.min !== undefined && v < c.min) || (c.max !== undefined && v > c.max)) {
            const range = c.min !== undefined && c.max !== undefined ? `between ${c.min} and ${c.max}` : c.min !== undefined ? `at least ${c.min}` : `at most ${c.max}`;
            results.push({ name, passed: false, message: withHint(`\`${c.name}\` is ${+v.toPrecision(6)}, expected a value ${range}.`, c.hint) });
          } else results.push({ name, passed: true, message: `${+v.toPrecision(6)} is in the accepted range.` });
          break;
        }
        case "code_uses": {
          const ok = new RegExp(c.pattern, "m").test(code);
          results.push({ name, passed: ok, message: ok ? "Done." : c.message });
          break;
        }
        case "code_avoids": {
          const bad = new RegExp(c.pattern, "m").test(code);
          results.push({ name, passed: !bad, message: bad ? c.message : "Done." });
          break;
        }
        case "plot": {
          const userSpecs = c.object ? await a.engine.plotSpecs(a.userEnv, c.object) : a.userRun.plotSpecs;
          const solSpecs = c.expect.match_solution ? (c.object ? await a.engine.plotSpecs(a.solEnv, c.object) : a.solRun?.plotSpecs ?? []) : [];
          const r = checkPlot(userSpecs, c.expect, solSpecs);
          results.push({ name, passed: r.passed, message: withHint(r.message, r.passed ? undefined : c.hint) });
          break;
        }
        case "output": {
          const got = normalizeOutput(a.userRun.stdout);
          if (c.contains?.length) {
            const missing = c.contains.filter((s) => !got.includes(normalizeOutput(s)));
            results.push({
              name,
              passed: !missing.length,
              message: missing.length ? withHint(`The output should contain ${missing.map((m) => JSON.stringify(m)).join(", ")}.`, c.hint) : "Output is correct.",
            });
          } else {
            const expected = normalizeOutput(c.expected ?? a.solRun?.stdout ?? "");
            const ok = got === expected;
            results.push({
              name,
              passed: ok,
              message: ok ? "Output is correct." : withHint(`The printed output differs.\nGot:\n${got || "(nothing)"}\nExpected:\n${expected}`, c.hint),
            });
          }
          break;
        }
        case "custom": {
          const r = await a.engine.custom(a.userEnv, a.solEnv, c.code, a.userCode);
          results.push({ name, passed: r.passed, message: r.message || (r.passed ? "Passed." : "Not yet.") });
          break;
        }
        case "sql_result":
          results.push({ name, passed: false, message: "sql_result checks belong to SQL items." });
          break;
      }
    } catch (e) {
      results.push({ name, passed: false, message: `The check failed to run: ${(e as Error).message}` });
    }
  }
  return results;
}

function withHint(msg: string, hint?: string): string {
  return hint ? `${msg} ${hint}` : msg;
}

function errorCheck(run: ExecResult): CheckResult {
  const e = run.error!;
  return {
    name: "Code runs without errors",
    passed: false,
    message: `${e.type}: ${e.message}${e.line ? ` (line ${e.line})` : ""}`,
  };
}

/* ------------------------------------------------------------------ */
/* Solution cache                                                      */
/* ------------------------------------------------------------------ */

/** Keeps the reference solution's environment per item so it runs once. */
export class SolutionCache {
  private envs = new Map<string, Promise<{ env: string; run: ExecResult }>>();

  get(key: string, make: () => Promise<{ env: string; run: ExecResult }>) {
    let p = this.envs.get(key);
    if (!p) {
      p = make().catch((e) => {
        this.envs.delete(key);
        throw e;
      });
      this.envs.set(key, p);
    }
    return p;
  }

  clear(language?: RuntimeLanguage) {
    if (!language) this.envs.clear();
    else for (const k of [...this.envs.keys()]) if (k.startsWith(`${language}:`)) this.envs.delete(k);
  }
}

export async function prepare(engine: EngineAPI, item: { packages?: string[]; datasets?: string[] }) {
  if (item.packages?.length) await engine.preload(item.packages);
  if (item.datasets?.length) await engine.loadDatasets(item.datasets);
}

async function runInFreshEnv(engine: EngineAPI, prefix: string, setup: string | undefined, code: string, images: boolean, timeoutMs?: number) {
  const env = freshEnvId(prefix);
  await engine.newEnv(env);
  if (setup?.trim()) {
    const s = await engine.exec(env, setup, { images: false, timeoutMs });
    if (s.error) throw new Error(`Setup code failed: ${s.error.message}`);
  }
  const run = await engine.exec(env, code, { images, timeoutMs });
  return { env, run };
}

/** Grades a Write, Fix, Recreate-chart or Parsons item in fresh environments. */
export async function gradeCode(
  engines: Engines,
  item: Gradable,
  userCode: string,
  opts: { cache?: SolutionCache; images?: boolean; timeoutMs?: number; keepUserEnv?: boolean } = {},
): Promise<GradeResult & { userEnv: string }> {
  const engine = engineFor(engines, item.language);
  await prepare(engine, item);
  const lang = engine.language;
  const makeSol = async () => {
    const r = await runInFreshEnv(engine, "sol", item.setup, item.solution, false, opts.timeoutMs);
    if (r.run.error) throw new Error(`The reference solution failed (content error): ${r.run.error.message}`);
    return r;
  };
  const sol = opts.cache ? await opts.cache.get(`${lang}:${item.id}`, makeSol) : await makeSol();
  const user = await runInFreshEnv(engine, "user", item.setup, userCode, opts.images ?? true, opts.timeoutMs);
  const checks = await runChecks({
    engine,
    checks: item.checks,
    userEnv: user.env,
    solEnv: sol.env,
    userCode,
    userRun: user.run,
    solRun: sol.run,
  });
  if (user.run.error) checks.unshift(errorCheck(user.run));
  if (!opts.keepUserEnv) await engine.dropEnv(user.env);
  if (!opts.cache) await engine.dropEnv(sol.env);
  return { passed: checks.every((c) => c.passed), checks, run: user.run, userEnv: user.env };
}

/* ------------------------------------------------------------------ */
/* Labs                                                                */
/* ------------------------------------------------------------------ */

export interface LabSession {
  labId: string;
  language: RuntimeLanguage;
  userEnv: string;
  solEnv: string;
  /** Index of the last code step the solution environment has run. */
  solProgress: number;
}

/**
 * Grades one lab step. The user's code runs in the lab's persistent environment.
 * The reference environment runs the solutions of all steps up to this one.
 */
export async function gradeLabStep(
  engines: Engines,
  session: LabSession,
  steps: { id: string; variant: CodeVariant }[],
  stepIndex: number,
  userCode: string,
  opts: { timeoutMs?: number; images?: boolean } = {},
): Promise<GradeResult> {
  const engine = engineFor(engines, session.language);
  while (session.solProgress < stepIndex) {
    const next = steps[session.solProgress + 1];
    const r = await engine.exec(session.solEnv, next.variant.solution, { images: false, timeoutMs: opts.timeoutMs });
    if (r.error) throw new Error(`Reference solution of step ${next.id} failed (content error): ${r.error.message}`);
    session.solProgress += 1;
  }
  const solRun = { stdout: "", stderr: "", error: null, images: [], tables: [], plotSpecs: await engine.plotSpecs(session.solEnv), durationMs: 0 };
  const run = await engine.exec(session.userEnv, userCode, { images: opts.images ?? true, timeoutMs: opts.timeoutMs });
  const variant = steps[stepIndex].variant;
  const checks = await runChecks({ engine, checks: variant.checks, userEnv: session.userEnv, solEnv: session.solEnv, userCode, userRun: run, solRun });
  if (run.error) checks.unshift(errorCheck(run));
  return { passed: checks.every((c) => c.passed), checks, run };
}

/* ------------------------------------------------------------------ */
/* Translate                                                           */
/* ------------------------------------------------------------------ */

export interface TranslateGradable {
  id: string;
  from: Language;
  to: Language;
  packages?: string[];
  datasets?: string[];
  setup?: string;
  source_setup?: string;
  source_code: string;
  compare: { name: string; options?: CompareOptions }[];
  checks?: Check[];
}

/** Runs code in the given language and returns the env. SQL stores its table as `result`. */
async function runAny(engines: Engines, language: Language, setup: string | undefined, code: string, item: { packages?: string[]; datasets?: string[] }, timeoutMs?: number, tables?: Record<string, string>) {
  const engine = engineFor(engines, language);
  await prepare(engine, {
    packages: (item.packages ?? []).filter((p) => (language === "r" ? R_PACKAGES.has(p) : !R_PACKAGES.has(p))),
    datasets: item.datasets,
  });
  if (language === "sql") {
    const env = freshEnvId("sql");
    await engine.newEnv(env);
    const run = await engine.sql!(env, code, tables ?? {});
    return { engine, env, run };
  }
  const r = await runInFreshEnv(engine, language, setup, code, true, timeoutMs);
  return { engine, ...r };
}

/** R package names, used to split a mixed `packages` list between the two runtimes. */
export const R_PACKAGES = new Set([
  "dplyr", "tidyr", "ggplot2", "readr", "readxl", "stringr", "forcats", "lubridate", "purrr", "tibble", "broom",
  "jsonlite", "igraph", "rsample", "parsnip", "yardstick", "recipes", "workflows", "tune", "dbplyr", "DBI", "duckdb.r",
  "scales", "patchwork", "palmerpenguins", "nycflights13", "janitor", "glue", "modelr", "infer", "tidytext", "skimr",
]);

export async function gradeTranslate(
  engines: Engines,
  item: TranslateGradable,
  userCode: string,
  opts: { timeoutMs?: number; tables?: Record<string, string> } = {},
): Promise<GradeResult> {
  const src = await runAny(engines, item.from, item.source_setup, item.source_code, item, opts.timeoutMs, opts.tables);
  if (src.run.error) throw new Error(`The source code failed (content error): ${src.run.error.message}`);
  const dst = await runAny(engines, item.to, item.setup, userCode, item, opts.timeoutMs, opts.tables);
  const checks: CheckResult[] = [];
  if (dst.run.error) checks.push(errorCheck(dst.run));
  const names = item.compare.map((c) => c.name);
  const a = await src.engine.serialize(src.env, names);
  const b = await dst.engine.serialize(dst.env, names);
  for (const c of item.compare) {
    const r = compareCanonical(b[c.name], a[c.name], c.name, c.options ?? {});
    checks.push({
      name: `\`${c.name}\` matches the ${item.from.toUpperCase()} result`,
      passed: r.equal,
      message: r.equal ? `Same values as the ${langName(item.from)} version.` : r.message,
    });
  }
  if (item.checks?.length && item.to !== "sql") {
    const extra = await runChecks({ engine: dst.engine, checks: item.checks, userEnv: dst.env, solEnv: dst.env, userCode, userRun: dst.run });
    checks.push(...extra);
  }
  await src.engine.dropEnv(src.env);
  await dst.engine.dropEnv(dst.env);
  return { passed: checks.every((c) => c.passed), checks, run: dst.run };
}

export function langName(l: Language): string {
  return l === "r" ? "R" : l === "python" ? "Python" : "SQL";
}

/* ------------------------------------------------------------------ */
/* SQL                                                                 */
/* ------------------------------------------------------------------ */

export interface SqlGradable {
  id: string;
  solution_sql: string;
  options?: CompareOptions;
  schema_datasets: string[];
}

export async function gradeSql(
  engines: Engines,
  item: SqlGradable,
  userSql: string,
  tables: Record<string, string>,
): Promise<GradeResult> {
  const engine = engineFor(engines, "sql");
  await prepare(engine, { packages: ["pandas", "duckdb"], datasets: item.schema_datasets });
  const solEnv = freshEnvId("sqlsol");
  const userEnv = freshEnvId("sqluser");
  await engine.newEnv(solEnv);
  await engine.newEnv(userEnv);
  const sol = await engine.sql!(solEnv, item.solution_sql, tables);
  if (sol.error) throw new Error(`The reference query failed (content error): ${sol.error.message}`);
  const run = await engine.sql!(userEnv, userSql, tables);
  const checks: CheckResult[] = [];
  if (run.error) checks.push(errorCheck(run));
  else {
    const a = await engine.serialize(userEnv, ["result"]);
    const b = await engine.serialize(solEnv, ["result"]);
    const opts = item.options ?? { ignore_row_order: !/order\s+by/i.test(item.solution_sql) };
    const r = compareCanonical(a.result, b.result, "result", opts);
    checks.push({ name: "Query result matches", passed: r.equal, message: r.equal ? "Same table as the reference query." : r.message.replace(/`result`/g, "Your result") });
  }
  await engine.dropEnv(solEnv);
  await engine.dropEnv(userEnv);
  return { passed: checks.every((c) => c.passed), checks, run };
}

/** View name for each CSV of the given datasets: file stem, lowercased. */
export function sqlTables(manifest: { datasets: { name: string; files: { path: string }[] }[] }, datasets: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const ds of datasets) {
    const entry = manifest.datasets.find((d) => d.name === ds);
    for (const f of entry?.files ?? []) {
      if (!f.path.endsWith(".csv")) continue;
      const stem = f.path.split("/").pop()!.replace(/\.csv$/, "").replace(/[^a-z0-9_]/gi, "_").toLowerCase();
      out[stem] = `/data/${ds}/${f.path}`;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Non-code items                                                      */
/* ------------------------------------------------------------------ */

export function normalizeAnswer(s: string): string {
  return s
    .trim()
    .replace(/^\[1\]\s*/, "")
    .replace(/^['"`]|['"`]$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function gradePredictAnswer(answer: string, expected: string, accept: string[] = []): boolean {
  const n = normalizeAnswer(answer);
  return [expected, ...accept].some((e) => normalizeAnswer(e) === n);
}

export function gradeChoices(selected: number[], choices: { correct: boolean }[]): boolean {
  const correct = choices.map((c, i) => (c.correct ? i : -1)).filter((i) => i >= 0);
  return correct.length === selected.length && correct.every((i) => selected.includes(i));
}

/** Parsons: the chosen lines, in order, must equal the reference lines (distractors excluded). */
export function gradeParsonsOrder(chosen: string[], lines: string[]): { passed: boolean; message: string } {
  const norm = (s: string) => s.trimEnd();
  if (chosen.length !== lines.length) {
    return {
      passed: false,
      message: chosen.length < lines.length ? `Use ${lines.length} lines; you used ${chosen.length}.` : `Use only ${lines.length} lines; one or more of yours is a distractor.`,
    };
  }
  const firstWrong = chosen.findIndex((l, i) => norm(l) !== norm(lines[i]));
  if (firstWrong === -1) return { passed: true, message: "The lines are in a working order." };
  return { passed: false, message: `Line ${firstWrong + 1} is not in the right place.` };
}
