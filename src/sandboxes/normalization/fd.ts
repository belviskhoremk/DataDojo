/**
 * Functional dependency theory on a small universe of attributes.
 *
 * Attribute sets are bitmasks over the schema's attribute list (at most 24 attributes), which keeps
 * the exponential algorithms (keys, projections, decompositions) fast for practice-sized schemas.
 */

export interface FD {
  lhs: string[];
  rhs: string[];
}

export interface Schema {
  attrs: string[];
  fds: FD[];
}

export type NormalForm = "1NF" | "2NF" | "3NF" | "BCNF";
export const NORMAL_FORMS: NormalForm[] = ["1NF", "2NF", "3NF", "BCNF"];

/** Internal form: masks over a fixed attribute order. */
export interface MFD {
  l: number;
  r: number;
}

export class Universe {
  readonly attrs: string[];
  private index: Map<string, number>;
  constructor(attrs: string[]) {
    if (attrs.length > 24) throw new Error("At most 24 attributes are supported.");
    if (new Set(attrs).size !== attrs.length) throw new Error("Attribute names must be unique.");
    this.attrs = [...attrs];
    this.index = new Map(attrs.map((a, i) => [a, i]));
  }
  get all(): number {
    return (1 << this.attrs.length) - 1;
  }
  mask(names: Iterable<string>): number {
    let m = 0;
    for (const n of names) {
      const i = this.index.get(n);
      if (i === undefined) throw new Error(`Unknown attribute "${n}".`);
      m |= 1 << i;
    }
    return m;
  }
  names(mask: number): string[] {
    const out: string[] = [];
    for (let i = 0; i < this.attrs.length; i++) if (mask & (1 << i)) out.push(this.attrs[i]);
    return out;
  }
  fd(f: FD): MFD {
    return { l: this.mask(f.lhs), r: this.mask(f.rhs) };
  }
  unfd(f: MFD): FD {
    return { lhs: this.names(f.l), rhs: this.names(f.r) };
  }
}

export const popcount = (m: number): number => {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
};
export const isSubset = (a: number, b: number) => (a & b) === a;

/** Attribute closure X+ (linear-style fixpoint over the FD list). */
export function closureMask(x: number, fds: MFD[]): number {
  let c = x;
  const used = new Array(fds.length).fill(false);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < fds.length; i++) {
      if (used[i]) continue;
      if (isSubset(fds[i].l, c)) {
        used[i] = true;
        if ((c | fds[i].r) !== c) {
          c |= fds[i].r;
          changed = true;
        }
      }
    }
  }
  return c;
}

export function impliesMask(fds: MFD[], f: MFD): boolean {
  return isSubset(f.r, closureMask(f.l, fds));
}

export function equivalentMask(a: MFD[], b: MFD[]): boolean {
  return a.every((f) => impliesMask(b, f)) && b.every((f) => impliesMask(a, f));
}

