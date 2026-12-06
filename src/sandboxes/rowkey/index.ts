/**
 * Row-key designer: an HBase-like sorted key-value store. The learner writes a row-key template; each fixture row
 * becomes a key, keys are sorted bytewise, and every target query is planned as the range scans a client could
 * issue from the key layout alone. Recent writes are mapped to regions to show hotspots.
 */
import { codeChecks, type DbItem, type Sandbox, type SandboxCheck } from "../types";

export type FieldValue = string | number;
export type Row = Record<string, FieldValue>;

export interface RowkeyQuery {
  id: string;
  description: string;
  /** Equality (value) or inclusive range ({ from, to }) per field. */
  where: Record<string, FieldValue | { from: FieldValue; to: FieldValue }>;
  /** Wanted order of the answer, for example { field: "ts", dir: "desc" }. */
  order?: { field: string; dir: "asc" | "desc" };
  limit?: number;
}

export interface RowkeyFixture {
  table: string;
  description?: string;
  fields: { name: string; type: "string" | "int"; note?: string }[];
  rows: Row[];
  queries: RowkeyQuery[];
  /** Number of regions the table is split into (by key quantiles). */
  regions: number;
  /** Incoming writes: the newest share of rows by this field. */
  writes?: { field: string; share: number };
}

/* ------------------------------ template ------------------------------ */

type KeyFn = "raw" | "pad" | "rev" | "salt" | "hash";
type Part = { kind: "lit"; text: string } | { kind: "field"; field: string; fn: KeyFn; n: number };

export class TemplateError extends Error {}

const FNS = ["pad", "rev", "salt", "hash"] as const;

export function parseTemplate(src: string, fields: RowkeyFixture["fields"]): Part[] {
  const names = new Map(fields.map((f) => [f.name, f.type]));
  const parts: Part[] = [];
  let i = 0;
  if (!src.trim()) throw new TemplateError("The template is empty. Example: {sensor}#{day}");
  while (i < src.length) {
    if (src[i] === "{") {
      const end = src.indexOf("}", i);
      if (end < 0) throw new TemplateError(`Unclosed "{" at position ${i + 1}.`);
      const body = src.slice(i + 1, end).trim();
      const m = /^(?:(\w+)\(\s*(\w+)\s*(?:,\s*(\d+)\s*)?\)|(\w+))$/.exec(body);
      if (!m) throw new TemplateError(`Cannot read {${body}}. Use {field} or {fn(field, n)} with fn one of ${FNS.join(", ")}.`);
      const fn = (m[1] ?? "raw") as KeyFn;
      const field = m[2] ?? m[4];
      if (m[1] && !(FNS as readonly string[]).includes(m[1])) throw new TemplateError(`Unknown function ${m[1]}(). Available: ${FNS.join(", ")}.`);
      if (!names.has(field)) throw new TemplateError(`Unknown field "${field}". Fields: ${[...names.keys()].join(", ")}.`);
      const n = m[3] ? Number(m[3]) : fn === "salt" ? 4 : fn === "hash" ? 4 : 0;
      if ((fn === "pad" || fn === "rev") && !m[3]) throw new TemplateError(`${fn}(${field}, n) needs a width n, for example ${fn}(${field}, 10).`);
      if ((fn === "pad" || fn === "rev") && names.get(field) !== "int") throw new TemplateError(`${fn}() applies to integer fields; ${field} is a string.`);
      if (fn === "hash" && (n < 1 || n > 8)) throw new TemplateError("hash(field, n) keeps 1 to 8 hex characters.");
      if (fn === "salt" && (n < 2 || n > 100)) throw new TemplateError("salt(field, n) needs 2 to 100 buckets.");
      parts.push({ kind: "field", field, fn, n });
      i = end + 1;
    } else {
      let j = i;
      while (j < src.length && src[j] !== "{") j++;
      parts.push({ kind: "lit", text: src.slice(i, j) });
      i = j;
    }
  }
  return parts;
}

