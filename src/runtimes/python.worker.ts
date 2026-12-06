/// <reference lib="webworker" />
import { loadPyodide, version } from "pyodide";
import harness from "../grading/python/dojo_checks.py?raw";
import { browserDataSource } from "./browser-data";
import { PythonEngine, type PyodideLike } from "./python-engine";
import type { RpcRequest, RpcResponse } from "./protocol";

const scope = self as unknown as DedicatedWorkerGlobalScope;
const status = (message: string) => scope.postMessage({ id: -1, ok: true, kind: "status", value: message } satisfies RpcResponse);

let enginePromise: Promise<PythonEngine> | null = null;

function engine(): Promise<PythonEngine> {
  enginePromise ??= (async () => {
    status("Starting Python (Pyodide)");
    const py = await loadPyodide({
      indexURL: `https://cdn.jsdelivr.net/pyodide/v${version}/full/`,
      stdout: () => {},
      stderr: () => {},
    });
    const e = new PythonEngine(py as unknown as PyodideLike, browserDataSource(), status);
    await e.setup(harness);
    status("Python ready");
    return e;
  })();
  return enginePromise;
}

scope.onmessage = async (ev: MessageEvent<RpcRequest>) => {
  const { id, method, args } = ev.data;
  try {
    const e = await engine();
    const fn = (e as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[method];
    if (typeof fn !== "function") throw new Error(`Unknown method ${method}`);
    const value = await fn.apply(e, args);
    scope.postMessage({ id, ok: true, value, kind: "result" } satisfies RpcResponse);
  } catch (err) {
    scope.postMessage({ id, ok: false, error: (err as Error).message ?? String(err), kind: "result" } satisfies RpcResponse);
  }
};
