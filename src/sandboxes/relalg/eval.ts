import { parse, RelAlgError, type Cond, type Expr, type Operand, type Program } from "./parse";

export type Value = number | string | null;

export interface Attr {
  name: string;
  qual?: string;
}

export interface Relation {
  attrs: Attr[];
  rows: Value[][];
}

export interface RelationData {
  columns: string[];
  rows: Value[][];
}

export interface Fixture {
  relations: Record<string, RelationData>;
}

export interface TreeNode {
  op: string;
  label: string;
  result: Relation;
  children: TreeNode[];
}

const key = (row: Value[]) => JSON.stringify(row);

function distinct(rows: Value[][]): Value[][] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = key(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function attrLabel(a: Attr): string {
  return a.qual ? `${a.qual}.${a.name}` : a.name;
}

/** Index of an attribute reference, with clear errors for unknown or ambiguous names. */
function resolve(attrs: Attr[], ref: { name: string; qual?: string }): number {
  const hits = attrs.map((a, i) => [a, i] as const).filter(([a]) => a.name === ref.name && (!ref.qual || a.qual === ref.qual));
  if (!hits.length) {
    const label = ref.qual ? `${ref.qual}.${ref.name}` : ref.name;
    throw new RelAlgError(`Unknown attribute ${label}. Available: ${attrs.map(attrLabel).join(", ")}.`);
  }
  if (hits.length > 1) {
    throw new RelAlgError(`Attribute ${ref.name} is ambiguous: write ${hits.map(([a]) => attrLabel(a)).join(" or ")}, or rename with ρ.`);
  }
  return hits[0][1];
}

function evalOperand(o: Operand, attrs: Attr[], row: Value[]): Value {
  switch (o.kind) {
    case "lit":
      return o.value;
    case "attr":
      return row[resolve(attrs, o)];
    case "arith": {
      const a = evalOperand(o.left, attrs, row);
      const b = evalOperand(o.right, attrs, row);
      if (a === null || b === null) return null;
      if (typeof a !== "number" || typeof b !== "number") throw new RelAlgError(`Arithmetic needs numbers, got ${JSON.stringify(a)} and ${JSON.stringify(b)}.`);
      return o.op === "+" ? a + b : o.op === "-" ? a - b : o.op === "*" ? a * b : a / b;
    }
  }
}

/** Three-valued logic: comparisons with null are unknown (null), and only true rows are kept. */
function evalCond(c: Cond, attrs: Attr[], row: Value[]): boolean | null {
  switch (c.kind) {
    case "const":
      return c.value;
    case "not": {
      const v = evalCond(c.arg, attrs, row);
      return v === null ? null : !v;
    }
    case "and": {
      const a = evalCond(c.left, attrs, row);
      const b = evalCond(c.right, attrs, row);
      if (a === false || b === false) return false;
      return a === null || b === null ? null : true;
    }
    case "or": {
      const a = evalCond(c.left, attrs, row);
      const b = evalCond(c.right, attrs, row);
      if (a === true || b === true) return true;
      return a === null || b === null ? null : false;
    }
    case "cmp": {
      const a = evalOperand(c.left, attrs, row);
      const b = evalOperand(c.right, attrs, row);
      if (a === null || b === null) return null;
      if (typeof a !== typeof b) {
        // Compare numbers stored as strings with numbers numerically, otherwise as text.
        const na = Number(a);
        const nb = Number(b);
        if (!Number.isNaN(na) && !Number.isNaN(nb)) return cmp(c.op, na, nb);
        return cmp(c.op, String(a), String(b));
      }
      return cmp(c.op, a, b);
    }
  }
}

function cmp(op: string, a: number | string, b: number | string): boolean {
  switch (op) {
    case "=":
      return a === b;
    case "<>":
      return a !== b;
    case "<":
      return a < b;
    case "<=":
      return a <= b;
    case ">":
      return a > b;
    case ">=":
      return a >= b;
  }
  throw new RelAlgError(`Unknown comparison ${op}.`);
}

function condLabel(c: Cond): string {
  const o = (x: Operand): string =>
    x.kind === "lit" ? (typeof x.value === "string" ? `'${x.value}'` : String(x.value)) : x.kind === "attr" ? (x.qual ? `${x.qual}.${x.name}` : x.name) : `${o(x.left)} ${x.op} ${o(x.right)}`;
  switch (c.kind) {
    case "const":
      return String(c.value);
    case "not":
      return `¬(${condLabel(c.arg)})`;
    case "and":
      return `${condLabel(c.left)} ∧ ${condLabel(c.right)}`;
    case "or":
      return `(${condLabel(c.left)} ∨ ${condLabel(c.right)})`;
    case "cmp":
      return `${o(c.left)} ${c.op === "<>" ? "≠" : c.op} ${o(c.right)}`;
  }
}

function checkCompatible(op: string, l: Relation, r: Relation) {
  if (l.attrs.length !== r.attrs.length)
    throw new RelAlgError(`${op} needs relations with the same attributes: left has (${l.attrs.map((a) => a.name).join(", ")}), right has (${r.attrs.map((a) => a.name).join(", ")}).`);
  const ln = l.attrs.map((a) => a.name).join(",");
  const rn = r.attrs.map((a) => a.name).join(",");
  if (ln !== rn)
    throw new RelAlgError(`${op} needs the same attribute names in the same order: (${ln.replace(/,/g, ", ")}) vs (${rn.replace(/,/g, ", ")}). Use π or ρ to align them.`);
}

function concatAttrs(l: Relation, r: Relation): Attr[] {
  const attrs = [...l.attrs, ...r.attrs];
  for (let i = 0; i < attrs.length; i++)
    for (let j = i + 1; j < attrs.length; j++)
      if (attrs[i].name === attrs[j].name && attrs[i].qual === attrs[j].qual)
        throw new RelAlgError(`Both sides have ${attrLabel(attrs[i])}: rename one side with ρ (for example ρ[S](${attrs[i].qual ?? "R"})).`);
  return attrs;
}

export class Evaluator {
  private env = new Map<string, Relation>();
  constructor(fixture: Fixture) {
    for (const [name, data] of Object.entries(fixture.relations)) {
      this.env.set(name, { attrs: data.columns.map((c) => ({ name: c, qual: name })), rows: distinct(data.rows) });
    }
  }

  relationNames(): string[] {
    return [...this.env.keys()];
  }

  run(src: string | Program): { result: Relation; tree: TreeNode; steps: { name: string; tree: TreeNode }[] } {
    const prog = typeof src === "string" ? parse(src) : src;
    const steps: { name: string; tree: TreeNode }[] = [];
    for (const a of prog.assignments) {
      const tree = this.eval(a.expr);
      // A named intermediate result is a new relation: its attributes are qualified by the new name.
      this.env.set(a.name, { attrs: tree.result.attrs.map((x) => ({ name: x.name, qual: a.name })), rows: tree.result.rows });
      steps.push({ name: a.name, tree });
    }
    const tree = this.eval(prog.result);
    return { result: tree.result, tree, steps };
  }

  eval(e: Expr): TreeNode {
    switch (e.kind) {
      case "rel": {
        const r = this.env.get(e.name);
        if (!r) throw new RelAlgError(`Unknown relation ${e.name}. Relations: ${[...this.env.keys()].join(", ")}.`);
        return { op: "rel", label: e.name, result: r, children: [] };
      }
      case "select": {
        const c = this.eval(e.arg);
        const rows = c.result.rows.filter((row) => evalCond(e.cond, c.result.attrs, row) === true);
        return { op: "σ", label: `σ ${condLabel(e.cond)}`, result: { attrs: c.result.attrs, rows }, children: [c] };
      }
      case "project": {
        const c = this.eval(e.arg);
        const idx = e.attrs.map((a) => resolve(c.result.attrs, a));
        const attrs = idx.map((i) => c.result.attrs[i]);
        const labels = attrs.map(attrLabel);
        const dup = labels.find((n, i) => labels.indexOf(n) !== i);
        if (dup) throw new RelAlgError(`The projection lists ${dup} twice.`);
        const rows = distinct(c.result.rows.map((row) => idx.map((i) => row[i])));
        return { op: "π", label: `π ${e.attrs.map((a) => (a.qual ? `${a.qual}.${a.name}` : a.name)).join(", ")}`, result: { attrs, rows }, children: [c] };
      }
      case "rename": {
        const c = this.eval(e.arg);
        let attrs = c.result.attrs.map((a) => ({ ...a }));
        const s = e.spec;
        if (s.attrs) {
          if (s.attrs.length !== attrs.length) throw new RelAlgError(`ρ[${s.relation}(...)] gives ${s.attrs.length} names for ${attrs.length} attributes.`);
          attrs = s.attrs.map((n) => ({ name: n, qual: s.relation }));
        } else if (s.relation) {
          attrs = attrs.map((a) => ({ name: a.name, qual: s.relation }));
        }
        for (const [from, to] of s.pairs ?? []) {
          const i = resolve(attrs, { name: from });
          attrs[i] = { ...attrs[i], name: to };
        }
        const label = s.pairs ? `ρ ${s.pairs.map(([a, b]) => `${a}→${b}`).join(", ")}` : `ρ ${s.relation}${s.attrs ? `(${s.attrs.join(", ")})` : ""}`;
        return { op: "ρ", label, result: { attrs, rows: c.result.rows }, children: [c] };
      }
      case "union":
      case "intersect":
      case "minus": {
        const l = this.eval(e.left);
        const r = this.eval(e.right);
        const sym = { union: "∪", intersect: "∩", minus: "−" }[e.kind];
        checkCompatible(sym, l.result, r.result);
        const rk = new Set(r.result.rows.map(key));
        const rows =
          e.kind === "union"
            ? distinct([...l.result.rows, ...r.result.rows])
            : l.result.rows.filter((row) => (e.kind === "intersect" ? rk.has(key(row)) : !rk.has(key(row))));
        return { op: sym, label: sym, result: { attrs: l.result.attrs, rows }, children: [l, r] };
      }
      case "cross": {
        const l = this.eval(e.left);
        const r = this.eval(e.right);
        const attrs = concatAttrs(l.result, r.result);
        const rows = l.result.rows.flatMap((a) => r.result.rows.map((b) => [...a, ...b]));
        return { op: "×", label: "×", result: { attrs, rows }, children: [l, r] };
      }
      case "join":
      case "ljoin":
      case "rjoin":
      case "fjoin":
        return this.join(e);
      case "div": {
        const l = this.eval(e.left);
        const r = this.eval(e.right);
        const lNames = l.result.attrs.map((a) => a.name);
        const rIdx = r.result.attrs.map((a) => {
          const i = lNames.indexOf(a.name);
          if (i < 0) throw new RelAlgError(`÷: the divisor's attribute ${a.name} is not in the dividend (${lNames.join(", ")}).`);
          return i;
        });
        const keep = lNames.map((_, i) => i).filter((i) => !rIdx.includes(i));
        if (!keep.length) throw new RelAlgError("÷: the dividend must have attributes that the divisor does not have.");
        const have = new Set(l.result.rows.map(key));
        const candidates = distinct(l.result.rows.map((row) => keep.map((i) => row[i])));
        const rows = candidates.filter((t) =>
          r.result.rows.every((s) => {
            const full: Value[] = new Array(lNames.length);
            keep.forEach((i, k) => (full[i] = t[k]));
            rIdx.forEach((i, k) => (full[i] = s[k]));
            return have.has(key(full));
          }),
        );
        return { op: "÷", label: "÷", result: { attrs: keep.map((i) => l.result.attrs[i]), rows }, children: [l, r] };
      }
    }
  }

  private join(e: Extract<Expr, { kind: "join" | "ljoin" | "rjoin" | "fjoin" }>): TreeNode {
    const l = this.eval(e.left);
    const r = this.eval(e.right);
    const sym = { join: "⋈", ljoin: "⟕", rjoin: "⟖", fjoin: "⟗" }[e.kind];
    const L = l.result;
    const R = r.result;
    let attrs: Attr[];
    let match: (a: Value[], b: Value[]) => boolean;
    let combine: (a: Value[] | null, b: Value[] | null) => Value[];
    if (e.cond) {
      attrs = concatAttrs(L, R);
      const cond = e.cond;
      match = (a, b) => evalCond(cond, attrs, [...a, ...b]) === true;
      combine = (a, b) => [...(a ?? L.attrs.map(() => null)), ...(b ?? R.attrs.map(() => null))];
    } else {
      // Natural join on attributes with the same name; one copy of each shared attribute.
      const shared = L.attrs.map((a, i) => [i, R.attrs.findIndex((b) => b.name === a.name)] as const).filter(([, j]) => j >= 0);
      const rOnly = R.attrs.map((_, j) => j).filter((j) => !shared.some(([, k]) => k === j));
      attrs = [...L.attrs, ...rOnly.map((j) => R.attrs[j])];
      match = (a, b) => shared.every(([i, j]) => a[i] !== null && a[i] === b[j]);
      combine = (a, b) => {
        const left = a ?? L.attrs.map((_, i) => {
          const s = shared.find(([k]) => k === i);
          return s && b ? b[s[1]] : null;
        });
        return [...left, ...rOnly.map((j) => (b ? b[j] : null))];
      };
    }
    const rows: Value[][] = [];
    const rMatched = new Set<number>();
    for (const a of L.rows) {
      let any = false;
      R.rows.forEach((b, j) => {
        if (match(a, b)) {
          rows.push(combine(a, b));
          rMatched.add(j);
          any = true;
        }
      });
      if (!any && (e.kind === "ljoin" || e.kind === "fjoin")) rows.push(combine(a, null));
    }
    if (e.kind === "rjoin" || e.kind === "fjoin") R.rows.forEach((b, j) => !rMatched.has(j) && rows.push(combine(null, b)));
    const label = e.cond ? `${sym} ${condLabel(e.cond)}` : sym;
    return { op: sym, label, result: { attrs, rows: distinct(rows) }, children: [l, r] };
  }
}

export function evaluate(fixture: Fixture, src: string) {
  return new Evaluator(fixture).run(src);
}

/* ------------------------------------------------------------------ */
/* Comparison                                                           */
/* ------------------------------------------------------------------ */

export interface CompareResult {
  equal: boolean;
  message: string;
}

/** Compares two relations as sets of tuples, matching attributes by name (order does not matter). */
export function compareRelations(user: Relation, expected: Relation): CompareResult {
  const un = user.attrs.map((a) => a.name);
  const en = expected.attrs.map((a) => a.name);
  const missing = en.filter((n) => !un.includes(n));
  const extra = un.filter((n) => !en.includes(n));
  if (missing.length || extra.length) {
    return {
      equal: false,
      message: [
        missing.length ? `The result lacks attribute${missing.length > 1 ? "s" : ""} ${missing.join(", ")}.` : "",
        extra.length ? `It has extra attribute${extra.length > 1 ? "s" : ""} ${extra.join(", ")}: project them away with π.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    };
  }
  if (new Set(un).size !== un.length) return { equal: false, message: "The result has two attributes with the same name: rename or project." };
  const order = en.map((n) => un.indexOf(n));
  const urows = new Set(user.rows.map((r) => key(order.map((i) => r[i]))));
  const erows = new Set(expected.rows.map(key));
  const lacking = [...erows].filter((k) => !urows.has(k));
  const surplus = [...urows].filter((k) => !erows.has(k));
  if (!lacking.length && !surplus.length) return { equal: true, message: `Correct: ${erows.size} tuple${erows.size === 1 ? "" : "s"}.` };
  const fmt = (k: string) => `(${(JSON.parse(k) as Value[]).map((v) => (v === null ? "null" : typeof v === "string" ? `'${v}'` : v)).join(", ")})`;
  return {
    equal: false,
    message:
      `The result has ${urows.size} tuple${urows.size === 1 ? "" : "s"}, expected ${erows.size}.` +
      (lacking.length ? ` Missing, for example ${fmt(lacking[0])}.` : "") +
      (surplus.length ? ` Not expected, for example ${fmt(surplus[0])}.` : ""),
  };
}
