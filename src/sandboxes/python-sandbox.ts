/** Shared plumbing of the Python sandboxes (MapReduce, Pregel): run a framework plus learner code in Pyodide. */

/** Runs Python code in a fresh namespace and returns what it printed. Browser: the runner; Node: the engine. */
export type PyExec = (code: string) => Promise<{ stdout: string; error: string | null }>;

const MARKER = "__DOJO_RESULT__";

/** Builds a script that defines the framework, then calls main(user_code, fixture). */
export function buildScript(framework: string, userCode: string, fixture: unknown): string {
  return `${framework}\n\nmain(${JSON.stringify(userCode)}, __import__("json").loads(${JSON.stringify(JSON.stringify(fixture))}))\n`;
}

export interface PyOutcome<T> {
  result: (T & { ok: true }) | { ok: false; error: string };
  /** What the learner's code printed (without the result line). */
  printed: string;
}

export async function runPython<T>(exec: PyExec, framework: string, userCode: string, fixture: unknown): Promise<PyOutcome<T>> {
  const r = await exec(buildScript(framework, userCode, fixture));
  const i = r.stdout.lastIndexOf(MARKER);
  if (i < 0) return { result: { ok: false, error: r.error ?? "The run produced no result." }, printed: r.stdout };
  const printed = r.stdout.slice(0, i).replace(/\n$/, "");
  try {
    return { result: JSON.parse(r.stdout.slice(i + MARKER.length).trim().split("\n")[0]), printed };
  } catch {
    return { result: { ok: false, error: "Could not read the simulator's result." }, printed };
  }
}