/** FNV-1a, 32 bits: a stable, fast, non-cryptographic hash. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function encodePart(p: Part, v: FieldValue): string {
  if (p.kind === "lit") return p.text;
  switch (p.fn) {
    case "raw":
      return String(v);
    case "pad": {
      const s = String(v);
      if (s.length > p.n) throw new TemplateError(`pad(${p.field}, ${p.n}) is too narrow for the value ${s}.`);
      return s.padStart(p.n, "0");
    }
    case "rev": {
      const max = 10 ** p.n - 1;
      if (Number(v) > max || Number(v) < 0) throw new TemplateError(`rev(${p.field}, ${p.n}) needs values between 0 and ${max}; got ${v}.`);
      return String(max - Number(v)).padStart(p.n, "0");
    }
    case "salt": {
      const w = String(p.n - 1).length;
      return String(fnv1a(String(v)) % p.n).padStart(w, "0");
    }
    case "hash":
      return fnv1a(String(v)).toString(16).padStart(8, "0").slice(0, p.n);
  }
}

export function makeKey(parts: Part[], row: Row): string {
  return parts.map((p) => encodePart(p, p.kind === "lit" ? "" : row[p.field])).join("");
}

/* ------------------------------ planning ------------------------------ */

export interface ScanRange {
  start: string;
  /** Exclusive end; null means "to the end of the table". */
  stop: string | null;
}

export interface QueryPlan {
  query: RowkeyQuery;
  ranges: ScanRange[];
  /** Rows the scans read. */
  scanned: number;
  /** Rows that satisfy the query (before the limit). */
  matched: number;
  /** Rows the answer contains (after the limit). */
  returned: number;
  /** The scans return rows in the wanted order, so a limit can stop them early. */
  ordered: boolean;
  notes: string[];
}

const isRange = (c: unknown): c is { from: FieldValue; to: FieldValue } => !!c && typeof c === "object" && "from" in (c as object);

/** The smallest string greater than every string starting with `prefix`. */
function prefixEnd(prefix: string): string | null {
  let i = prefix.length - 1;
  while (i >= 0 && prefix.charCodeAt(i) === 0xffff) i--;
  if (i < 0) return null;
  return prefix.slice(0, i) + String.fromCharCode(prefix.charCodeAt(i) + 1);
}

function matches(row: Row, q: RowkeyQuery): boolean {
  for (const [f, c] of Object.entries(q.where)) {
    const v = row[f];
    if (isRange(c)) {
      if (typeof v === "number" ? v < Number(c.from) || v > Number(c.to) : String(v) < String(c.from) || String(v) > String(c.to)) return false;
    } else if (v !== c) return false;
  }
  return true;
}

/** Is the encoding order-preserving for this field (so a range on the field is a key range)? */
function orderPreserving(p: Extract<Part, { kind: "field" }>, type: "string" | "int"): "asc" | "desc" | null {
  if (p.fn === "pad") return "asc";
  if (p.fn === "rev") return "desc";
  if (p.fn === "raw") return type === "string" ? "asc" : null;
  return null;
}

