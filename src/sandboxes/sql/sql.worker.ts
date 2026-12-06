/// <reference lib="webworker" />
import { SqlEngine } from "./engine";

const engine = new SqlEngine();
const scope = self as unknown as DedicatedWorkerGlobalScope;

type Req = { id: number; method: "run" | "schema"; args: unknown[] };

scope.onmessage = async (ev: MessageEvent<Req>) => {
  const { id, method, args } = ev.data;
  try {
    const value =
      method === "run"
        ? await engine.run(args[0] as string, args[1] as string, args[2] as string[], args[3] as number)
        : await engine.schema(args[0] as string);
    scope.postMessage({ id, ok: true, value });
  } catch (e) {
    scope.postMessage({ id, ok: false, error: (e as Error).message ?? String(e) });
  }
};
