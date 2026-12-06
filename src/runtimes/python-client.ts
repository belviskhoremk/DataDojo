import type { Canonical } from "../grading/canonical";
import {
  TimeoutError,
  type CustomResult,
  type DataPreview,
  type EngineAPI,
  type ExecResult,
  type PlotSpec,
  type RpcRequest,
  type RpcResponse,
} from "./protocol";

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

/** Main-thread proxy for the Pyodide worker. Restarts the worker on timeout. */
export class PythonClient implements EngineAPI {
  readonly language = "python" as const;
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();

  constructor(
    private onStatus: (m: string) => void,
    private onRestart: () => void,
  ) {}

  private ensure(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL("./python.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (ev: MessageEvent<RpcResponse>) => {
      const msg = ev.data;
      if (msg.kind === "status") {
        this.onStatus(String(msg.value));
        return;
      }
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      if (msg.ok) p.resolve(msg.value);
      else p.reject(new Error(msg.error));
    };
    w.onerror = (e) => {
      for (const p of this.pending.values()) p.reject(new Error(e.message || "The Python worker crashed."));
      this.pending.clear();
    };
    this.worker = w;
    return w;
  }

  /** Terminates the worker. The next call starts a fresh one. */
  restart(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const p of this.pending.values()) p.reject(new Error("The Python runtime was restarted."));
    this.pending.clear();
    this.onRestart();
  }

  private call<T>(method: string, args: unknown[], timeoutMs?: number): Promise<T> {
    const w = this.ensure();
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v as T);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      if (timeoutMs) {
        timer = setTimeout(() => {
          this.pending.delete(id);
          reject(new TimeoutError(Math.round(timeoutMs / 1000)));
          this.restart();
        }, timeoutMs);
      }
      w.postMessage({ id, method, args } satisfies RpcRequest);
    });
  }

  preload(packages: string[]) {
    return this.call<void>("preload", [packages]);
  }
  loadDatasets(names: string[]) {
    return this.call<void>("loadDatasets", [names]);
  }
  newEnv(id: string) {
    return this.call<void>("newEnv", [id]);
  }
  dropEnv(id: string) {
    return this.call<void>("dropEnv", [id]);
  }
  exec(envId: string, code: string, opts: { images?: boolean; timeoutMs?: number } = {}) {
    return this.call<ExecResult>("exec", [envId, code, { images: opts.images }], opts.timeoutMs);
  }
  serialize(envId: string, names: string[]) {
    return this.call<Record<string, Canonical>>("serialize", [envId, names]);
  }
  plotSpecs(envId: string) {
    return this.call<PlotSpec[]>("plotSpecs", [envId]);
  }
  custom(u: string, s: string, code: string, userCode: string) {
    return this.call<CustomResult>("custom", [u, s, code, userCode]);
  }
  sql(envId: string, query: string, tables: Record<string, string>) {
    return this.call<ExecResult>("sql", [envId, query, tables], 30000);
  }
  envNames(envId: string) {
    return this.call<string[]>("envNames", [envId]);
  }
  preview(path: string) {
    return this.call<DataPreview>("preview", [path]);
  }
}
