/**
 * Canonical JSON form of R and Python objects, and comparison between them.
 *
 * Both runtimes serialize objects with the same shape (see dojo_checks.py and
 * dojo_checks.R). Comparison happens here so that same-language and
 * cross-language grading share one implementation and one set of messages.
 */

export type Dtype = "int" | "float" | "bool" | "str" | "category" | "date" | "datetime" | "null" | "other";
export type Scalar = number | string | boolean | null;

export interface CanonColumn {
  name: string;
  dtype: Dtype;
  values: Scalar[];
}

export type Canonical = (
  | { type: "dataframe"; nrow: number; columns: CanonColumn[]; index_cols?: string[]; groups?: string[] }
  | { type: "vector"; dtype: Dtype; values: Scalar[]; names?: string[] | null; container?: string }
  | { type: "matrix"; dtype: Dtype; nrow: number; ncol: number; values: Scalar[][] }
  | { type: "scalar"; dtype: Dtype; value: Scalar }
  | { type: "list"; names?: string[] | null; items: Canonical[]; container?: string }
  | { type: "other"; repr: string }
  | { type: "missing" }
) & { class?: string; classes?: string[] };

export interface CompareOptions {
  ignore_row_order?: boolean;
  ignore_col_order?: boolean;
  ignore_index?: boolean;
  tolerance?: number;
  check_types?: boolean;
  ignore_names?: boolean;
}

export interface CompareResult {
  equal: boolean;
  message: string;
}

const DEFAULT_TOL = 1e-6;
const OK: CompareResult = { equal: true, message: "" };

/** jsonlite and Python may give scalars where arrays are expected; normalize. */
function arr<T>(x: T | T[] | null | undefined): T[] {
  if (x == null) return [];
  return Array.isArray(x) ? x : [x];
}

export function normalizeCanonical(c: Canonical): Canonical {
  switch (c.type) {
    case "dataframe":
      return {
        ...c,
        columns: arr(c.columns).map((col) => ({ ...col, values: arr(col.values) })),
        index_cols: arr(c.index_cols),
        groups: arr(c.groups),
      };
    case "vector":
      return { ...c, values: arr(c.values), names: c.names == null ? null : arr(c.names) };
    case "matrix":
      return { ...c, values: arr(c.values).map((r) => arr(r)) };
    case "list":
      return { ...c, names: c.names == null ? null : arr(c.names), items: arr(c.items).map(normalizeCanonical) };
    default:
      return c;
  }
}

function numeric(d: Dtype): boolean {
  return d === "int" || d === "float";
}

function compatibleTypes(a: Dtype, b: Dtype, strict: boolean): boolean {
  if (a === b) return true;
  if (a === "null" || b === "null") return true;
  if (strict) return false;
  if (numeric(a) && numeric(b)) return true;
  const text = new Set<Dtype>(["str", "category"]);
  if (text.has(a) && text.has(b)) return true;
  const time = new Set<Dtype>(["date", "datetime"]);
  if (time.has(a) && time.has(b)) return true;
  // R logical vs Python bool in an int column (0/1) are not silently equal.
  return false;
}

export function describeType(d: Dtype): string {
  return (
    {
      int: "integer",
      float: "numeric",
      bool: "logical/boolean",
      str: "text",
      category: "factor/category",
      date: "date",
      datetime: "date-time",
      null: "missing",
      other: "other",
    } as const
  )[d];
}

export function fmtValue(v: Scalar): string {
  if (v === null) return "NA";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(+v.toPrecision(6));
  if (typeof v === "string") return JSON.stringify(v);
  return String(v);
}

export function valuesEqual(a: Scalar, b: Scalar, tol: number): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a === "number" && typeof b === "number") {
    if (a === b) return true;
    const diff = Math.abs(a - b);
    return diff <= tol || diff <= tol * Math.max(Math.abs(a), Math.abs(b));
  }
  if (typeof a === "boolean" && typeof b === "number") return Number(a) === b;
  if (typeof b === "boolean" && typeof a === "number") return Number(b) === a;
  if (typeof a === "string" && typeof b === "string") {
    // A date-time at midnight serializes as a date in one runtime and may not in the other.
    if (/^\d{4}-\d{2}-\d{2}/.test(a) && /^\d{4}-\d{2}-\d{2}/.test(b)) {
      return a.replace(/T00:00:00$/, "") === b.replace(/T00:00:00$/, "");
    }
  }
  return a === b;
}

