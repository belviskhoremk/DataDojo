import type { ItemT, LabT } from "../content/parse";
import type { CodeVariant } from "../content/schemas";
import {
  SolutionCache,
  freshEnvId,
  gradeCode,
  gradeLabStep,
  gradeSql,
  gradeTranslate,
  prepare,
  sqlTables,
  type Engines,
  type GradeResult,
  type LabSession,
} from "../grading/grade";
import { browserDataSource } from "./browser-data";
import { emptyResult, TimeoutError, type DataPreview, type EngineAPI, type ExecResult, type RuntimeLanguage } from "./protocol";
import { PythonClient } from "./python-client";
import { RClient } from "./r-client";

export const DEFAULT_TIMEOUT_MS = 15_000;
export const LAB_TIMEOUT_MS = 60_000;

export type RuntimeState = "off" | "loading" | "ready" | "busy" | "error";
export interface RuntimeStatus {
  state: RuntimeState;
  message: string;
}

type Listener = (s: Record<RuntimeLanguage, RuntimeStatus>) => void;

/**
 * The single entry point the UI uses to run and grade code.
 * One runtime per language, created lazily and reused.
 */
class Runner {
  private clients: Partial<Record<RuntimeLanguage, PythonClient | RClient>> = {};
  private status: Record<RuntimeLanguage, RuntimeStatus> = {
    python: { state: "off", message: "Not started" },
    r: { state: "off", message: "Not started" },
  };
  private listeners = new Set<Listener>();
  private cache = new SolutionCache();
  private playgroundEnv: Partial<Record<RuntimeLanguage, string>> = {};
  private data = browserDataSource();
  private queue: Record<RuntimeLanguage, Promise<unknown>> = { python: Promise.resolve(), r: Promise.resolve() };

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  getStatus() {
    return this.status;
  }

  private setStatus(lang: RuntimeLanguage, state: RuntimeState, message: string) {
    this.status = { ...this.status, [lang]: { state, message } };
    this.listeners.forEach((l) => l(this.status));
  }

  private client(lang: RuntimeLanguage): EngineAPI {
    let c = this.clients[lang];
    if (!c) {
      const onStatus = (m: string) => this.setStatus(lang, /ready/i.test(m) ? "ready" : "loading", m);
      const onRestart = () => {
        this.cache.clear(lang);
        delete this.playgroundEnv[lang];
        this.labSessions.forEach((s, k) => s.language === lang && this.labSessions.delete(k));
        this.setStatus(lang, "off", "Restarted");
      };
      c = lang === "python" ? new PythonClient(onStatus, onRestart) : new RClient(onStatus, onRestart);
      this.clients[lang] = c;
    }
    return c;
  }

  engines(): Engines {
    return { python: this.client("python"), r: this.client("r") };
  }

  /** Runs tasks for one language one at a time, and tracks busy state. */
  private serial<T>(lang: RuntimeLanguage, task: () => Promise<T>): Promise<T> {
    const run = async () => {
      this.setStatus(lang, "busy", "Running");
      try {
        const r = await task();
        this.setStatus(lang, "ready", "Ready");
        return r;
      } catch (e) {
        if (e instanceof TimeoutError) this.setStatus(lang, "off", e.message);
        else this.setStatus(lang, this.status[lang].state === "busy" ? "ready" : this.status[lang].state, "Ready");
        throw e;
      }
    };
    const p = this.queue[lang].then(run, run);
    this.queue[lang] = p.catch(() => {});
    return p;
  }

  preload(language: RuntimeLanguage, packages: string[]) {
    return this.serial(language, () => this.client(language).preload(packages));
  }

  loadDatasets(language: RuntimeLanguage, names: string[]) {
    return this.serial(language, () => this.client(language).loadDatasets(names));
  }

  /** Starts a runtime ahead of time so the first run is fast. */
  warm(language: RuntimeLanguage, packages: string[] = []) {
    return this.preload(language, packages).catch(() => {});
  }

