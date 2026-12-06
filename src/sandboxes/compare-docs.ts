/**
 * Comparison of JSON-like values (documents, Redis replies, MapReduce outputs, Pregel values) with specific
 * feedback. Order is ignored at the top level when asked; numbers compare with a tolerance.
 */
import { canonical } from "./mongo/shell";

export interface DocCompareOptions {
  ignore_order?: boolean;
  tolerance?: number;
  ignore_fields?: string[];
}

export function stripFields(v: unknown, fields: string[] = []): unknown {
  if (!fields.length || !v || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map((x) => stripFields(x, fields));
  const o = { ...(v as Record<string, unknown>) };
  for (const f of fields) delete o[f];
  return o;
}

/** Deep equality with numeric tolerance (relative for large numbers, absolute near zero). */
export function deepEqual(a: unknown, b: unknown, tol = 1e-9): boolean {
  if (typeof a === "number" && typeof b === "number") {
    if (Number.isNaN(a) && Number.isNaN(b)) return true;
    return Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i], tol));
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], tol));
  }
  return a === b;
}

export function brief(v: unknown, max = 160): string {
  const s = JSON.stringify(v);
  return s === undefined ? "undefined" : s.length > max ? `${s.slice(0, max)}...` : s;
}

function keysOf(v: unknown): string[] | null {
  return v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).sort() : null;
}

/**
 * Compares a learner value with the expected one. Returns null when equal, otherwise a specific message.
 * `noun` names the elements ("documents", "items", "rows").
 */
export function compareValues(got: unknown, want: unknown, opts: DocCompareOptions = {}, noun = "documents"): string | null {
  const tol = opts.tolerance ?? 1e-9;
  const g = canonical(stripFields(got, opts.ignore_fields));
  const w = canonical(stripFields(want, opts.ignore_fields));
  if (deepEqual(g, w, tol)) return null;
  if (!Array.isArray(w)) {
    if (Array.isArray(g)) return `Got a list of ${g.length} ${noun}, expected a single value ${brief(w)}.`;
    const kg = keysOf(g);
    const kw = keysOf(w);
    if (kg && kw && kg.join() !== kw.join()) return `Got fields {${kg.join(", ")}}, expected {${kw.join(", ")}}.`;
    return `Got ${brief(g)}, expected ${brief(w)}.`;
  }
  if (!Array.isArray(g)) return `Got ${brief(g)}, expected a list of ${w.length} ${noun}.`;
  if (g.length !== w.length) return `Got ${g.length} ${noun}, expected ${w.length}.`;
  const kg = g.length ? keysOf(g[0]) : null;
  const kw = w.length ? keysOf(w[0]) : null;
  if (kg && kw && kg.join() !== kw.join()) {
    const missing = kw.filter((k) => !kg.includes(k));
    const extra = kg.filter((k) => !kw.includes(k));
    return [
      `The ${noun} have fields {${kg.join(", ")}}, expected {${kw.join(", ")}}.`,
      missing.length ? `Missing: ${missing.join(", ")}.` : "",
      extra.length ? `Not expected: ${extra.join(", ")}${extra.includes("_id") ? " (_id is included unless you exclude it with _id: 0)" : ""}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  if (opts.ignore_order) {
    const left = [...w];
    for (const x of g) {
      const i = left.findIndex((y) => deepEqual(x, y, tol));
      if (i < 0) return `This element is not expected: ${brief(x)}.`;
      left.splice(i, 1);
    }
    return null;
  }
  const sameSet = (() => {
    const left = [...w];
    for (const x of g) {
      const i = left.findIndex((y) => deepEqual(x, y, tol));
      if (i < 0) return false;
      left.splice(i, 1);
    }
    return true;
  })();
  const i = g.findIndex((x, k) => !deepEqual(x, w[k], tol));
  if (sameSet) return `The right ${noun} in the wrong order: position ${i + 1} is ${brief(g[i])}, expected ${brief(w[i])}. Check the sort.`;
  return `Position ${i + 1} is ${brief(g[i])}, expected ${brief(w[i])}.`;
}