/** Plans one query: prefixes from determined parts, then at most one range part. */
export function planQuery(parts: Part[], fx: RowkeyFixture, sortedKeys: { key: string; row: Row }[], q: RowkeyQuery): QueryPlan {
  const types = new Map(fx.fields.map((f) => [f.name, f.type]));
  const notes: string[] = [];
  // Expand the key prefix part by part. Each prefix alternative is one scan (salt buckets multiply them).
  let prefixes = [""];
  let rangePart: { lo: string; hi: string } | null = null;
  let order: "asc" | "desc" | null = null;
  let orderField: string | null = null;
  let stopped = false;
  for (const p of parts) {
    if (p.kind === "lit") {
      prefixes = prefixes.map((x) => x + p.text);
      continue;
    }
    const c = q.where[p.field];
    if (c !== undefined && !isRange(c)) {
      prefixes = prefixes.map((x) => x + encodePart(p, c));
      continue;
    }
    if (p.fn === "salt" && c === undefined) {
      const w = String(p.n - 1).length;
      prefixes = prefixes.flatMap((x) => Array.from({ length: p.n }, (_, b) => x + String(b).padStart(w, "0")));
      notes.push(`The salt on ${p.field} is unknown for this query, so the client runs one scan per bucket (${p.n}).`);
      continue;
    }
    // First part the query does not fix: a range on it may bound the scan, then the prefix stops.
    const dir = orderPreserving(p, types.get(p.field)!);
    if (isRange(c)) {
      if (dir) {
        const a = encodePart(p, c.from);
        const b = encodePart(p, c.to);
        rangePart = dir === "asc" ? { lo: a, hi: b } : { lo: b, hi: a };
      } else
        notes.push(
          p.fn === "raw"
            ? `Numbers in ${p.field} are not padded, so their text does not sort like the numbers ("10" < "9"): the range cannot bound the scan. Use pad(${p.field}, n).`
            : `${p.fn}(${p.field}) scrambles the order, so a range on ${p.field} cannot bound the scan.`,
        );
    }
    if (dir) {
      order = dir;
      orderField = p.field;
    }
    stopped = true;
    break;
  }
  if (!stopped) {
    order = null;
    orderField = null;
  }
  const ranges: ScanRange[] = prefixes.map((pre) =>
    rangePart ? { start: pre + rangePart.lo, stop: prefixEnd(pre + rangePart.hi) } : { start: pre, stop: pre ? prefixEnd(pre) : null },
  );
  const matchedRows = sortedKeys.filter((k) => matches(k.row, q));
  const matched = matchedRows.length;
  const returned = q.limit ? Math.min(q.limit, matched) : matched;
  const ordered = !!q.order && orderField === q.order.field && order === q.order.dir;
  let scanned = 0;
  for (const r of ranges) {
    const inRange = sortedKeys.filter((k) => k.key >= r.start && (r.stop === null || k.key < r.stop));
    if (q.limit && ordered) {
      // The scan can stop once it has read `limit` matching rows.
      let got = 0;
      let read = 0;
      for (const k of inRange) {
        if (got >= q.limit) break;
        read++;
        if (matches(k.row, q)) got++;
      }
      scanned += read;
    } else scanned += inRange.length;
  }
  if (q.limit && q.order && !ordered) notes.push(`Rows do not come back ordered by ${q.order.field} ${q.order.dir}, so every row in range is read and sorted before the limit applies.`);
  if (ranges.length === 1 && ranges[0].start === "" && ranges[0].stop === null) notes.push("No part of the key is fixed by this query: full table scan.");
  // Soundness: every matching row must lie in a scanned range (always true by construction; checked for safety).
  for (const m of matchedRows) {
    if (!ranges.some((r) => m.key >= r.start && (r.stop === null || m.key < r.stop))) throw new Error(`Planner bug: ${m.key} outside the scans of ${q.id}`);
  }
  return { query: q, ranges, scanned, matched, returned, ordered, notes };
}

/* ------------------------------- regions ------------------------------ */

export interface RegionInfo {
  start: string;
  rows: number;
  writes: number;
}

export function regionsFor(sortedKeys: { key: string; row: Row }[], fx: RowkeyFixture): RegionInfo[] {
  const n = Math.max(1, fx.regions);
  const per = Math.ceil(sortedKeys.length / n);
  const bounds: string[] = [];
  for (let i = 0; i < n; i++) bounds.push(i === 0 ? "" : (sortedKeys[i * per]?.key ?? "￿"));
  const regionOf = (key: string) => {
    let r = 0;
    while (r + 1 < bounds.length && key >= bounds[r + 1]) r++;
    return r;
  };
  const info: RegionInfo[] = bounds.map((b) => ({ start: b, rows: 0, writes: 0 }));
  for (const k of sortedKeys) info[regionOf(k.key)].rows++;
  if (fx.writes) {
    const f = fx.writes.field;
    const byNewest = [...sortedKeys].sort((a, b) => (a.row[f] < b.row[f] ? 1 : a.row[f] > b.row[f] ? -1 : 0));
    const count = Math.max(1, Math.round(sortedKeys.length * fx.writes.share));
    for (const k of byNewest.slice(0, count)) info[regionOf(k.key)].writes++;
  }
  return info;
}

/* ------------------------------- sandbox ------------------------------ */

export interface RowkeyRun {
  template: string;
  keys: { key: string; row: Row }[];
  duplicates: { key: string; count: number }[];
  plans: QueryPlan[];
  regions: RegionInfo[];
  avgKeyBytes: number;
}

