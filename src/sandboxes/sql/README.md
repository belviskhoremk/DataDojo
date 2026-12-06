# SQL sandbox

PostgreSQL compiled to WebAssembly ([PGlite](https://pglite.dev), Apache-2.0), run in a Web Worker in the
browser (`sql.worker.ts`, `client.ts`) and in-process in Node (`engine.ts`, `node-executor.ts`).

- Each fixture (a SQL script under `content/db/fixtures/sql/`) is loaded once into a base database; every run
  works on a clone, so DDL, DML and transactions never leak into the next run.
- A run executes the learner's script (simple query protocol: without an explicit BEGIN, the script is one
  implicit transaction and the first error stops it), then the checks' verification statements, each after a
  ROLLBACK so an aborted transaction cannot hide the state.
- Checks (`grade.ts`): `sql_result` (last result, or the result of a verification `query`, compared with the
  solution's; row order ignored unless the solution's outer query has ORDER BY), `sql_error` and `sql_ok`
  (a statement that must fail or succeed against the learner's schema), `code_uses`, `code_avoids`.
- Result values are mapped to canonical types: integers, numeric as numbers, dates as `YYYY-MM-DD`.

Not supported: concurrent sessions (isolation levels are taught with concept items), extensions not bundled
with PGlite, Oracle syntax (items carry a `dialect_note`), DuckDB-specific SQL (the data-science SQL items use
DuckDB in Pyodide instead). Statement timeout: 10 s; the browser worker is restarted after 30 s.