/** Singleton right sides, no extraneous left attributes, no redundant FDs. Deterministic order. */
export function minimalCoverMask(fds: MFD[]): MFD[] {
  let g: MFD[] = [];
  for (const f of fds) for (let b = f.r & ~f.l; b; b &= b - 1) g.push({ l: f.l, r: b & -b });
  // Remove extraneous attributes from left sides.
  g = g.map((f) => {
    let l = f.l;
    for (let b = f.l; b; b &= b - 1) {
      const bit = b & -b;
      const smaller = l & ~bit;
      if (smaller && isSubset(f.r, closureMask(smaller, g))) l = smaller;
    }
    return { l, r: f.r };
  });
  // Deduplicate, then drop redundant FDs.
  const seen = new Set<string>();
  g = g.filter((f) => {
    const k = `${f.l}:${f.r}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  for (let i = 0; i < g.length; ) {
    const rest = g.filter((_, j) => j !== i);
    if (impliesMask(rest, g[i])) g = rest;
    else i++;
  }
  return g;
}

/**
 * All candidate keys. Attributes that never appear on a right side are in every key; attributes that
 * appear only on right sides are in none. The rest is searched by increasing size with superset pruning.
 */
export function candidateKeysMask(all: number, fds: MFD[]): number[] {
  let onLeft = 0;
  let onRight = 0;
  for (const f of fds) {
    onLeft |= f.l & all;
    onRight |= f.r & ~f.l & all;
  }
  const core = all & ~onRight;
  const middle = onLeft & onRight;
  if (closureMask(core, fds) === all) return [core];
  const bits: number[] = [];
  for (let b = middle; b; b &= b - 1) bits.push(b & -b);
  const keys: number[] = [];
  // Enumerate subsets of the middle attributes ordered by size.
  const subsets: number[] = [];
  for (let s = 0; s < 1 << bits.length; s++) subsets.push(s);
  subsets.sort((a, b) => popcount(a) - popcount(b) || a - b);
  for (const s of subsets) {
    let m = core;
    for (let i = 0; i < bits.length; i++) if (s & (1 << i)) m |= bits[i];
    if (keys.some((k) => isSubset(k, m))) continue;
    if (closureMask(m, fds) === all) keys.push(m);
  }
  return keys.sort((a, b) => popcount(a) - popcount(b) || a - b);
}

export function isSuperkey(x: number, all: number, fds: MFD[]): boolean {
  return isSubset(all, closureMask(x, fds));
}

/** FDs that hold on a sub-schema: X -> (X+ ∩ R) - X for every subset X of R, reduced to a minimal cover. */
export function projectMask(r: number, fds: MFD[]): MFD[] {
  const out: MFD[] = [];
  for (let x = r; ; x = (x - 1) & r) {
    if (x) {
      const rhs = closureMask(x, fds) & r & ~x;
      if (rhs) out.push({ l: x, r: rhs });
    }
    if (x === 0) break;
  }
  return minimalCoverMask(out);
}

export interface NormalFormReport {
  form: NormalForm;
  keys: number[];
  prime: number;
  /** The FD that breaks the next normal form, if any. */
  violation?: { fd: MFD; breaks: NormalForm; reason: string };
}

/** Highest normal form of relation `all` under `fds` (1NF is assumed for atomic values). */
export function normalFormMask(all: number, fds: MFD[], u?: Universe): NormalFormReport {
  const fmt = (m: number) => (u ? u.names(m).join("") : m.toString(2));
  const keys = candidateKeysMask(all, fds);
  const prime = keys.reduce((a, k) => a | k, 0);
  const cover = minimalCoverMask(fds.map((f) => ({ l: f.l & all, r: f.r & all })).filter((f) => f.r));
  // 2NF: no non-prime attribute depends on a proper subset of a key.
  for (const k of keys) {
    for (let s = (k - 1) & k; s; s = (s - 1) & k) {
      const partial = closureMask(s, fds) & all & ~prime & ~s;
      if (partial) {
        return {
          form: "1NF",
          keys,
          prime,
          violation: {
            fd: { l: s, r: partial },
            breaks: "2NF",
            reason: `${fmt(s)} is a proper part of the key ${fmt(k)} and determines the non-prime ${fmt(partial)}.`,
          },
        };
      }
    }
  }
  // 3NF: every non-trivial X -> A has X superkey or A prime.
  for (const f of cover) {
    if (!isSuperkey(f.l, all, fds) && !isSubset(f.r, prime)) {
      return {
        form: "2NF",
        keys,
        prime,
        violation: { fd: f, breaks: "3NF", reason: `${fmt(f.l)} -> ${fmt(f.r)}: ${fmt(f.l)} is not a superkey and ${fmt(f.r)} is not prime.` },
      };
    }
  }
  for (const f of cover) {
    if (!isSuperkey(f.l, all, fds)) {
      return {
        form: "3NF",
        keys,
        prime,
        violation: { fd: f, breaks: "BCNF", reason: `${fmt(f.l)} -> ${fmt(f.r)}: ${fmt(f.l)} is not a superkey.` },
      };
    }
  }
  return { form: "BCNF", keys, prime };
}

/** Chase test: is the decomposition of `all` into `parts` lossless under `fds`? */
export function losslessMask(all: number, parts: number[], fds: MFD[], nAttrs: number): boolean {
  // Tableau: row i, column j holds 0 (distinguished a_j) or i + 1 (b_ij).
  const rows = parts.map((p, i) => Array.from({ length: nAttrs }, (_, j) => (p & (1 << j) ? 0 : i + 1)));
  const cols: number[] = [];
  for (let j = 0; j < nAttrs; j++) if (all & (1 << j)) cols.push(j);
  const cover = fds.flatMap((f) => {
    const out: MFD[] = [];
    for (let b = f.r & ~f.l; b; b &= b - 1) out.push({ l: f.l, r: b & -b });
    return out;
  });
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of cover) {
      const lcols = cols.filter((j) => f.l & (1 << j));
      const rcol = Math.log2(f.r);
      const groups = new Map<string, number[]>();
      rows.forEach((row, i) => {
        const key = lcols.map((j) => row[j]).join(",");
        const g = groups.get(key);
        if (g) g.push(i);
        else groups.set(key, [i]);
      });
      for (const g of groups.values()) {
        if (g.length < 2) continue;
        const symbols = new Set(g.map((i) => rows[i][rcol]));
        if (symbols.size < 2) continue;
        // Equate the symbols: a distinguished value (0) wins; rename every occurrence in the column.
        const target = Math.min(...symbols);
        for (const row of rows) {
          if (symbols.has(row[rcol]) && row[rcol] !== target) {
            row[rcol] = target;
            changed = true;
          }
        }
      }
    }
    if (rows.some((row) => cols.every((j) => row[j] === 0))) return true;
  }
  return rows.some((row) => cols.every((j) => row[j] === 0));
}

/** Is every FD of `fds` implied by the union of its projections onto `parts`? */
export function preservesMask(parts: number[], fds: MFD[]): boolean {
  return fds.every((f) => {
    let z = f.l;
    let changed = true;
    while (changed) {
      changed = false;
      for (const p of parts) {
        const add = closureMask(z & p, fds) & p;
        if ((z | add) !== z) {
          z |= add;
          changed = true;
        }
      }
    }
    return isSubset(f.r, z);
  });
}

/** Bernstein's 3NF synthesis: lossless, dependency preserving, every part in 3NF. */
export function synthesize3NFMask(all: number, fds: MFD[]): number[] {
  const cover = minimalCoverMask(fds);
  const byLhs = new Map<number, number>();
  for (const f of cover) byLhs.set(f.l, (byLhs.get(f.l) ?? 0) | f.r);
  let parts = [...byLhs.entries()].map(([l, r]) => l | r);
  // Attributes in no FD still belong to the schema; they end up in the key relation.
  const keys = candidateKeysMask(all, fds);
  if (!parts.some((p) => keys.some((k) => isSubset(k, p)))) parts.push(keys[0]);
  parts = parts.filter((p, i) => !parts.some((q, j) => j !== i && isSubset(p, q) && (p !== q || j < i)));
  return parts.sort((a, b) => a - b);
}

/** BCNF decomposition by repeatedly splitting on a violating FD (smallest left side first). */
export function decomposeBCNFMask(all: number, fds: MFD[]): number[] {
  const done: number[] = [];
  const todo = [all];
  while (todo.length) {
    const r = todo.pop()!;
    let split: [number, number] | null = null;
    const subsets: number[] = [];
    for (let x = (r - 1) & r; x; x = (x - 1) & r) subsets.push(x);
    subsets.sort((a, b) => popcount(a) - popcount(b) || a - b);
    for (const x of subsets) {
      const c = closureMask(x, fds) & r;
      if (c !== x && c !== r) {
        split = [c, x | (r & ~c)];
        break;
      }
    }
    if (split) todo.push(split[1], split[0]);
    else done.push(r);
  }
  return done
    .filter((p, i) => !done.some((q, j) => j !== i && isSubset(p, q) && (p !== q || j < i)))
    .sort((a, b) => a - b);
}

/* ------------------------------------------------------------------ */
/* Name-based wrappers                                                  */
/* ------------------------------------------------------------------ */

export function closure(schema: Schema, x: string[]): string[] {
  const u = new Universe(schema.attrs);
  return u.names(closureMask(u.mask(x), schema.fds.map((f) => u.fd(f))));
}

export function candidateKeys(schema: Schema): string[][] {
  const u = new Universe(schema.attrs);
  return candidateKeysMask(u.all, schema.fds.map((f) => u.fd(f))).map((k) => u.names(k));
}

export function minimalCover(schema: Schema): FD[] {
  const u = new Universe(schema.attrs);
  return minimalCoverMask(schema.fds.map((f) => u.fd(f))).map((f) => u.unfd(f));
}

export function highestNormalForm(schema: Schema): { form: NormalForm; reason?: string } {
  const u = new Universe(schema.attrs);
  const rep = normalFormMask(u.all, schema.fds.map((f) => u.fd(f)), u);
  return { form: rep.form, reason: rep.violation?.reason };
}

export function synthesize3NF(schema: Schema): string[][] {
  const u = new Universe(schema.attrs);
  return synthesize3NFMask(u.all, schema.fds.map((f) => u.fd(f))).map((p) => u.names(p));
}

export function decomposeBCNF(schema: Schema): string[][] {
  const u = new Universe(schema.attrs);
  return decomposeBCNFMask(u.all, schema.fds.map((f) => u.fd(f))).map((p) => u.names(p));
}

/* ------------------------------------------------------------------ */
/* Parsing and formatting                                               */
/* ------------------------------------------------------------------ */

/**
 * Splits an attribute list. "A, B, C" and "A B C" give names; "ABC" (no separators) gives single
 * letters when every attribute of the universe is one character long.
 */
export function parseAttrList(s: string, attrs?: string[]): string[] {
  const t = s.replace(/[{}()[\]]/g, " ").trim();
  if (!t) return [];
  if (/[,\s]/.test(t)) return t.split(/[,\s]+/).filter(Boolean);
  if (!attrs || attrs.every((a) => a.length === 1)) return [...t];
  return [t];
}

/** Parses "AB -> C; C -> D" or one FD per line. Arrows: ->, →, =>. */
export function parseFDs(s: string, attrs?: string[]): FD[] {
  return s
    .split(/[;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /^(.*?)\s*(?:->|→|=>)\s*(.*)$/.exec(line);
      if (!m) throw new Error(`"${line}" is not a functional dependency (use A B -> C).`);
      const lhs = parseAttrList(m[1], attrs);
      const rhs = parseAttrList(m[2], attrs);
      if (!lhs.length || !rhs.length) throw new Error(`"${line}" needs attributes on both sides.`);
      return { lhs, rhs };
    });
}

const join = (a: string[]) => (a.every((x) => x.length === 1) ? a.join("") : a.join(", "));
export function formatSet(a: string[]): string {
  return `{${join(a)}}`;
}
export function formatFD(f: FD): string {
  return `${join(f.lhs)} -> ${join(f.rhs)}`;
}
