/**
 * Brute-force reference implementations, written from the definitions and independent of fd.ts.
 * Used by tests and by `validate:content` to cross-check the fast algorithms.
 */
import type { NormalForm } from "./fd";

type M = { l: number; r: number };

/** Closure by applying FDs in rounds until nothing changes. */
export function bruteClosure(x: number, fds: M[]): number {
  let c = x;
  for (;;) {
    let next = c;
    for (const f of fds) if ((f.l & c) === f.l) next |= f.r;
    if (next === c) return c;
    c = next;
  }
}

/** All minimal superkeys by enumerating every subset. */
export function bruteKeys(all: number, fds: M[]): number[] {
  const supers: number[] = [];
  for (let s = 0; s <= all; s++) if ((s & all) === s && (bruteClosure(s, fds) & all) === all) supers.push(s);
  return supers.filter((s) => !supers.some((t) => t !== s && (t & s) === t)).sort((a, b) => a - b);
}

/** Highest normal form from the definitions, over every implied FD X -> A. */
export function bruteNormalForm(all: number, fds: M[]): NormalForm {
  const keys = bruteKeys(all, fds);
  const prime = keys.reduce((a, k) => a | k, 0);
  const implied: M[] = [];
  for (let x = 1; x <= all; x++) {
    if ((x & all) !== x) continue;
    const c = bruteClosure(x, fds) & all;
    for (let b = c & ~x; b; b &= b - 1) implied.push({ l: x, r: b & -b });
  }
  const superkey = (x: number) => (bruteClosure(x, fds) & all) === all;
  const partial = implied.some((f) => !(f.r & prime) && keys.some((k) => (f.l & k) === f.l && f.l !== k));
  if (partial) return "1NF";
  if (implied.some((f) => !superkey(f.l) && !(f.r & prime))) return "2NF";
  if (implied.some((f) => !superkey(f.l))) return "3NF";
  return "BCNF";
}