function rowKey(cols: CanonColumn[], i: number, tol: number): string {
  // Round numbers so that rows equal within tolerance sort to the same place.
  const digits = Math.max(0, Math.min(12, Math.round(-Math.log10(Math.max(tol, 1e-12))) - 1));
  return cols
    .map((c) => {
      const v = c.values[i];
      if (typeof v === "number") return `n:${v.toFixed(digits)}`;
      return `${typeof v}:${String(v)}`;
    })
    .join("\u0001");
}

function sortedRowOrder(cols: CanonColumn[], nrow: number, tol: number): number[] {
  const keys = Array.from({ length: nrow }, (_, i) => rowKey(cols, i, tol));
  return keys
    .map((k, i) => [k, i] as const)
    .sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0))
    .map(([, i]) => i);
}

function dropIndex(df: Extract<Canonical, { type: "dataframe" }>, opts: CompareOptions) {
  const idx = new Set(df.index_cols ?? []);
  if (!opts.ignore_index || !idx.size) return df.columns;
  return df.columns.filter((c) => !idx.has(c.name));
}

function compareFrames(
  user: Extract<Canonical, { type: "dataframe" }>,
  sol: Extract<Canonical, { type: "dataframe" }>,
  name: string,
  opts: CompareOptions,
): CompareResult {
  const tol = opts.tolerance ?? DEFAULT_TOL;
  let ucols = dropIndex(user, opts);
  let scols = dropIndex(sol, opts);
  const uNames = ucols.map((c) => c.name);
  const sNames = scols.map((c) => c.name);
  const missing = sNames.filter((n) => !uNames.includes(n));
  const extra = uNames.filter((n) => !sNames.includes(n));
  if (missing.length || extra.length) {
    const parts: string[] = [];
    if (missing.length) parts.push(`is missing column${missing.length > 1 ? "s" : ""} ${missing.map((m) => `\`${m}\``).join(", ")}`);
    if (extra.length) parts.push(`has unexpected column${extra.length > 1 ? "s" : ""} ${extra.map((m) => `\`${m}\``).join(", ")}`);
    let msg = `\`${name}\` ${parts.join(" and ")}. Expected columns: ${sNames.map((m) => `\`${m}\``).join(", ")}.`;
    if (missing.length && extra.includes("index")) msg += " Did you forget to name the index or call `reset_index()`?";
    return { equal: false, message: msg };
  }
  if (!opts.ignore_col_order && uNames.join("\u0001") !== sNames.join("\u0001")) {
    return {
      equal: false,
      message: `\`${name}\` has the right columns in a different order: got ${uNames.join(", ")}, expected ${sNames.join(", ")}.`,
    };
  }
  if (opts.ignore_col_order) {
    ucols = sNames.map((n) => ucols.find((c) => c.name === n)!);
    scols = sNames.map((n) => scols.find((c) => c.name === n)!);
  }
  if (user.nrow !== sol.nrow) {
    const diff = user.nrow - sol.nrow;
    const hint = diff > 0 ? " Some rows that should have been removed (or aggregated) are still there." : " Some rows were removed that should have been kept.";
    return { equal: false, message: `\`${name}\` has ${user.nrow} rows, expected ${sol.nrow}.${hint}` };
  }
  for (let j = 0; j < scols.length; j++) {
    if (!compatibleTypes(ucols[j].dtype, scols[j].dtype, !!opts.check_types)) {
      const allNull = ucols[j].values.every((v) => v === null) || scols[j].values.every((v) => v === null);
      if (!allNull) {
        return {
          equal: false,
          message: `Column \`${scols[j].name}\` of \`${name}\` is ${describeType(ucols[j].dtype)}, expected ${describeType(scols[j].dtype)}.`,
        };
      }
    }
  }
  const uOrder = opts.ignore_row_order ? sortedRowOrder(ucols, user.nrow, tol) : [...Array(user.nrow).keys()];
  const sOrder = opts.ignore_row_order ? sortedRowOrder(scols, sol.nrow, tol) : [...Array(sol.nrow).keys()];
  // Values: report the first mismatch, and whether a re-ordering would fix it.
  for (let j = 0; j < scols.length; j++) {
    for (let r = 0; r < sOrder.length; r++) {
      const uv = ucols[j].values[uOrder[r]];
      const sv = scols[j].values[sOrder[r]];
      if (!valuesEqual(uv, sv, tol)) {
        const mismatches = sOrder.filter((sr, k) => !valuesEqual(ucols[j].values[uOrder[k]], scols[j].values[sr], tol)).length;
        let msg = `Column \`${scols[j].name}\` of \`${name}\` differs in ${mismatches} of ${sol.nrow} rows. First difference at row ${r + 1}: got ${fmtValue(uv)}, expected ${fmtValue(sv)}.`;
        if (!opts.ignore_row_order) {
          const again = compareFrames(user, sol, name, { ...opts, ignore_row_order: true });
          if (again.equal) msg = `\`${name}\` has the right rows in a different order. Check how you sort the result.`;
        }
        const nullsU = ucols[j].values.filter((v) => v === null).length;
        const nullsS = scols[j].values.filter((v) => v === null).length;
        if (nullsU !== nullsS) msg += ` It has ${nullsU} missing values, expected ${nullsS}.`;
        return { equal: false, message: msg };
      }
    }
  }
  return OK;
}

