import { mulberry32 } from "../../planner/rng";
import {
  candidateKeysMask,
  closureMask,
  decomposeBCNFMask,
  losslessMask,
  minimalCoverMask,
  normalFormMask,
  preservesMask,
  synthesize3NFMask,
  Universe,
  type FD,
  type MFD,
  type NormalForm,
} from "./fd";

export const QUESTIONS = [
  "closure",
  "candidate_keys",
  "highest_normal_form",
  "minimal_cover",
  "lossless",
  "dependency_preserving",
  "bcnf_decomposition",
  "3nf_synthesis",
] as const;
export type Question = (typeof QUESTIONS)[number];

export interface GeneratorSpec {
  /** Inclusive range of attribute counts. */
  attributes: [number, number];
  /** Inclusive range of FD counts. */
  fds: [number, number];
  /** Largest left side. */
  max_lhs?: number;
  /** Largest right side. */
  max_rhs?: number;
  ask: Question[];
}

export interface Preset {
  id: string;
  level: number;
  title: string;
  description: string;
  spec: GeneratorSpec;
}

export const PRESETS: Preset[] = [
  {
    id: "warmup",
    level: 1,
    title: "Warm-up",
    description: "Four attributes, three simple FDs: closures and keys.",
    spec: { attributes: [4, 4], fds: [3, 3], max_lhs: 1, max_rhs: 1, ask: ["closure", "candidate_keys"] },
  },
  {
    id: "keys",
    level: 2,
    title: "Keys and normal forms",
    description: "Five attributes, composite left sides: keys and the highest normal form.",
    spec: { attributes: [5, 5], fds: [3, 4], max_lhs: 2, max_rhs: 1, ask: ["closure", "candidate_keys", "highest_normal_form"] },
  },
  {
    id: "cover",
    level: 3,
    title: "Minimal cover",
    description: "Redundant FDs and extraneous attributes to remove.",
    spec: { attributes: [5, 6], fds: [4, 5], max_lhs: 2, max_rhs: 2, ask: ["minimal_cover", "candidate_keys", "highest_normal_form"] },
  },
  {
    id: "decomp",
    level: 4,
    title: "Is this decomposition good?",
    description: "Test a given decomposition for lossless join and dependency preservation.",
    spec: { attributes: [5, 6], fds: [4, 5], max_lhs: 2, max_rhs: 2, ask: ["candidate_keys", "lossless", "dependency_preserving"] },
  },
  {
    id: "bcnf",
    level: 5,
    title: "Decompose to BCNF",
    description: "Six or seven attributes: normal form, then a lossless BCNF decomposition.",
    spec: { attributes: [6, 7], fds: [5, 6], max_lhs: 2, max_rhs: 2, ask: ["candidate_keys", "highest_normal_form", "bcnf_decomposition"] },
  },
  {
    id: "exam",
    level: 6,
    title: "Exam style",
    description: "Seven or eight attributes, several keys: the full workflow including 3NF synthesis.",
    spec: {
      attributes: [7, 8],
      fds: [6, 8],
      max_lhs: 3,
      max_rhs: 2,
      ask: ["closure", "candidate_keys", "highest_normal_form", "minimal_cover", "3nf_synthesis", "bcnf_decomposition"],
    },
  },
];

export interface Problem {
  seed: number;
  attrs: string[];
  fds: FD[];
  ask: Question[];
  /** Attribute set whose closure is asked. */
  closureOf: string[];
  /** Decomposition to test for lossless join and dependency preservation. */
  decomposition: string[][];
}