  /** Runs code in the playground session (or a given environment). Timeouts become error results. */
  async run(
    language: RuntimeLanguage,
    code: string,
    opts: { envId?: string; timeoutMs?: number; packages?: string[]; datasets?: string[] } = {},
  ): Promise<ExecResult> {
    return this.serial(language, async () => {
      const engine = this.client(language);
      await prepare(engine, { packages: opts.packages, datasets: opts.datasets });
      let env = opts.envId;
      if (!env) {
        env = this.playgroundEnv[language];
        if (!env) {
          env = freshEnvId("play");
          await engine.newEnv(env);
          this.playgroundEnv[language] = env;
        }
      }
      try {
        return await engine.exec(env, code, { images: true, timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS });
      } catch (e) {
        return timeoutResult(e);
      }
    });
  }

  /** Clears the playground session of a language. */
  async reset(language: RuntimeLanguage): Promise<void> {
    const env = this.playgroundEnv[language];
    delete this.playgroundEnv[language];
    if (env && this.clients[language]) await this.client(language).dropEnv(env).catch(() => {});
  }

  /** Hard restart: kills the runtime. */
  restart(language: RuntimeLanguage) {
    (this.clients[language] as PythonClient | RClient | undefined)?.restart();
  }

  /** Grades any code-graded item: write, fix, recreate_chart, parsons, translate, sql. */
  async runWithChecks(item: ItemT, userCode: string): Promise<GradeResult> {
    const timeoutMs = (("timeout_s" in item && item.timeout_s) || DEFAULT_TIMEOUT_MS / 1000) * 1000;
    try {
      switch (item.type) {
        case "write":
        case "fix":
        case "recreate_chart":
          return await this.serial(item.language as RuntimeLanguage, () =>
            gradeCode(this.engines(), item, userCode, { cache: this.cache, images: true, timeoutMs }),
          );
        case "parsons":
          return await this.serial(item.language as RuntimeLanguage, () =>
            gradeCode(
              this.engines(),
              { ...item, solution: item.lines.join("\n"), checks: item.checks },
              userCode,
              { cache: this.cache, images: true, timeoutMs },
            ),
          );
        case "translate": {
          const manifest = await this.data.manifest();
          const tables = sqlTables(manifest, item.datasets);
          const langs = new Set([item.from, item.to].map((l) => (l === "sql" ? "python" : l)) as RuntimeLanguage[]);
          const task = () => gradeTranslate(this.engines(), item, userCode, { timeoutMs, tables });
          // Translate items touch two runtimes; hold both queues.
          if (langs.size === 2) return await this.serial("r", () => this.serial("python", task));
          return await this.serial([...langs][0], task);
        }
        case "sql": {
          const manifest = await this.data.manifest();
          return await this.serial("python", () =>
            gradeSql(this.engines(), item, userCode, sqlTables(manifest, item.schema_datasets)),
          );
        }
        default:
          throw new Error(`Items of type ${item.type} are not graded by running code.`);
      }
    } catch (e) {
      if (e instanceof TimeoutError) {
        return { passed: false, checks: [{ name: "Runs within the time limit", passed: false, message: e.message }], run: timeoutResult(e) };
      }
      throw e;
    }
  }

  /** Runs a SQL query against the tables of some datasets (SQL playground and SQL items). */
  async runSql(query: string, datasets: string[]): Promise<ExecResult> {
    const manifest = await this.data.manifest();
    return this.serial("python", async () => {
      const engine = this.client("python");
      await prepare(engine, { packages: ["pandas", "duckdb"], datasets });
      const env = freshEnvId("sqlplay");
      await engine.newEnv(env);
      const r = await engine.sql!(env, query, sqlTables(manifest, datasets));
      await engine.dropEnv(env);
      return r;
    });
  }

  /** Runs code in a fresh environment without grading (Run button of an exercise). */
  async runFresh(item: { language: RuntimeLanguage; packages?: string[]; datasets?: string[]; setup?: string }, code: string, timeoutMs = DEFAULT_TIMEOUT_MS) {
    return this.serial(item.language, async () => {
      const engine = this.client(item.language);
      await prepare(engine, item);
      const env = freshEnvId("try");
      await engine.newEnv(env);
      try {
        if (item.setup?.trim()) await engine.exec(env, item.setup, { images: false, timeoutMs });
        return await engine.exec(env, code, { images: true, timeoutMs });
      } catch (e) {
        return timeoutResult(e);
      } finally {
        await engine.dropEnv(env).catch(() => {});
      }
    });
  }

