import { SqlEngine } from "./engine";
import type { SqlExecutor } from "./index";

/** SqlExecutor backed by an in-process PGlite engine (Node: validator and tests). */
export function nodeSqlExecutor(engine = new SqlEngine()): SqlExecutor & { close(): Promise<void> } {
  return {
    run: (fixture, sql, verify = []) => engine.run(fixture, sql, verify),
    schema: (fixture) => engine.schema(fixture),
    close: () => engine.close(),
  };
}
