import type { EngineAPI } from "../../src/runtimes/protocol";
import fs from "node:fs";
import path from "node:path";
import { loadPyodide } from "pyodide";
import { WebR } from "webr";
import { PythonEngine, type PyodideLike } from "../../src/runtimes/python-engine";
import { REngine } from "../../src/runtimes/r-engine";
import type { DataSource } from "../../src/runtimes/protocol";

const ROOT = path.resolve(import.meta.dirname, "../..");

export function nodeDataSource(dataDir = path.join(ROOT, "public/data")): DataSource {
  return {
    async manifest() {
      const p = path.join(dataDir, "manifest.json");
      return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : { datasets: [] };
    },
    async read(rel: string) {
      return new Uint8Array(fs.readFileSync(path.join(dataDir, rel)));
    },
  };
}

export async function createNodePython(data = nodeDataSource()): Promise<PythonEngine> {
  const py = (await loadPyodide({ stdout: () => {}, stderr: () => {} })) as unknown as PyodideLike;
  const engine = new PythonEngine(py, data);
  await engine.setup(fs.readFileSync(path.join(ROOT, "src/grading/python/dojo_checks.py"), "utf8"));
  return engine;
}

export async function createNodeR(data = nodeDataSource()): Promise<{ engine: REngine; webR: WebR }> {
  const webR = new WebR({ interactive: false });
  await webR.init();
  const engine = new REngine(webR, data, { graphics: false });
  await engine.setup(fs.readFileSync(path.join(ROOT, "src/grading/r/dojo_checks.R"), "utf8"));
  return { engine, webR };
}

/** A PyExec (see src/sandboxes/python-sandbox.ts) over a Node Pyodide engine: each call gets a fresh namespace. */
export function nodePyExec(engine: Pick<EngineAPI, "newEnv" | "exec" | "dropEnv">): (code: string) => Promise<{ stdout: string; error: string | null }> {
  let n = 0;
  return async (code: string) => {
    const env = `pysb${n++}`;
    await engine.newEnv(env);
    try {
      const r = await engine.exec(env, code, { images: false });
      return { stdout: r.stdout, error: r.error ? r.error.message : null };
    } finally {
      await engine.dropEnv(env);
    }
  };
}
