/** Browser instances of the Python sandboxes: Pyodide through the shared runner, frameworks bundled as text. */
import { runner } from "../runtimes/runner";
import mrFramework from "./mapreduce/framework.py?raw";
import { MapReduceSandbox } from "./mapreduce";
import pregelFramework from "./pregel/framework.py?raw";
import { PregelSandbox } from "./pregel";
import type { PyExec } from "./python-sandbox";

const PY_TIMEOUT_MS = 30_000;

export const browserPyExec: PyExec = async (code) => {
  const r = await runner.runFresh({ language: "python", packages: [], datasets: [] }, code, PY_TIMEOUT_MS);
  return { stdout: r.stdout, error: r.error ? r.error.message : null };
};

export const mapreduceSandbox = new MapReduceSandbox(browserPyExec, mrFramework);
export const pregelSandbox = new PregelSandbox(browserPyExec, pregelFramework);
