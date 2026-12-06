import { compareCanonical, type Canonical, type Dtype } from "../../grading/canonical";
import type { CompareOptions } from "../../content/schemas";
import type { SqlRunResult, StatementResult } from "./engine";

export interface SqlCheckResult {
  name: string;
  passed: boolean;
  message: string;
}

export type SqlCheck =
  | { kind: "sql_result"; query?: string; options?: CompareOptions; label?: string }
  | { kind: "sql_error"; statement: string; message?: string; label?: string }
  | { kind: "sql_ok"; statement: string; message?: string; label?: string }
  | { kind: "code_uses"; pattern: string; message: string; label?: string }
  | { kind: "code_avoids"; pattern: string; message: string; label?: string };

const DTYPES = new Set<Dtype>(["int", "float", "bool", "str", "date", "datetime"]);

export function toCanonical(r: StatementResult): Canonical {
  return {
    type: "dataframe",
    nrow: r.rows.length,
    columns: r.columns.map((c, j) => ({
      name: c.name,
      dtype: (DTYPES.has(c.type as Dtype) ? c.type : "other") as Dtype,
      values: r.rows.map((row) => row[j]),
    })),
  };
}

/** The result shown and graded for a script: the last statement that returned columns. */
export function lastResult(run: SqlRunResult): StatementResult | null {
  return run.statements.filter((s) => s.columns.length).pop() ?? null;
}

/** True when the outermost query orders its rows. */
export function hasOrderBy(sql: string): boolean {
  const s = sql.replace(/'[^']*'/g, "''").replace(/--.*$/gm, "");
  const statements = s.split(";").map((x) => x.trim()).filter(Boolean);
  const last = statements[statements.length - 1] ?? "";
  let depth = 0;
  for (let i = 0; i < last.length; i++) {
    if (last[i] === "(") depth++;
    else if (last[i] === ")") depth--;
    else if (depth === 0 && /^order\s+by\b/i.test(last.slice(i))) return true;
  }
  return false;
}

export function stripSqlComments(sql: string): string {
  return sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

function checkName(c: SqlCheck): string {
  if (c.label) return c.label;
  switch (c.kind) {
    case "sql_result":
      return c.query ? "The data end up as expected" : "Query result matches";
    case "sql_error":
      return `Rejected: ${c.statement.trim().slice(0, 60)}`;
    case "sql_ok":
      return `Accepted: ${c.statement.trim().slice(0, 60)}`;
    case "code_uses":
    case "code_avoids":
      return c.kind === "code_uses" ? "Uses the required construct" : "Avoids the construct";
  }
}

/** Verification statements needed by the checks, in order (passed to the engine's `run`). */
export function verifyStatements(checks: SqlCheck[]): string[] {
  return checks.flatMap((c) => (c.kind === "sql_result" && c.query ? [c.query] : c.kind === "sql_error" || c.kind === "sql_ok" ? [c.statement] : []));
}

/**
 * Grades a learner's run against the solution's run. Both runs must have been made with
 * `verifyStatements(checks)`, so verification results line up by index.
 */
export function gradeSql(checks: SqlCheck[], user: SqlRunResult, solution: SqlRunResult, userSql: string, solutionSql: string): SqlCheckResult[] {
  const out: SqlCheckResult[] = [];
  const effective = checks.length ? checks : [{ kind: "sql_result" } as SqlCheck];
  if (user.error) {
    out.push({
      name: "The SQL runs",
      passed: false,
      message: `PostgreSQL reported an error: ${user.error.message}${user.error.hint ? ` (hint: ${user.error.hint})` : ""}`,
    });
  }
  let v = 0;
  for (const c of effective) {
    const name = checkName(c);
    switch (c.kind) {
      case "sql_result": {
        let ur: StatementResult | null;
        let sr: StatementResult | null;
        if (c.query) {
          const uv = user.verify[v];
          const sv = solution.verify[v];
          v++;
          if (!sv?.ok) {
            out.push({ name, passed: false, message: "The verification query failed on the reference solution (content error)." });
            continue;
          }
          if (!uv?.ok) {
            out.push({ name, passed: false, message: `The check query failed after your script: ${uv?.error.message ?? "no result"}` });
            continue;
          }
          ur = uv.result;
          sr = sv.result;
        } else {
          ur = lastResult(user);
          sr = lastResult(solution);
          if (!sr) {
            out.push({ name, passed: false, message: "The reference solution returned no rows to compare (content error)." });
            continue;
          }
          if (!ur) {
            out.push({ name, passed: false, message: user.error ? "Fix the error first." : "Your SQL did not return a result: end with a SELECT." });
            continue;
          }
        }
        const opts: CompareOptions = { ignore_row_order: !hasOrderBy(c.query ?? solutionSql), ...c.options };
        const res = compareCanonical(toCanonical(ur), toCanonical(sr), "result", opts);
        out.push({ name, passed: res.equal, message: res.equal ? `Matches: ${sr.rows.length} row${sr.rows.length === 1 ? "" : "s"}.` : res.message.replace(/`result`/g, "The result") });
        break;
      }
      case "sql_error":
      case "sql_ok": {
        const uv = user.verify[v++];
        const mustFail = c.kind === "sql_error";
        const passed = uv ? (mustFail ? !uv.ok : uv.ok) : false;
        const message = passed
          ? mustFail
            ? `Rejected as it should be${uv && !uv.ok ? `: ${uv.error.message}` : ""}.`
            : "Accepted."
          : (c.message ??
            (mustFail
              ? `This statement should be rejected by your schema, but it succeeded: ${c.statement.trim()}`
              : `This statement should succeed, but it failed: ${uv && !uv.ok ? uv.error.message : "no result"}`));
        out.push({ name, passed, message });
        break;
      }
      case "code_uses": {
        const ok = new RegExp(c.pattern, "im").test(stripSqlComments(userSql));
        out.push({ name, passed: ok, message: ok ? "Done." : c.message });
        break;
      }
      case "code_avoids": {
        const bad = new RegExp(c.pattern, "im").test(stripSqlComments(userSql));
        out.push({ name, passed: !bad, message: bad ? c.message : "Done." });
        break;
      }
    }
  }
  return out;
}
