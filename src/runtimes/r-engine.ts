import type { WebR } from "webr";
import type { Canonical } from "../grading/canonical";
import type { CustomResult, DataPreview, DataSource, EngineAPI, ExecResult, PlotSpec } from "./protocol";

type ImageToDataUrl = (img: unknown) => Promise<string>;

/** Packages always installed, because the harness needs them. */
const HARNESS_PACKAGES = ["jsonlite", "rlang"];

/**
 * R engine on top of a webR instance. webR already runs R in its own worker;
 * this class is the client side and works in the browser and in Node.
 */
export class REngine implements EngineAPI {
  readonly language = "r" as const;
  private installed = new Set<string>();
  private datasets = new Set<string>();

  constructor(
    private webR: WebR,
    private data: DataSource,
    private opts: { graphics: boolean; imageToDataUrl?: ImageToDataUrl; onStatus?: (m: string) => void },
  ) {}

  async setup(harnessSource: string): Promise<void> {
    await this.installPackages(HARNESS_PACKAGES);
    await this.webR.FS.mkdir("/home/web_user/dojo").catch(() => {});
    await this.webR.FS.writeFile("/home/web_user/dojo/dojo_checks.R", new TextEncoder().encode(harnessSource));
    await this.webR.evalRVoid(`
      source("/home/web_user/dojo/dojo_checks.R")
      options(warn = 1, width = 90, dplyr.summarise.inform = FALSE, readr.show_col_types = FALSE,
              readr.show_progress = FALSE, cli.num_colors = 1, crayon.enabled = FALSE, pillar.bold = FALSE)
      .dojo$print_plots <- ${this.opts.graphics ? "TRUE" : "FALSE"}
    `);
    if (!this.opts.graphics) {
      await this.webR.evalRVoid(`options(device = function(...) grDevices::pdf(NULL))`);
    }
  }

  private async installPackages(pkgs: string[]): Promise<void> {
    const todo = pkgs.filter((p) => !this.installed.has(p));
    if (!todo.length) return;
    this.opts.onStatus?.(`Installing R packages: ${todo.join(", ")}`);
    await this.webR.installPackages(todo, { quiet: true });
    todo.forEach((p) => this.installed.add(p));
  }

  async preload(packages: string[]): Promise<void> {
    await this.installPackages(packages);
  }

  async loadDatasets(names: string[]): Promise<void> {
    const todo = names.filter((n) => !this.datasets.has(n));
    if (!todo.length) return;
    const manifest = await this.data.manifest();
    await this.webR.FS.mkdir("/data").catch(() => {});
    for (const name of todo) {
      const entry = manifest.datasets.find((d) => d.name === name);
      if (!entry) throw new Error(`Dataset "${name}" is not in the data manifest.`);
      await this.webR.FS.mkdir(`/data/${name}`).catch(() => {});
      for (const f of entry.files) {
        const bytes = await this.data.read(`${name}/${f.path}`);
        const parts = f.path.split("/");
        let dir = `/data/${name}`;
        for (const part of parts.slice(0, -1)) {
          dir += `/${part}`;
          await this.webR.FS.mkdir(dir).catch(() => {});
        }
        await this.webR.FS.writeFile(`/data/${name}/${f.path}`, bytes);
      }
      this.datasets.add(name);
    }
  }

  async newEnv(id: string): Promise<void> {
    await this.webR.evalRVoid(`.dojo_new_env(${JSON.stringify(id)})`);
  }

  async dropEnv(id: string): Promise<void> {
    await this.webR.evalRVoid(`.dojo_drop_env(${JSON.stringify(id)})`);
  }