export function evaluateTemplate(fx: RowkeyFixture, template: string): RowkeyRun {
  const parts = parseTemplate(template, fx.fields);
  const keys = fx.rows.map((row) => ({ key: makeKey(parts, row), row })).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k.key, (counts.get(k.key) ?? 0) + 1);
  const duplicates = [...counts].filter(([, c]) => c > 1).map(([key, count]) => ({ key, count }));
  const plans = fx.queries.map((q) => planQuery(parts, fx, keys, q));
  const avgKeyBytes = keys.length ? keys.reduce((n, k) => n + new TextEncoder().encode(k.key).length, 0) / keys.length : 0;
  return { template, keys, duplicates, plans, regions: regionsFor(keys, fx), avgKeyBytes };
}

const DEFAULT_CHECKS: DbItem["checks"] = [{ kind: "rowkey_scans" }];

export class RowkeySandbox implements Sandbox<RowkeyFixture, string, RowkeyRun, RowkeyFixture> {
  private fx: RowkeyFixture | null = null;

  load(fixture: RowkeyFixture) {
    this.fx = fixture;
  }

  private fixture(): RowkeyFixture {
    if (!this.fx) throw new Error("No fixture loaded");
    return this.fx;
  }

  run(template: string): RowkeyRun {
    return evaluateTemplate(this.fixture(), template.trim());
  }

  state(): RowkeyFixture {
    return this.fixture();
  }

  grade(item: DbItem, template: string): SandboxCheck[] {
    let run: RowkeyRun;
    try {
      run = this.run(template);
    } catch (e) {
      return [{ name: "The template is valid", passed: false, message: (e as Error).message }];
    }
    const out: SandboxCheck[] = [];
    const dup = run.duplicates;
    out.push({
      name: "Every row gets its own key",
      passed: dup.length === 0,
      message: dup.length
        ? `${dup.reduce((n, d) => n + d.count - 1, 0)} rows share a key with another row, for example ${dup[0].key} (${dup[0].count} rows): a put on an existing key overwrites the cell, so data is lost. Add a field that makes keys unique.`
        : `${run.keys.length} distinct keys.`,
    });
    for (const c of item.checks.length ? item.checks : DEFAULT_CHECKS) {
      if (c.kind === "rowkey_scans") {
        const maxOver = c.max_overscan ?? 1;
        const maxScans = c.max_scans ?? 1;
        for (const p of run.plans.filter((x) => !c.queries || c.queries.includes(x.query.id))) {
          const target = p.returned;
          const okScans = p.ranges.length <= maxScans;
          const okOver = p.scanned <= Math.max(1, target) * maxOver;
          const what = `${p.ranges.length} scan${p.ranges.length > 1 ? "s" : ""}, ${p.scanned} rows read for ${target} returned`;
          out.push({
            name: c.label ?? `${p.query.id}: ${p.query.description}`,
            passed: okScans && okOver,
            message:
              okScans && okOver
                ? `${what}.`
                : `${what}. ${!okScans ? `At most ${maxScans} scan${maxScans > 1 ? "s" : ""} allowed. ` : ""}${!okOver ? (maxOver === 1 ? "The scan should read only the rows it returns. " : `At most ${maxOver} rows read per row returned. `) : ""}${p.notes.join(" ")}${c.hint ? ` ${c.hint}` : ""}`.trim(),
          });
        }
      } else if (c.kind === "rowkey_spread") {
        const used = run.regions.filter((r) => r.writes > 0).length;
        const total = run.regions.reduce((n, r) => n + r.writes, 0);
        const top = Math.max(0, ...run.regions.map((r) => r.writes));
        out.push({
          name: c.label ?? "Recent writes are spread over regions",
          passed: used >= c.min_regions,
          message:
            used >= c.min_regions
              ? `The newest writes land in ${used} of ${run.regions.length} regions (busiest region takes ${top} of ${total}).`
              : `The newest writes land in ${used} region${used === 1 ? "" : "s"} of ${run.regions.length} (busiest takes ${top} of ${total}); at least ${c.min_regions} needed. A key that starts with an increasing value sends all new rows to the last region: a hotspot.${c.hint ? ` ${c.hint}` : ""}`,
        });
      }
    }
    out.push(...codeChecks(item.checks, template));
    return out;
  }
}