  /** Head, column types and missing counts of a dataset file. */
  async preview(language: RuntimeLanguage, dataset: string, file: string): Promise<DataPreview> {
    return this.serial(language, async () => {
      const engine = this.client(language) as PythonClient | RClient;
      await engine.loadDatasets([dataset]);
      return engine.preview(`/data/${dataset}/${file}`);
    });
  }

  /* ---------------------------- Labs ---------------------------- */

  private labSessions = new Map<string, LabSession>();

  async labSession(lab: LabT, language: RuntimeLanguage): Promise<LabSession> {
    const key = `${lab.id}:${language}`;
    let s = this.labSessions.get(key);
    if (s) return s;
    const engine = this.client(language);
    await this.serial(language, async () => {
      await prepare(engine, { packages: lab.packages[language], datasets: lab.datasets });
      s = { labId: lab.id, language, userEnv: freshEnvId("lab"), solEnv: freshEnvId("labsol"), solProgress: -1 };
      await engine.newEnv(s.userEnv);
      await engine.newEnv(s.solEnv);
    });
    this.labSessions.set(key, s!);
    return s!;
  }

  async resetLab(lab: LabT, language: RuntimeLanguage) {
    const key = `${lab.id}:${language}`;
    const s = this.labSessions.get(key);
    this.labSessions.delete(key);
    if (s) {
      const engine = this.client(language);
      await engine.dropEnv(s.userEnv).catch(() => {});
      await engine.dropEnv(s.solEnv).catch(() => {});
    }
  }

  async runLab(lab: LabT, language: RuntimeLanguage, code: string): Promise<ExecResult> {
    const s = await this.labSession(lab, language);
    return this.serial(language, async () => {
      try {
        return await this.client(language).exec(s.userEnv, code, { images: true, timeoutMs: LAB_TIMEOUT_MS });
      } catch (e) {
        return timeoutResult(e);
      }
    });
  }

  async gradeLab(lab: LabT, language: RuntimeLanguage, stepIndex: number, code: string): Promise<GradeResult> {
    const s = await this.labSession(lab, language);
    const steps = lab.steps.map((st) => ({
      id: st.id,
      variant: (st.type === "code" ? st.variants[language] : undefined) ?? ({ starter: "", solution: "", checks: [] } as unknown as CodeVariant),
    }));
    // Question steps have empty solutions; they are skipped harmlessly.
    try {
      return await this.serial(language, () => gradeLabStep(this.engines(), s, steps, stepIndex, code, { timeoutMs: LAB_TIMEOUT_MS }));
    } catch (e) {
      if (e instanceof TimeoutError) {
        return { passed: false, checks: [{ name: "Runs within the time limit", passed: false, message: e.message }], run: timeoutResult(e) };
      }
      throw e;
    }
  }

  /** Renders a figure (critique items, recreate targets, gallery). Cached by code. */
  private figureCache = new Map<string, Promise<ExecResult>>();
  renderFigure(language: RuntimeLanguage, code: string, packages: string[] = [], datasets: string[] = []): Promise<ExecResult> {
    const key = `${language}\u0000${code}`;
    let p = this.figureCache.get(key);
    if (!p) {
      p = this.runFresh({ language, packages, datasets }, code, 60_000);
      p.catch(() => this.figureCache.delete(key));
      this.figureCache.set(key, p);
    }
    return p;
  }
}

function timeoutResult(e: unknown): ExecResult {
  if (e instanceof TimeoutError) {
    return { ...emptyResult(), error: { type: "Timeout", message: e.message, line: null }, timedOut: true };
  }
  return { ...emptyResult(), error: { type: "RuntimeError", message: (e as Error)?.message ?? String(e), line: null } };
}

export const runner = new Runner();
export type { Runner };
