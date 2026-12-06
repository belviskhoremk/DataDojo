/**
 * Independent recomputation of every generated answer, by enumeration or simulation, from the facts shown to
 * the learner. Written without the generators' helpers so that a bug in one is unlikely to hide in the other.
 */
import type { AnswerValue, DProblem } from "./generators";

type Answers = Record<string, AnswerValue>;

/* ---- quorum: enumerate subsets ---- */
function subsets(n: number, k: number): number[] {
  const out: number[] = [];
  for (let m = 0; m < 1 << n; m++) {
    let c = 0;
    for (let b = m; b; b &= b - 1) c++;
    if (c === k) out.push(m);
  }
  return out;
}
function allIntersect(n: number, a: number, b: number): boolean {
  const A = subsets(n, a);
  const B = subsets(n, b);
  return A.every((x) => B.every((y) => (x & y) !== 0));
}
function tolerated(n: number, need: number): number {
  // Largest f such that every set of f failed replicas leaves at least `need` alive.
  let best = -1;
  for (let f = 0; f <= n; f++) {
    if (subsets(n, f).every((down) => n - popcount(down) >= need)) best = f;
  }
  return best;
}
function popcount(m: number): number {
  let c = 0;
  for (let b = m; b; b &= b - 1) c++;
  return c;
}
function bruteQuorum(p: DProblem): Answers {
  const { N, R, W } = p.data as { N: number; R: number; W: number };
  let minR = N + 1;
  for (let r = N; r >= 1; r--) if (allIntersect(N, r, W)) minR = r;
  return {
    overlap: allIntersect(N, R, W),
    write_failures: tolerated(N, W),
    read_failures: tolerated(N, R),
    min_r: minR,
    write_overlap: allIntersect(N, W, W),
  };
}

