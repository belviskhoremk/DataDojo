import type { Canonical } from "../grading/canonical";
import type { CustomResult, DataPreview, DataSource, EngineAPI, ExecResult, PlotSpec } from "./protocol";

/** The subset of the Pyodide API the engine uses. */
export interface PyodideLike {
  runPython(code: string): unknown;
  runPythonAsync(code: string): Promise<unknown>;
  loadPackage(names: string | string[], opts?: { messageCallback?: (m: string) => void; errorCallback?: (m: string) => void }): Promise<unknown>;
  loadPackagesFromImports(code: string, opts?: { messageCallback?: (m: string) => void; errorCallback?: (m: string) => void }): Promise<unknown>;
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: Uint8Array): void;
    analyzePath(path: string): { exists: boolean };
  };
  globals: { get(name: string): unknown; set(name: string, value: unknown): void };
}

/** Packages that are not in the Pyodide distribution and come from PyPI through micropip. */
const MICROPIP = new Set(["seaborn"]);
/** Pip name to Pyodide package name. */
const PYODIDE_NAME: Record<string, string> = { "scikit-learn": "scikit-learn" };

export class PythonEngine implements EngineAPI {
  readonly language = "python" as const;
  private loaded = new Set<string>();
  private datasets = new Set<string>();

  constructor(
    private py: PyodideLike,
    private data: DataSource,
    private onStatus: (msg: string) => void = () => {},
  ) {}

  /** Installs the harness. Call once after loadPyodide. */
  async setup(harnessSource: string): Promise<void> {
    this.py.FS.mkdirTree("/home/pyodide/dojo");
    this.py.FS.writeFile("/home/pyodide/dojo/dojo_checks.py", new TextEncoder().encode(harnessSource));
    this.py.runPython(
      "import sys, os\nos.environ['MPLBACKEND']='Agg'\nif '/home/pyodide/dojo' not in sys.path: sys.path.insert(0, '/home/pyodide/dojo')\nimport dojo_checks as _dojo",
    );
  }

  private call(fn: string, ...args: (string | boolean)[]): string {
    const lit = args.map((a) => (typeof a === "boolean" ? (a ? "True" : "False") : JSON.stringify(a))).join(", ");
    return String(this.py.runPython(`_dojo.${fn}(${lit})`));
  }

  async preload(packages: string[]): Promise<void> {
    const todo = packages.filter((p) => !this.loaded.has(p));
    if (!todo.length) return;
    const fromDist = todo.filter((p) => !MICROPIP.has(p)).map((p) => PYODIDE_NAME[p] ?? p);
    const fromPip = todo.filter((p) => MICROPIP.has(p));
    if (fromDist.length || fromPip.length) {
      this.onStatus(`Loading ${todo.join(", ")}`);
      // Dependencies of micropip packages are loaded from the distribution first.
      const base = [...fromDist, ...(fromPip.length ? ["micropip", "pandas", "matplotlib", "scipy"] : [])];
      await this.py.loadPackage(base, { messageCallback: () => {}, errorCallback: (m) => this.onStatus(m) });
      for (const p of fromPip) {
        await this.py.runPythonAsync(`import micropip\nawait micropip.install(${JSON.stringify(p)})`);
      }
    }
    if (todo.includes("matplotlib")) this.py.runPython("import matplotlib\nmatplotlib.use('Agg')");
    todo.forEach((p) => this.loaded.add(p));
  }

  async loadDatasets(names: string[]): Promise<void> {
    const todo = names.filter((n) => !this.datasets.has(n));
    if (!todo.length) return;
    const manifest = await this.data.manifest();
    for (const name of todo) {
      const entry = manifest.datasets.find((d) => d.name === name);
      if (!entry) throw new Error(`Dataset "${name}" is not in the data manifest.`);
      this.py.FS.mkdirTree(`/data/${name}`);
      for (const f of entry.files) {
        const bytes = await this.data.read(`${name}/${f.path}`);
        const target = `/data/${name}/${f.path}`;
        this.py.FS.mkdirTree(target.slice(0, target.lastIndexOf("/")));
        this.py.FS.writeFile(target, bytes);
      }
      this.datasets.add(name);
    }
  }

  async newEnv(id: string): Promise<void> {
    this.call("new_env", id);
  }

  async dropEnv(id: string): Promise<void> {
    this.call("drop_env", id);
  }

  async exec(envId: string, code: string, opts: { images?: boolean } = {}): Promise<ExecResult> {
    const t0 = performance.now();
    try {
      await this.py.loadPackagesFromImports(code, { messageCallback: () => {} });
    } catch {
      // Unknown imports surface as ImportError when the code runs.
    }
    if (/\bmatplotlib\b|\bseaborn\b|\bplt\./.test(code)) this.py.runPython("import matplotlib\nmatplotlib.use('Agg')");
    const raw = JSON.parse(this.call("run", envId, code, opts.images ?? true));
    return {
      stdout: raw.stdout,
      stderr: raw.stderr,
      error: raw.error,
      images: (raw.images as string[]).map((b) => `data:image/png;base64,${b}`),
      tables: raw.tables,
      plotSpecs: raw.plot_specs,
      durationMs: performance.now() - t0,
    };
  }

  async serialize(envId: string, names: string[]): Promise<Record<string, Canonical>> {
    // The serializer normalises values with numpy and pandas.
    await this.preload(["numpy", "pandas"]);
    return JSON.parse(this.call("serialize", envId, JSON.stringify(names)));
  }

  async plotSpecs(envId: string): Promise<PlotSpec[]> {
    return JSON.parse(this.call("plot_specs", envId));
  }

  async custom(userEnvId: string, solEnvId: string, code: string, userCode: string): Promise<CustomResult> {
    return JSON.parse(this.call("custom", userEnvId, solEnvId, code, userCode));
  }

  async sql(envId: string, query: string, tables: Record<string, string>): Promise<ExecResult> {
    const t0 = performance.now();
    await this.preload(["pandas", "duckdb"]);
    const raw = JSON.parse(this.call("sql", envId, query, JSON.stringify(tables)));
    return { ...raw, images: [], plotSpecs: [], durationMs: performance.now() - t0 };
  }

  async envNames(envId: string): Promise<string[]> {
    return JSON.parse(this.call("env_names", envId));
  }

  async preview(path: string): Promise<DataPreview> {
    await this.preload(["pandas"]);
    return JSON.parse(this.call("preview", path));
  }
}