function compareVectors(
  user: { dtype: Dtype; values: Scalar[]; names?: string[] | null },
  sol: { dtype: Dtype; values: Scalar[]; names?: string[] | null },
  name: string,
  opts: CompareOptions,
): CompareResult {
  const tol = opts.tolerance ?? DEFAULT_TOL;
  if (user.values.length !== sol.values.length) {
    return { equal: false, message: `\`${name}\` has length ${user.values.length}, expected ${sol.values.length}.` };
  }
  if (!compatibleTypes(user.dtype, sol.dtype, !!opts.check_types)) {
    return { equal: false, message: `\`${name}\` is ${describeType(user.dtype)}, expected ${describeType(sol.dtype)}.` };
  }
  let uv = user.values;
  let sv = sol.values;
  if (opts.ignore_row_order) {
    const key = (v: Scalar) => (typeof v === "number" ? v.toFixed(6).padStart(30, "0") : `${typeof v}${String(v)}`);
    uv = [...uv].sort((a, b) => (key(a) < key(b) ? -1 : 1));
    sv = [...sv].sort((a, b) => (key(a) < key(b) ? -1 : 1));
  }
  for (let i = 0; i < sv.length; i++) {
    if (!valuesEqual(uv[i], sv[i], tol)) {
      const n = sv.filter((s, k) => !valuesEqual(uv[k], s, tol)).length;
      return {
        equal: false,
        message: `\`${name}\` differs in ${n} of ${sv.length} element${sv.length > 1 ? "s" : ""}. First difference at position ${i + 1}: got ${fmtValue(uv[i])}, expected ${fmtValue(sv[i])}.`,
      };
    }
  }
  if (!opts.ignore_names && sol.names && sol.names.length) {
    const un = user.names ?? [];
    if (un.join("\u0001") !== sol.names.join("\u0001")) {
      return { equal: false, message: `\`${name}\` has the right values but its names are ${un.length ? un.join(", ") : "missing"}, expected ${sol.names.join(", ")}.` };
    }
  }
  return OK;
}

/** Turns a one-column data frame or a length-one vector into something comparable with a scalar or vector. */
function coerce(c: Canonical): Canonical {
  if (c.type === "vector" && c.values.length === 1 && !c.names?.length) {
    return { type: "scalar", dtype: c.dtype, value: c.values[0] };
  }
  return c;
}

