import { bruteClosure, bruteKeys, bruteNormalForm } from "./brute";
import { equivalentMask, losslessMask, normalFormMask, preservesMask, projectMask, Universe } from "./fd";
import { generate, PRESETS, solve, type GeneratorSpec } from "./generator";
import { gradeQuestion, modelAnswer } from "./grade";
import type { DbGenerator } from "../../content/schemas";

/** Resolves an item's generator settings to a full spec (preset values overridden by explicit ones). */
export function resolveSpec(g: DbGenerator): GeneratorSpec | null {
  const preset = g.preset ? PRESETS.find((p) => p.id === g.preset || String(p.level) === g.preset) : undefined;
  if (g.preset && !preset) return null;
  const base = preset?.spec;
  const attributes = g.attributes ?? base?.attributes;
  const fds = g.fds ?? base?.fds;
  const ask = g.ask ?? base?.ask;
  if (!attributes || !fds || !ask) return null;
  return { attributes, fds, ask, max_lhs: g.max_lhs ?? base?.max_lhs, max_rhs: g.max_rhs ?? base?.max_rhs };
}

/**
 * Generates `n` problems and checks every computed answer against brute force and the definitions.
 * Returns problems found (empty when everything agrees).
 */
export function selfCheck(spec: GeneratorSpec, n = 1000): string[] {
  const problems: string[] = [];
  for (let seed = 1; seed <= n && problems.length < 5; seed++) {
    const p = generate(spec, seed);
    const u = new Universe(p.attrs);
    const fds = p.fds.map((f) => u.fd(f));
    const all = u.all;
    const a = solve(p);
    const bad = (what: string) => problems.push(`seed ${seed}: ${what}`);
    if (u.mask(a.closure) !== bruteClosure(u.mask(p.closureOf), fds)) bad("closure differs from brute force");
    const keys = a.candidate_keys.map((k) => u.mask(k)).sort((x, y) => x - y);
    if (JSON.stringify(keys) !== JSON.stringify(bruteKeys(all, fds))) bad("candidate keys differ from brute force");
    if (a.highest_normal_form !== bruteNormalForm(all, fds)) bad("normal form differs from the definition");
    if (!equivalentMask(a.minimal_cover.map((f) => u.fd(f)), fds)) bad("minimal cover is not equivalent");
    const bcnf = a.bcnf_decomposition.map((d) => u.mask(d));
    if (bcnf.reduce((x, y) => x | y, 0) !== all || !losslessMask(all, bcnf, fds, p.attrs.length)) bad("BCNF decomposition is not a lossless cover");
    if (bcnf.some((r) => bruteNormalForm(r, projectMask(r, fds)) !== "BCNF")) bad("BCNF decomposition has a part not in BCNF");
    const nf3 = a["3nf_synthesis"].map((d) => u.mask(d));
    if (nf3.reduce((x, y) => x | y, 0) !== all || !losslessMask(all, nf3, fds, p.attrs.length) || !preservesMask(nf3, fds)) bad("3NF synthesis is not lossless and preserving");
    if (nf3.some((r) => ["1NF", "2NF"].includes(normalFormMask(r, projectMask(r, fds)).form))) bad("3NF synthesis has a part below 3NF");
    for (const q of p.ask) if (!gradeQuestion(p, q, modelAnswer(p, q, a), a).passed) bad(`model answer for ${q} does not grade as correct`);
  }
  return problems;
}