export interface Answers {
  closure: string[];
  candidate_keys: string[][];
  highest_normal_form: NormalForm;
  normal_form_reason?: string;
  minimal_cover: FD[];
  lossless: boolean;
  dependency_preserving: boolean;
  bcnf_decomposition: string[][];
  "3nf_synthesis": string[][];
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWX";

function randInt(rng: () => number, lo: number, hi: number) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function randomSubset(rng: () => number, n: number, size: number, exclude = 0): number {
  const pool: number[] = [];
  for (let i = 0; i < n; i++) if (!(exclude & (1 << i))) pool.push(i);
  let m = 0;
  for (let k = 0; k < size && pool.length; k++) {
    const j = Math.floor(rng() * pool.length);
    m |= 1 << pool.splice(j, 1)[0];
  }
  return m;
}

/** A seeded problem. The same spec and seed always give the same problem. */
export function generate(spec: GeneratorSpec, seed: number): Problem {
  const rng = mulberry32(seed >>> 0);
  const maxL = spec.max_lhs ?? 2;
  const maxR = spec.max_rhs ?? 2;
  const decomposes = spec.ask.some((q) => q === "bcnf_decomposition" || q === "3nf_synthesis");
  // Spread practice over the normal forms: the seed picks a target, then schemas are drawn until one matches.
  const targets: NormalForm[] = decomposes ? ["1NF", "2NF", "3NF"] : spec.ask.includes("highest_normal_form") ? ["1NF", "2NF", "3NF", "BCNF"] : [];
  const target = targets.length ? targets[Math.floor(rng() * targets.length)] : undefined;
  let best: { attrs: string[]; fds: MFD[] } | null = null;
  for (let attempt = 0; attempt < 200; attempt++) {
    const n = randInt(rng, spec.attributes[0], spec.attributes[1]);
    const m = randInt(rng, spec.fds[0], spec.fds[1]);
    const attrs = [...LETTERS.slice(0, n)];
    const all = (1 << n) - 1;
    const fds: MFD[] = [];
    const seen = new Set<string>();
    for (let i = 0, guard = 0; i < m && guard < 200; guard++) {
      const l = randomSubset(rng, n, randInt(rng, 1, maxL));
      const r = randomSubset(rng, n, randInt(rng, 1, maxR), l);
      if (!r) continue;
      const key = `${l}:${r}`;
      if (seen.has(key)) continue;
      seen.add(key);
      fds.push({ l, r });
      i++;
    }
    const keys = candidateKeysMask(all, fds);
    const keyOk = keys.every((k) => k !== all);
    if (!keyOk) continue;
    best ??= { attrs, fds };
    if (!target || normalFormMask(all, fds).form === target) {
      best = { attrs, fds };
      break;
    }
  }
  const { attrs, fds } = best!;
  const n = attrs.length;
  const all = (1 << n) - 1;
  const u = new Universe(attrs);
  // Closure question: a 1 or 2 attribute set that is not already a key.
  let x = randomSubset(rng, n, randInt(rng, 1, Math.min(2, n - 1)));
  for (let i = 0; i < 5 && closureMask(x, fds) === all; i++) x = randomSubset(rng, n, 1);
  // Decomposition question: two or three overlapping parts that cover all attributes.
  const parts = randInt(rng, 2, Math.min(3, n - 2));
  const decomposition: number[] = [];
  let covered = 0;
  for (let p = 0; p < parts; p++) {
    let d = randomSubset(rng, n, randInt(rng, 2, Math.max(2, Math.ceil(n / 2))));
    if (p === parts - 1) d |= all & ~covered;
    covered |= d;
    decomposition.push(d);
  }
  return {
    seed,
    attrs,
    fds: fds.map((f) => u.unfd(f)),
    ask: [...spec.ask],
    closureOf: u.names(x),
    decomposition: decomposition.map((d) => u.names(d)),
  };
}

export function solve(p: Problem): Answers {
  const u = new Universe(p.attrs);
  const fds = p.fds.map((f) => u.fd(f));
  const all = u.all;
  const nf = normalFormMask(all, fds, u);
  const parts = p.decomposition.map((d) => u.mask(d));
  return {
    closure: u.names(closureMask(u.mask(p.closureOf), fds)),
    candidate_keys: candidateKeysMask(all, fds).map((k) => u.names(k)),
    highest_normal_form: nf.form,
    normal_form_reason: nf.violation?.reason,
    minimal_cover: minimalCoverMask(fds).map((f) => u.unfd(f)),
    lossless: losslessMask(all, parts, fds, p.attrs.length),
    dependency_preserving: preservesMask(parts, fds),
    bcnf_decomposition: decomposeBCNFMask(all, fds).map((d) => u.names(d)),
    "3nf_synthesis": synthesize3NFMask(all, fds).map((d) => u.names(d)),
  };
}

export function presetById(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id || String(p.level) === id);
}