  /** Installs packages named in library() or pkg:: calls so learners need no install step. */
  private async autoInstall(code: string): Promise<void> {
    const names = new Set<string>();
    for (const m of code.matchAll(/(?:library|require|requireNamespace)\(\s*["']?([A-Za-z][\w.]*)["']?/g)) names.add(m[1]);
    for (const m of code.matchAll(/\b([A-Za-z][\w.]*):::?/g)) names.add(m[1]);
    const base = new Set(["base", "stats", "utils", "graphics", "grDevices", "methods", "datasets", "tools", "grid", "parallel", "splines"]);
    const todo = [...names].filter((n) => !base.has(n));
    if (todo.length) {
      try {
        await this.installPackages(todo);
      } catch {
        // Missing packages surface as R errors when the code runs.
      }
    }
  }

  async exec(envId: string, code: string, opts: { images?: boolean } = {}): Promise<ExecResult> {
    const t0 = performance.now();
    await this.autoInstall(code);
    const shelter = await new this.webR.Shelter();
    try {
      await this.webR.objs.globalEnv.bind(".dojo_code", code);
      const wantImages = this.opts.graphics && (opts.images ?? true);
      const cap = await shelter.captureR(`.dojo_run(.dojo_code, ${JSON.stringify(envId)})`, {
        captureStreams: true,
        captureConditions: true,
        withAutoprint: false,
        captureGraphics: wantImages ? { width: 672, height: 432, bg: "white" } : false,
      } as never);
      let stdout = "";
      let stderr = "";
      for (const o of cap.output as { type: string; data: unknown }[]) {
        if (o.type === "stdout") stdout += `${o.data}\n`;
        else if (o.type === "stderr") stderr += `${o.data}\n`;
        else if (o.type === "message" || o.type === "warning") {
          const cond = o.data as { get(n: string): Promise<{ toString(): Promise<string> }> };
          const msg = await (await cond.get("message")).toString();
          stderr += o.type === "warning" ? `Warning: ${msg}\n` : msg.endsWith("\n") ? msg : `${msg}\n`;
        }
      }
      const json = await (cap.result as unknown as { toString(): Promise<string> }).toString();
      const res = JSON.parse(json) as { error: ExecResult["error"]; tables: ExecResult["tables"] };
      const images: string[] = [];
      if (wantImages && this.opts.imageToDataUrl) {
        for (const img of cap.images as unknown[]) images.push(await this.opts.imageToDataUrl(img));
      }
      const plotSpecs = await this.plotSpecs(envId);
      return {
        stdout,
        stderr,
        error: res.error ?? null,
        images,
        tables: (res.tables ?? []).map(normalizeTable),
        plotSpecs,
        durationMs: performance.now() - t0,
      };
    } finally {
      await shelter.purge();
    }
  }

  private async evalString(code: string): Promise<string> {
    return this.webR.evalRString(code);
  }

  async serialize(envId: string, names: string[]): Promise<Record<string, Canonical>> {
    await this.webR.objs.globalEnv.bind(".dojo_names", JSON.stringify(names));
    return JSON.parse(await this.evalString(`.dojo_serialize(${JSON.stringify(envId)}, .dojo_names)`));
  }

  async plotSpecs(envId: string, object = ""): Promise<PlotSpec[]> {
    const specs = JSON.parse(await this.evalString(`.dojo_plot_specs(${JSON.stringify(envId)}, ${JSON.stringify(object)})`));
    return (specs as PlotSpec[]).map(normalizeSpec);
  }

  async custom(userEnvId: string, solEnvId: string, code: string, userCode: string): Promise<CustomResult> {
    await this.webR.objs.globalEnv.bind(".dojo_check_code", code);
    await this.webR.objs.globalEnv.bind(".dojo_user_code", userCode);
    return JSON.parse(
      await this.evalString(`.dojo_custom(${JSON.stringify(userEnvId)}, ${JSON.stringify(solEnvId)}, .dojo_check_code, .dojo_user_code)`),
    );
  }

  async envNames(envId: string): Promise<string[]> {
    const s = await this.evalString(
      `jsonlite::toJSON(I(sort(ls(.dojo_get_env(${JSON.stringify(envId)})))))`,
    );
    return JSON.parse(s);
  }

  async preview(path: string): Promise<DataPreview> {
    await this.installPackages(["readr"]);
    await this.webR.objs.globalEnv.bind(".dojo_path", path);
    const s = await this.evalString(`local({
      df <- readr::read_csv(.dojo_path, show_col_types = FALSE, progress = FALSE)
      cols <- lapply(names(df), function(n) list(name = n, dtype = class(df[[n]])[1], missing = sum(is.na(df[[n]]))))
      .dojo_json(list(table = .dojo_table(df), columns = cols))
    })`);
    const p = JSON.parse(s);
    return { table: normalizeTable(p.table), columns: p.columns };
  }
}

function asArray<T>(x: T | T[] | null | undefined): T[] {
  if (x == null) return [];
  return Array.isArray(x) ? x : [x];
}

function normalizeTable(t: { columns: string[]; dtypes: string[]; rows: string[][]; nrow: number; ncol: number }) {
  return { ...t, columns: asArray(t.columns), dtypes: asArray(t.dtypes), rows: asArray(t.rows).map((r) => asArray(r)) };
}

function normalizeSpec(s: PlotSpec): PlotSpec {
  const obj = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, string>) : {});
  return {
    ...s,
    facets: asArray(s.facets),
    labels: obj(s.labels),
    scales: obj(s.scales),
    layers: asArray(s.layers).map((l) => ({ ...l, aliases: asArray(l.aliases), aes: obj(l.aes) })),
  };
}
