/**
 * PostgreSQL in WebAssembly (PGlite). Each fixture is loaded once into a base database; every run works
 * on a clone, so learners can create, drop and roll back freely without affecting the next run.
 * Used by the browser worker and directly by the Node validator.
 */
import { PGlite } from "@electric-sql/pglite";

export type Cell = number | string | boolean | null;

export interface StatementResult {
  columns: { name: string; type: string }[];
  rows: Cell[][];
  affectedRows?: number;
}

export interface SqlError {
  message: string;
  /** 1-based character position in the submitted SQL, when PostgreSQL reports one. */
  position?: number;
  hint?: string;
}

export type VerifyResult = { ok: true; result: StatementResult } | { ok: false; error: SqlError };

export interface SqlRunResult {
  statements: StatementResult[];
  error: SqlError | null;
  verify: VerifyResult[];
  durationMs: number;
}

export interface TableInfo {
  name: string;
  columns: { name: string; type: string; nullable: boolean }[];
  rows: number;
}

// PostgreSQL type OIDs to canonical type names.
const TYPES: Record<number, string> = {
  16: "bool",
  20: "int",
  21: "int",
  23: "int",
  700: "float",
  701: "float",
  1700: "float",
  1082: "date",
  1114: "datetime",
  1184: "datetime",
  25: "str",
  1042: "str",
  1043: "str",
  19: "str",
};

function cell(v: unknown, type: string): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return type === "date" ? v.toISOString().slice(0, 10) : v.toISOString().replace(".000Z", "Z");
  if (typeof v === "bigint") return Number(v);
  if (type === "float" && typeof v === "string") return Number(v);
  if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") return v;
  return JSON.stringify(v);
}

type PgResult = { fields: { name: string; dataTypeID: number }[]; rows: unknown[]; affectedRows?: number };

function toResult(r: PgResult): StatementResult {
  const columns = r.fields.map((f) => ({ name: f.name, type: TYPES[f.dataTypeID] ?? "other" }));
  const rows = (r.rows as unknown[][]).map((row) => row.map((v, i) => cell(v, columns[i].type)));
  return { columns, rows, affectedRows: r.affectedRows };
}

function toError(e: unknown): SqlError {
  const err = e as { message?: string; position?: string; hint?: string };
  return { message: err.message ?? String(e), position: err.position ? Number(err.position) : undefined, hint: err.hint };
}

export class SqlEngine {
  private bases = new Map<string, Promise<PGlite>>();

  private base(fixture: string): Promise<PGlite> {
    let p = this.bases.get(fixture);
    if (!p) {
      p = (async () => {
        const db = await PGlite.create();
        if (fixture.trim()) await db.exec(fixture);
        return db;
      })();
      p.catch(() => this.bases.delete(fixture));
      this.bases.set(fixture, p);
    }
    return p;
  }

  /** Runs `sql` on a fresh copy of the fixture, then each verification statement. */
  async run(fixture: string, sql: string, verify: string[] = [], timeoutMs = 10_000): Promise<SqlRunResult> {
    const t0 = performance.now();
    const base = await this.base(fixture);
    const db = await base.clone();
    try {
      await db.exec(`SET statement_timeout = ${Math.round(timeoutMs)}`);
      let statements: StatementResult[] = [];
      let error: SqlError | null = null;
      try {
        const res = (await db.exec(sql, { rowMode: "array" })) as unknown as PgResult[];
        statements = res.map(toResult);
      } catch (e) {
        error = toError(e);
      }
      const out: VerifyResult[] = [];
      for (const v of verify) {
        try {
          // An aborted transaction would make every check fail with the same message; end it first.
          await db.exec("ROLLBACK").catch(() => undefined);
          const res = (await db.exec(v, { rowMode: "array" })) as unknown as PgResult[];
          const last = res.filter((r) => r.fields.length).pop() ?? res[res.length - 1];
          out.push({ ok: true, result: last ? toResult(last) : { columns: [], rows: [] } });
        } catch (e) {
          out.push({ ok: false, error: toError(e) });
        }
      }
      return { statements, error, verify: out, durationMs: Math.round(performance.now() - t0) };
    } finally {
      await db.close();
    }
  }

  /** Tables of the fixture with columns and row counts, for the schema panel. */
  async schema(fixture: string): Promise<TableInfo[]> {
    const db = await this.base(fixture);
    const cols = await db.query<{ table_name: string; column_name: string; data_type: string; is_nullable: string }>(
      `SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
       WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`,
    );
    const tables = new Map<string, TableInfo>();
    for (const c of cols.rows) {
      const t = tables.get(c.table_name) ?? { name: c.table_name, columns: [], rows: 0 };
      t.columns.push({ name: c.column_name, type: c.data_type, nullable: c.is_nullable === "YES" });
      tables.set(c.table_name, t);
    }
    for (const t of tables.values()) {
      const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${t.name}"`);
      t.rows = r.rows[0]?.n ?? 0;
    }
    return [...tables.values()];
  }

  async close() {
    for (const p of this.bases.values()) await (await p).close();
    this.bases.clear();
  }
}