export function compareCanonical(userRaw: Canonical, solRaw: Canonical, name: string, opts: CompareOptions = {}): CompareResult {
  const user = coerce(normalizeCanonical(userRaw));
  const sol = coerce(normalizeCanonical(solRaw));
  if (user.type === "missing") return { equal: false, message: `\`${name}\` was not created. Make sure you assign the result to \`${name}\`.` };
  if (sol.type === "missing") return { equal: false, message: `The reference solution does not define \`${name}\` (content error).` };

  if (user.type === "dataframe" && sol.type === "dataframe") return compareFrames(user, sol, name, opts);
  if (user.type === "vector" && sol.type === "vector") return compareVectors(user, sol, name, opts);
  if (user.type === "scalar" && sol.type === "scalar") {
    if (!compatibleTypes(user.dtype, sol.dtype, !!opts.check_types)) {
      return { equal: false, message: `\`${name}\` is ${describeType(user.dtype)}, expected ${describeType(sol.dtype)}.` };
    }
    return valuesEqual(user.value, sol.value, opts.tolerance ?? DEFAULT_TOL)
      ? OK
      : { equal: false, message: `\`${name}\` is ${fmtValue(user.value)}, expected ${fmtValue(sol.value)}.` };
  }
  if (user.type === "matrix" && sol.type === "matrix") {
    if (user.nrow !== sol.nrow || user.ncol !== sol.ncol) {
      return { equal: false, message: `\`${name}\` has shape ${user.nrow} x ${user.ncol}, expected ${sol.nrow} x ${sol.ncol}.` };
    }
    return compareVectors(
      { dtype: user.dtype, values: user.values.flat() },
      { dtype: sol.dtype, values: sol.values.flat() },
      name,
      opts,
    );
  }
  if (user.type === "list" && sol.type === "list") {
    if (user.items.length !== sol.items.length) {
      return { equal: false, message: `\`${name}\` has ${user.items.length} elements, expected ${sol.items.length}.` };
    }
    if (sol.names?.length && !opts.ignore_names) {
      const un = user.names ?? [];
      const missing = sol.names.filter((n) => !un.includes(n));
      if (missing.length) return { equal: false, message: `\`${name}\` is missing element${missing.length > 1 ? "s" : ""} ${missing.map((m) => `\`${m}\``).join(", ")}.` };
      for (let i = 0; i < sol.items.length; i++) {
        const j = un.indexOf(sol.names[i]);
        const r = compareCanonical(user.items[j], sol.items[i], `${name}$${sol.names[i]}`, opts);
        if (!r.equal) return r;
      }
      return OK;
    }
    for (let i = 0; i < sol.items.length; i++) {
      const r = compareCanonical(user.items[i], sol.items[i], `${name}[[${i + 1}]]`, opts);
      if (!r.equal) return r;
    }
    return OK;
  }
  // Vector vs list of scalars (Python list of mixed numbers, R list) are compared as vectors.
  // A Python dict of scalars and an R named vector are the same idea, so names are kept.
  if (user.type === "list" && sol.type === "vector" && user.items.every((i) => i.type === "scalar")) {
    const vals = user.items.map((i) => (i as { value: Scalar }).value);
    return compareVectors({ dtype: sol.dtype, values: vals, names: user.names }, sol, name, opts);
  }
  if (user.type === "vector" && sol.type === "list" && sol.items.every((i) => i.type === "scalar")) {
    const vals = sol.items.map((i) => (i as { value: Scalar }).value);
    const dtype = (sol.items[0] as { dtype?: Dtype } | undefined)?.dtype ?? user.dtype;
    return compareVectors(user, { dtype, values: vals, names: sol.names }, name, opts);
  }
  if (user.type === "other" && sol.type === "other") {
    if (sol.repr.startsWith("could not serialize")) return { equal: false, message: `\`${name}\` could not be compared (content error: ${sol.repr}).` };
    return user.repr === sol.repr ? OK : { equal: false, message: `\`${name}\` does not match the expected object.` };
  }
  return { equal: false, message: `\`${name}\` is ${describeKind(user)}, expected ${describeKind(sol)}.` };
}

export function describeKind(c: Canonical): string {
  switch (c.type) {
    case "dataframe":
      return `a data frame (${c.nrow} rows)`;
    case "vector":
      return `a ${describeType(c.dtype)} vector of length ${c.values.length}`;
    case "matrix":
      return `a ${c.nrow} x ${c.ncol} matrix`;
    case "scalar":
      return `a single ${describeType(c.dtype)} value`;
    case "list":
      return `a list of ${c.items.length}`;
    case "other":
      return `an object of class ${c.class ?? "unknown"}`;
    case "missing":
      return "missing";
  }
}

/** Single number from a canonical value, for value_range checks. */
export function asNumber(c: Canonical): number | null {
  const n = coerce(normalizeCanonical(c));
  if (n.type === "scalar" && typeof n.value === "number") return n.value;
  if (n.type === "scalar" && typeof n.value === "boolean") return Number(n.value);
  if (n.type === "dataframe" && n.nrow === 1 && n.columns.length === 1) {
    const v = n.columns[0].values[0];
    return typeof v === "number" ? v : null;
  }
  return null;
}

export function columnNames(c: Canonical): string[] | null {
  const n = normalizeCanonical(c);
  return n.type === "dataframe" ? n.columns.map((col) => col.name) : null;
}
