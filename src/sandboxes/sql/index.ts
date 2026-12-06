import type { Sandbox, SandboxCheck, DbItem } from "../types";
import type { SqlRunResult, TableInfo } from "./engine";
import { gradeSql, verifyStatements, type SqlCheck } from "./grade";

/** Runs SQL against a fixture: the PGlite engine in Node, or the worker client in the browser. */
export interface SqlExecutor {
  run(fixture: string, sql: string, verify?: string[]): Promise<SqlRunResult>;
  schema(fixture: string): Promise<TableInfo[]>;
}

const DEFAULT_CHECKS: SqlCheck[] = [{ kind: "sql_result" }];

/** PostgreSQL sandbox. Every run starts from a fresh copy of the fixture. */
export class SqlSandbox implements Sandbox<string, string, SqlRunResult, { tables: TableInfo[] }> {
  private fixture = "";
  private tables: TableInfo[] = [];
  private solutions = new Map<string, Promise<SqlRunResult>>();

  constructor(private exec: SqlExecutor) {}

  async load(fixture: string) {
    this.fixture = fixture;
    this.tables = await this.exec.schema(fixture);
  }

  run(sql: string): Promise<SqlRunResult> {
    return this.exec.run(this.fixture, sql);
  }

  state() {
    return { tables: this.tables };
  }

  /** The user's run is returned too, so callers can show the result next to the checks. */
  async gradeWithRun(item: DbItem, sql: string): Promise<{ checks: SandboxCheck[]; run: SqlRunResult }> {
    const checks = (item.checks.length ? item.checks : DEFAULT_CHECKS) as SqlCheck[];
    const verify = verifyStatements(checks);
    // Reference runs are deterministic: run each item's solution once per fixture.
    const key = `${item.id}\u0000${this.fixture}`;
    let sol = this.solutions.get(key);
    if (!sol) {
      sol = this.exec.run(this.fixture, item.solution_sql ?? "", verify);
      this.solutions.set(key, sol);
      sol.catch(() => this.solutions.delete(key));
    }
    const [user, solution] = await Promise.all([this.exec.run(this.fixture, sql, verify), sol]);
    if (solution.error) throw new Error(`The reference solution fails (content error): ${solution.error.message}`);
    return { checks: gradeSql(checks, user, solution, sql, item.solution_sql ?? ""), run: user };
  }

  async grade(item: DbItem, sql: string): Promise<SandboxCheck[]> {
    return (await this.gradeWithRun(item, sql)).checks;
  }
}
