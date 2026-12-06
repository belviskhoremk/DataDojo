import { useEffect, useState } from "react";
import type { EditorView } from "@codemirror/view";
import type { Relation, TreeNode } from "../../sandboxes/relalg/eval";
import { attrLabel } from "../../sandboxes/relalg/eval";
import type { Cell, StatementResult, TableInfo } from "../../sandboxes/sql/engine";
import { sqlClient } from "../../sandboxes/sql/client";
import type { TablePreview } from "../../runtimes/protocol";
import { DataTable } from "../Output";

const MAX_ROWS = 50;

const show = (v: Cell | undefined) => (v === null || v === undefined ? "NULL" : typeof v === "boolean" ? (v ? "true" : "false") : String(v));

export function sqlToTable(r: StatementResult): TablePreview {
  return {
    columns: r.columns.map((c) => c.name),
    dtypes: r.columns.map((c) => c.type),
    rows: r.rows.slice(0, MAX_ROWS).map((row) => row.map(show)),
    nrow: r.rows.length,
    ncol: r.columns.length,
  };
}

export function relationToTable(r: Relation): TablePreview {
  return {
    columns: r.attrs.map(attrLabel),
    dtypes: r.attrs.map(() => ""),
    rows: r.rows.slice(0, MAX_ROWS).map((row) => row.map((v) => (v === null ? "NULL" : String(v)))),
    nrow: r.rows.length,
    ncol: r.attrs.length,
  };
}

/** Tables, columns and row counts of a SQL fixture. */
export function SqlSchemaPanel({ fixture }: { fixture: string }) {
  const [tables, setTables] = useState<TableInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setTables(null);
    sqlClient
      .schema(fixture)
      .then((t) => live && setTables(t))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [fixture]);
  if (error) return <div className="text-sm text-[var(--bad)]">Could not load the schema: {error}</div>;
  if (!tables) return <div className="muted text-sm" role="status">Starting PostgreSQL (PGlite)...</div>;
  return (
    <details className="panel p-3" open>
      <summary className="h-section cursor-pointer">Schema ({tables.length} tables)</summary>
      <ul className="mt-2 space-y-1.5 font-mono text-xs">
        {tables.map((t) => (
          <li key={t.name}>
            <span className="font-semibold">{t.name}</span>
            <span className="muted"> ({t.rows} rows)</span>
            <div className="muted">{t.columns.map((c) => `${c.name} ${c.type}${c.nullable ? "" : " not null"}`).join(", ")}</div>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Results of every statement of a SQL script: tables for queries, row counts for changes. */
export function SqlResults({ statements, error }: { statements: StatementResult[]; error?: { message: string; hint?: string } | null }) {
  const shown = statements.slice(-4);
  return (
    <div className="space-y-2">
      {statements.length > shown.length && <div className="muted text-xs">{statements.length - shown.length} earlier statement(s) not shown.</div>}
      {shown.map((s, i) =>
        s.columns.length ? (
          <DataTable key={i} table={sqlToTable(s)} />
        ) : (
          <div key={i} className="muted font-mono text-xs">
            OK{s.affectedRows ? `, ${s.affectedRows} row${s.affectedRows === 1 ? "" : "s"} affected` : ""}
          </div>
        ),
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] p-2 font-mono text-xs text-[var(--bad)]">
          ERROR: {error.message}
          {error.hint && <div>HINT: {error.hint}</div>}
        </div>
      )}
      {!statements.length && !error && <div className="muted text-sm">No result.</div>}
    </div>
  );
}

/** The relations of an algebra fixture with their attributes and contents. */
export function RelationsPanel({ relations }: { relations: Record<string, { columns: string[]; rows: (string | number | null)[][] }> }) {
  return (
    <details className="panel p-3" open>
      <summary className="h-section cursor-pointer">Relations</summary>
      <ul className="mt-2 space-y-2">
        {Object.entries(relations).map(([name, r]) => (
          <li key={name}>
            <details>
              <summary className="cursor-pointer font-mono text-xs">
                <span className="font-semibold">{name}</span>({r.columns.join(", ")}) <span className="muted">{r.rows.length} tuples</span>
              </summary>
              <div className="mt-1">
                <DataTable table={{ columns: r.columns, dtypes: r.columns.map(() => ""), rows: r.rows.map((row) => row.map((v) => (v === null ? "NULL" : String(v)))), nrow: r.rows.length, ncol: r.columns.length }} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </details>
  );
}

const SYMBOLS: [string, string][] = [
  ["σ[]", "selection: σ[condition](R)"],
  ["π[]", "projection: π[a, b](R)"],
  ["ρ[]", "rename: ρ[S](R), ρ[S(a, b)](R) or ρ[a -> x](R)"],
  ["⋈", "natural join; theta join: R ⋈[cond] S"],
  ["⟕", "left outer join"],
  ["⟖", "right outer join"],
  ["⟗", "full outer join"],
  ["×", "Cartesian product"],
  ["∪", "union"],
  ["∩", "intersection"],
  ["−", "difference"],
  ["÷", "division"],
  ["∧", "and"],
  ["∨", "or"],
  ["¬", "not"],
  ["≠", "not equal"],
  ["≤", "less or equal"],
  ["≥", "greater or equal"],
];

/** Buttons that insert algebra symbols at the cursor. */
export function SymbolPalette({ view }: { view: { current: EditorView | null } }) {
  const insert = (sym: string) => {
    const v = view.current;
    if (!v) return;
    const sel = v.state.selection.main;
    const bracket = sym.endsWith("[]");
    v.dispatch({ changes: { from: sel.from, to: sel.to, insert: sym }, selection: { anchor: sel.from + (bracket ? sym.length - 1 : sym.length) } });
    v.focus();
  };
  return (
    <div className="flex flex-wrap gap-1" role="toolbar" aria-label="Relational algebra symbols">
      {SYMBOLS.map(([s, title]) => (
        <button key={s} type="button" className="btn px-2 py-0.5 font-mono text-sm" title={title} aria-label={title} onClick={() => insert(s)}>
          {s.replace("[]", "")}
        </button>
      ))}
    </div>
  );
}

/** The query tree, each node expandable to its intermediate result. */
export function QueryTree({ node, depth = 0 }: { node: TreeNode; depth?: number }) {
  return (
    <div className={depth ? "ml-4 border-l border-[var(--border)] pl-3" : ""}>
      <details open={depth === 0}>
        <summary className="cursor-pointer font-mono text-xs">
          <span className="font-semibold">{node.label}</span>{" "}
          <span className="muted">
            ({node.result.attrs.length} attributes, {node.result.rows.length} tuples)
          </span>
        </summary>
        <div className="my-1">
          <DataTable table={relationToTable(node.result)} />
        </div>
      </details>
      {node.children.map((c, i) => (
        <QueryTree key={i} node={c} depth={depth + 1} />
      ))}
    </div>
  );
}
