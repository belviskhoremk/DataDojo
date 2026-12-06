import type { SqlRunResult, TableInfo } from "./engine";

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

/** Browser client for the PGlite worker. The worker is created on first use and restarted after a timeout. */
class SqlClient {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();

  private get w(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL("./sql.worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; value?: unknown; error?: string }>) => {
        const p = this.pending.get(ev.data.id);
        if (!p) return;
        this.pending.delete(ev.data.id);
        if (ev.data.ok) p.resolve(ev.data.value);
        else p.reject(new Error(ev.data.error));
      };
    }
    return this.worker;
  }

  private call<T>(method: "run" | "schema", args: unknown[], timeoutMs = 30_000): Promise<T> {
    const id = ++this.seq;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.worker?.terminate();
        this.worker = null;
        for (const p of this.pending.values()) p.reject(new Error("The SQL engine was restarted."));
        this.pending.clear();
        reject(new Error(`The query did not finish within ${Math.round(timeoutMs / 1000)} s; the SQL engine was restarted.`));
      }, timeoutMs);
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
      this.w.postMessage({ id, method, args });
    });
  }

  run(fixture: string, sql: string, verify: string[] = []): Promise<SqlRunResult> {
    return this.call("run", [fixture, sql, verify, 10_000]);
  }

  schema(fixture: string): Promise<TableInfo[]> {
    return this.call("schema", [fixture], 60_000);
  }

  /** Starts the worker and loads a fixture ahead of time. */
  warm(fixture: string) {
    this.schema(fixture).catch(() => undefined);
  }
}

export const sqlClient = new SqlClient();
