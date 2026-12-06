import type { DataPreview, ExecResult, TablePreview } from "../runtimes/protocol";
import type { CheckResult } from "../grading/grade";
import { InlineMarkdown } from "./Markdown";

export function DataTable({ table, caption }: { table: TablePreview; caption?: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
      <table className="w-full text-left font-mono text-xs">
        {caption && <caption className="muted px-2 py-1 text-left font-sans">{caption}</caption>}
        <thead className="bg-[var(--panel-2)]">
          <tr>
            {table.columns.map((c, i) => (
              <th key={i} scope="col" className="whitespace-nowrap px-2 py-1 font-semibold">
                {c}
                <div className="muted font-normal">{table.dtypes[i]}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i} className="border-t border-[var(--border)]">
              {row.map((v, j) => (
                <td key={j} className={`whitespace-nowrap px-2 py-0.5 ${v === "NA" || v === "NaN" || v === "None" ? "muted italic" : ""}`}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="muted border-t border-[var(--border)] px-2 py-1 text-xs">
        {table.nrow} rows x {table.ncol} columns{table.nrow > table.rows.length ? ` (first ${table.rows.length} shown)` : ""}
      </div>
    </div>
  );
}

export function OutputPanel({ result, running }: { result: ExecResult | null; running?: boolean }) {
  if (running && !result) return <div className="muted p-3 text-sm" role="status">Running...</div>;
  if (!result) return <div className="muted p-3 text-sm">Run your code to see the output here.</div>;
  const empty = !result.stdout && !result.stderr && !result.error && !result.images.length && !result.tables.length;
  return (
    <div className="space-y-3 p-3" aria-live="polite">
      {result.error && (
        <div className="rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] p-2 font-mono text-xs text-[var(--bad)]" role="alert">
          <strong>{result.error.type}</strong>
          {result.error.line ? ` (line ${result.error.line})` : ""}: {result.error.message}
        </div>
      )}
      {result.stdout && <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs">{result.stdout}</pre>}
      {result.stderr && <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs text-[var(--warn)]">{result.stderr.trim()}</pre>}
      {result.tables.map((t, i) => (
        <DataTable key={i} table={t} />
      ))}
      {result.images.map((src, i) => (
        <img key={i} src={src} alt={`Plot ${i + 1} produced by your code`} className="max-w-full rounded-lg border border-[var(--border)] bg-white" />
      ))}
      {empty && <div className="muted text-sm">The code ran without printing anything.</div>}
      <div className="muted text-xs">{(result.durationMs / 1000).toFixed(2)} s</div>
    </div>
  );
}

export function ChecksList({ checks }: { checks: CheckResult[] }) {
  return (
    <ul className="space-y-2" aria-label="Check results">
      {checks.map((c, i) => (
        <li
          key={i}
          className={`rounded-lg border p-2 text-sm ${c.passed ? "border-[var(--ok)] bg-[var(--ok-soft)]" : "border-[var(--bad)] bg-[var(--bad-soft)]"}`}
        >
          <div className="flex items-start gap-2">
            <span aria-hidden className={c.passed ? "text-[var(--ok)]" : "text-[var(--bad)]"}>
              {c.passed ? "✓" : "✗"}
            </span>
            <div>
              <div className="font-medium">
                <span className="sr-only">{c.passed ? "Passed: " : "Failed: "}</span>
                <InlineMarkdown text={c.name} />
              </div>
              {!c.passed && (
                <div className="mt-0.5 whitespace-pre-wrap">
                  <InlineMarkdown text={c.message} />
                </div>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PreviewView({ preview }: { preview: DataPreview }) {
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="text-xs">
          <thead>
            <tr className="muted text-left">
              <th className="pr-4">Column</th>
              <th className="pr-4">Type</th>
              <th>Missing</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {preview.columns.map((c) => (
              <tr key={c.name}>
                <td className="pr-4">{c.name}</td>
                <td className="pr-4">{c.dtype}</td>
                <td className={c.missing ? "text-[var(--warn)]" : ""}>{c.missing}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <DataTable table={preview.table} caption="First rows" />
    </div>
  );
}