/* ---- hash slots: table-driven CRC16 ---- */
const CRC_TABLE = (() => {
  const t: number[] = [];
  for (let i = 0; i < 256; i++) {
    let c = i << 8;
    for (let k = 0; k < 8; k++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1;
    t.push(c & 0xffff);
  }
  return t;
})();
function crcTable(bytes: Uint8Array): number {
  let crc = 0;
  for (const b of bytes) crc = ((crc << 8) ^ CRC_TABLE[((crc >> 8) ^ b) & 0xff]) & 0xffff;
  return crc;
}
function hashTag(key: string): string {
  // The first "{" decides: if the text after it closes immediately ("{}"), the whole key is hashed.
  const first = key.indexOf("{");
  if (first < 0) return key;
  const close = key.indexOf("}", first);
  if (close === first + 1 || close < 0) return key;
  return key.slice(first + 1, close);
}
function bruteHashslot(p: DProblem): Answers {
  const rows = p.table!.rows as [string, number][];
  const { ranges } = p.data as { ranges: [string, number, number][] };
  const enc = new TextEncoder();
  const slotOf = (k: string) => crcTable(enc.encode(hashTag(k))) % 16384;
  for (const [k, s] of rows) if (slotOf(k) !== s) throw new Error(`table slot of ${k} is ${s}, brute force says ${slotOf(k)}`);
  const owner = (s: number) => {
    for (const [m, lo, hi] of ranges) if (s >= lo && s <= hi) return m;
    return "?";
  };
  const [a, b, c, odd] = rows.map((r) => r[0]);
  return { owner_a: owner(slotOf(a)), owner_c: owner(slotOf(c)), mget: slotOf(a) === slotOf(b), hashed: hashTag(odd) };
}

/* ---- ring: walk the ring one position at a time ---- */
function bruteRing(p: DProblem): Answers {
  const rows = p.table!.rows as [string, number][];
  const nodeAt = new Map<number, string>();
  const keyAt = new Map<string, number>();
  for (const [label, pos] of rows) {
    if (label.startsWith("node ")) nodeAt.set(pos, label.slice(5));
    else keyAt.set(label.slice(4), pos);
  }
  const { keyNames, probe, leaving } = p.data as { keyNames: string[]; probe: number; leaving: string };
  const walk = (from: number, nodes: Map<number, string>, n: number, skip: string[] = []) => {
    const out: string[] = [];
    for (let i = 0; i < 100 && out.length < n; i++) {
      const node = nodes.get((from + i) % 100);
      if (node && !out.includes(node) && !skip.includes(node)) out.push(node);
    }
    return out;
  };
  const pk = keyAt.get(keyNames[probe])!;
  const without = new Map([...nodeAt].filter(([, n]) => n !== leaving));
  const moved = keyNames.filter((k) => walk(keyAt.get(k)!, nodeAt, 1)[0] !== walk(keyAt.get(k)!, without, 1)[0]);
  const leavingPos = [...nodeAt].find(([, n]) => n === leaving)![0];
  return {
    owner: walk(pk, nodeAt, 1)[0],
    pref: walk(pk, nodeAt, 3),
    moved: moved.length ? moved : ["none"],
    takeover: walk(leavingPos, without, 1)[0],
  };
}

/* ---- hdfs: write the file block by block onto a simulated cluster ---- */
function bruteHdfs(p: DProblem): Answers {
  const { blockMB, sizeMB, rep } = p.data as { blockMB: number; sizeMB: number; rep: number };
  const racks = [
    ["r1n1", "r1n2", "r1n3"],
    ["r2n1", "r2n2", "r2n3"],
    ["r3n1", "r3n2", "r3n3"],
  ];
  const rackOf = (n: string) => racks.findIndex((r) => r.includes(n));
  let left = sizeMB;
  const blocks: number[] = [];
  while (left > 0) {
    blocks.push(Math.min(blockMB, left));
    left -= blockMB;
  }
  let replicas = 0;
  let raw = 0;
  const rackCounts = new Set<number>();
  for (const b of blocks) {
    // Default policy: writer's node, then a node on another rack, then another node on that rack, then anywhere.
    const placed = ["r1n1"];
    if (rep >= 2) placed.push("r2n1");
    if (rep >= 3) placed.push("r2n2");
    for (let k = 3; k < rep; k++) placed.push(racks.flat().find((n) => !placed.includes(n))!);
    replicas += placed.length;
    raw += b * placed.length;
    rackCounts.add(new Set(placed.map(rackOf)).size);
  }
  // Survives f simultaneous replica losses if some replica is left.
  let lose = 0;
  for (let f = 0; f <= rep; f++) if (rep - f >= 1) lose = f;
  return { blocks: blocks.length, last: blocks[blocks.length - 1], replicas, raw, racks: Math.max(...rackCounts), lose };
}

/* ---- failover: try every candidate in an election ---- */
function bruteFailover(p: DProblem): Answers {
  const { n, holders, alsoDown } = p.data as { n: number; holders: string[]; alsoDown: string[] };
  const members = ["P", "S1", "S2", "S3", "S4"].slice(0, n);
  const w = /w: "?(\w+)"?/.exec(p.given[0])![1];
  const majority = Math.floor(n / 2) + 1;
  const need = w === "majority" ? majority : Number(w);
  const alive = members.filter((m) => m !== "P" && !alsoDown.includes(m));
  const recency = (m: string) => (holders.includes(m) ? 1 : 0);
  const winners = alive.filter((cand) => alive.filter((v) => recency(cand) >= recency(v)).length >= majority);
  const outcomes = new Set(winners.map((m) => (holders.includes(m) ? "kept" : "rolled back")));
  const outcome = outcomes.size === 0 ? "no primary" : outcomes.size === 2 ? "may be rolled back" : [...outcomes][0];
  return { acked: holders.length >= need, elect: winners.length > 0, outcome };
}

/* ---- cap: classify the sentences by their own keywords ---- */
function bruteCap(p: DProblem): Answers {
  const part = p.given[0].toLowerCase();
  const norm = p.given[1].toLowerCase();
  const cp = /refuses|returns an error/.test(part);
  const ap = /keep accepting|keeps answering/.test(part);
  if (cp === ap) throw new Error(`cannot classify: ${part}`);
  const el = /without coordinating|in the background/.test(norm);
  const ec = /waiting for replication|wait for them/.test(norm);
  if (el === ec) throw new Error(`cannot classify: ${norm}`);
  return { cap: cp ? "CP" : "AP", pacelc: `${cp ? "PC" : "PA"}/${el ? "EL" : "EC"}` };
}

/* ---- shard key: re-read the table, then simulate inserts ---- */
function bruteShardkey(p: DProblem): Answers {
  const { shards } = p.data as { shards: number };
  const rows = p.table!.rows as [string, number, string, string][];
  const parsed = rows.map(([field, distinct, share, mono]) => ({ field, distinct, share: Number(share.replace("%", "")) / 100, mono: mono === "yes" }));
  // Simulate 1,000 inserts with range partitioning on current boundaries: an increasing key always hits the last range.
  const hotspot = (c: (typeof parsed)[number]) => {
    const existingMax = 1000;
    const shardOf = (v: number) => Math.min(shards - 1, Math.floor((v / existingMax) * shards));
    const hit = new Set<number>();
    for (let i = 0; i < 1000; i++) hit.add(shardOf(c.mono ? existingMax + i : (i * 7919) % existingMax));
    return hit.size === 1;
  };
  const low = (c: (typeof parsed)[number]) => c.distinct < shards * 4;
  // A dominant value fills a chunk that cannot be split; its share against a fair share of half a shard.
  const frequent = (c: (typeof parsed)[number]) => c.share > 1 / (2 * shards) + 1e-12;
  const clean = parsed.filter((c) => !hotspot(c) && !low(c) && !frequent(c));
  if (clean.length !== 1) throw new Error(`expected one clean candidate, found ${clean.length}`);
  const mono = parsed.filter(hotspot).map((c) => c.field);
  const lowCard = parsed.filter(low).map((c) => c.field);
  return { best: clean[0].field, monotonic: mono.length ? mono : ["none"], lowcard: lowCard.length ? lowCard : ["none"] };
}

const BRUTE: Record<string, (p: DProblem) => Answers> = {
  quorum: bruteQuorum,
  hashslot: bruteHashslot,
  ring: bruteRing,
  hdfs: bruteHdfs,
  failover: bruteFailover,
  cap: bruteCap,
  shardkey: bruteShardkey,
};

export function bruteForce(p: DProblem): Answers {
  return BRUTE[p.family](p);
}
