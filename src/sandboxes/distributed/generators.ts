/**
 * Seeded generators of distributed-systems reasoning problems. Each family computes its answers directly;
 * brute.ts recomputes them by enumeration or simulation, and selfcheck.ts compares both for 1,000 seeds.
 */
import { keySlot } from "../redis/emulator";

export type AnswerValue = number | string | boolean | string[];

export interface DQuestion {
  id: string;
  label: string;
  kind: "number" | "choice" | "bool" | "list" | "text";
  /** For lists: whether order matters. */
  ordered?: boolean;
  choices?: string[];
  answer: AnswerValue;
  /** Absolute tolerance for numbers. */
  tolerance?: number;
  unit?: string;
  explain: string;
}

export interface DProblem {
  family: Family;
  seed: number;
  title: string;
  /** Situation, as short paragraphs. */
  given: string[];
  table?: { columns: string[]; rows: (string | number)[][] };
  questions: DQuestion[];
  /** Inputs the brute-force checker needs. */
  data: Record<string, unknown>;
}

export const FAMILIES = ["quorum", "hashslot", "ring", "hdfs", "failover", "cap", "shardkey"] as const;
export type Family = (typeof FAMILIES)[number];

export interface DistPreset {
  id: string;
  family: Family;
  title: string;
  description: string;
}

export const DIST_PRESETS: DistPreset[] = [
  { id: "quorum", family: "quorum", title: "Quorums (N, R, W)", description: "Overlap of read and write quorums, tolerated failures, strong vs eventual reads." },
  { id: "hashslot", family: "hashslot", title: "Redis Cluster hash slots", description: "Hash tags, slot owners, which multi-key commands a cluster accepts." },
  { id: "ring", family: "ring", title: "Consistent hashing", description: "Owners on a hash ring, preference lists, keys that move when a node leaves." },
  { id: "hdfs", family: "hdfs", title: "HDFS blocks and replicas", description: "Block counts, last block size, raw storage, rack-aware placement." },
  { id: "failover", family: "failover", title: "Write concern and failover", description: "Which acknowledged writes survive when a primary fails." },
  { id: "cap", family: "cap", title: "CAP and PACELC", description: "Classify a system from what it does during a partition and in normal operation." },
  { id: "shardkey", family: "shardkey", title: "Choosing a shard key", description: "Cardinality, frequency and monotonic growth of candidate keys." },
];

/* --------------------------------- rng -------------------------------- */

export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }
  pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.next() * xs.length)];
  }
  shuffle<T>(xs: T[]): T[] {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  sample<T>(xs: readonly T[], k: number): T[] {
    return this.shuffle([...xs]).slice(0, k);
  }
}

const yes = (b: boolean) => b;

/* -------------------------------- quorum ------------------------------ */

function quorum(seed: number): DProblem {
  const r = new Rng(seed);
  const N = r.pick([3, 3, 5, 5, 7]);
  const W = r.int(1, N);
  const R = r.int(1, N);
  const strong = R + W > N;
  const minR = Math.max(1, N - W + 1);
  const conflictFree = 2 * W > N;
  return {
    family: "quorum",
    seed,
    title: `A leaderless store with N = ${N}, R = ${R}, W = ${W}`,
    given: [
      `Each key is stored on N = ${N} replicas. A write succeeds once W = ${W} replicas acknowledge it; a read asks R = ${R} replicas and returns the newest version among their answers.`,
      "Assume no sloppy quorums or hinted handoff: only the key's N replicas count, and a replica that is down neither acknowledges nor answers.",
    ],
    questions: [
      {
        id: "overlap",
        label: "Does every read quorum overlap every write quorum, so a read always sees the latest acknowledged write?",
        kind: "bool",
        answer: yes(strong),
        explain: `R + W = ${R + W} ${strong ? ">" : "<="} N = ${N}. Two subsets of sizes R and W of ${N} replicas must share a replica exactly when R + W > N.`,
      },
      {
        id: "write_failures",
        label: "How many replicas of a key can be down while writes to it still succeed?",
        kind: "number",
        answer: N - W,
        explain: `A write needs W = ${W} live replicas out of ${N}, so up to N - W = ${N - W} may be down.`,
      },
      {
        id: "read_failures",
        label: "How many replicas can be down while reads still succeed?",
        kind: "number",
        answer: N - R,
        explain: `A read needs R = ${R} answers, so up to N - R = ${N - R} replicas may be down.`,
      },
      {
        id: "min_r",
        label: `Keeping W = ${W}, what is the smallest R that guarantees reads see the latest write?`,
        kind: "number",
        answer: minR,
        explain: `Need R + W > N, so R >= N - W + 1 = ${N - W + 1}${N - W + 1 < 1 ? ", and at least 1" : ""}.`,
      },
      {
        id: "write_overlap",
        label: "Do any two write quorums overlap (W > N / 2), so two concurrent writes always meet at some replica?",
        kind: "bool",
        answer: yes(conflictFree),
        explain: `2W = ${2 * W} ${conflictFree ? ">" : "<="} N = ${N}. Without overlapping write quorums, two writes can succeed on disjoint replicas and must be reconciled later.`,
      },
    ],
    data: { N, R, W },
  };
}

/* ------------------------------- hash slots ------------------------------ */

const USERS = ["ama", "kofi", "lea", "jonas", "ines", "tomas", "yaw", "esi", "marc", "sofia", "noah", "zoe"];
const SUFFIX = ["cart", "profile", "sessions", "orders", "likes", "feed"];

export function hashedPart(key: string): string {
  const open = key.indexOf("{");
  if (open >= 0) {
    const close = key.indexOf("}", open + 1);
    if (close > open + 1) return key.slice(open + 1, close);
  }
  return key;
}

function hashslot(seed: number): DProblem {
  const r = new Rng(seed);
  const masters = ["A", "B", "C"];
  // Three masters with slightly uneven ranges, as after a resharding.
  const cut1 = r.int(5000, 5800);
  const cut2 = r.int(10500, 11300);
  const ranges: [string, number, number][] = [
    ["A", 0, cut1],
    ["B", cut1 + 1, cut2],
    ["C", cut2 + 1, 16383],
  ];
  const owner = (slot: number) => ranges.find(([, lo, hi]) => slot >= lo && slot <= hi)![0];
  const u1 = r.pick(USERS);
  const u2 = r.pick(USERS.filter((u) => u !== u1));
  const [s1, s2] = r.sample(SUFFIX, 2);
  const tagged = r.next() < 0.5;
  const keyA = tagged ? `{user:${u1}}:${s1}` : `user:${u1}:${s1}`;
  const keyB = tagged ? `{user:${u1}}:${s2}` : `user:${u1}:${s2}`;
  const keyC = `{user:${u2}}:${s1}`;
  const odd = r.pick([`cart:{}:${u1}`, `{user:${u2}}{x}:${s2}`, `user:{${u1}:${s1}`, `session:{${u2}}`]);
  const keys = [keyA, keyB, keyC, odd];
  const slots = keys.map((k) => keySlot(k));
  const sameAB = slots[0] === slots[1];
  return {
    family: "hashslot",
    seed,
    title: "Keys in a three-master Redis Cluster",
    given: [
      `The cluster has 16384 hash slots: master A serves 0 to ${cut1}, B serves ${cut1 + 1} to ${cut2}, C serves ${cut2 + 1} to 16383.`,
      "A key's slot is CRC16(key) mod 16384, where only the part inside the first non-empty {...} is hashed if the key has one. The slots below come from CLUSTER KEYSLOT.",
    ],
    table: { columns: ["key", "slot"], rows: keys.map((k, i) => [k, slots[i]]) },
    questions: [
      { id: "owner_a", label: `Which master serves ${keyA}?`, kind: "choice", choices: masters, answer: owner(slots[0]), explain: `Slot ${slots[0]} lies in ${owner(slots[0])}'s range.` },
      { id: "owner_c", label: `Which master serves ${keyC}?`, kind: "choice", choices: masters, answer: owner(slots[2]), explain: `Slot ${slots[2]} lies in ${owner(slots[2])}'s range.` },
      {
        id: "mget",
        label: `Will the cluster accept MGET ${keyA} ${keyB} as one command?`,
        kind: "bool",
        answer: sameAB,
        explain: sameAB
          ? `Both keys hash "${hashedPart(keyA)}", so they share slot ${slots[0]}; multi-key commands need every key in one slot.`
          : `The keys are in slots ${slots[0]} and ${slots[1]}; a cluster rejects multi-key commands across slots (CROSSSLOT), even when one master serves both.`,
      },
      {
        id: "hashed",
        label: `Which string is hashed for the key ${odd}?`,
        kind: "text",
        answer: hashedPart(odd),
        explain: `Only the first {...} with at least one character counts; ${hashedPart(odd) === odd ? "here there is none, so the whole key is hashed" : `here it is "${hashedPart(odd)}"`}.`,
      },
    ],
    data: { keys, slots, ranges },
  };
}

/* ------------------------------ consistent hashing ------------------------------ */

const RING = 100;

/** First node at or after a position, clockwise (positions wrap at 100). */
export function ringOwner(pos: number, nodes: [string, number][]): string {
  const sorted = [...nodes].sort((a, b) => a[1] - b[1]);
  return (sorted.find(([, p]) => p >= pos) ?? sorted[0])[0];
}

/** Preference list: the next `n` distinct physical nodes clockwise. */
export function preferenceList(pos: number, tokens: [string, number][], n: number): string[] {
  const sorted = [...tokens].sort((a, b) => a[1] - b[1]);
  const start = sorted.findIndex(([, p]) => p >= pos);
  const out: string[] = [];
  for (let i = 0; i < sorted.length && out.length < n; i++) {
    const [node] = sorted[((start < 0 ? 0 : start) + i) % sorted.length];
    if (!out.includes(node)) out.push(node);
  }
  return out;
}

function ring(seed: number): DProblem {
  const r = new Rng(seed);
  const names = ["N1", "N2", "N3", "N4", "N5"].slice(0, r.int(4, 5));
  const positions = r.sample(
    Array.from({ length: RING }, (_, i) => i),
    names.length,
  );
  const tokens: [string, number][] = names.map((n, i) => [n, positions[i]]);
  const keyNames = ["k1", "k2", "k3", "k4", "k5", "k6", "k7", "k8"];
  const occupied = new Set(positions);
  const keyPos = keyNames.map(() => {
    let p: number;
    do p = r.int(0, RING - 1);
    while (occupied.has(p));
    occupied.add(p);
    return p;
  });
  const probe = r.int(0, keyNames.length - 1);
  const leaving = r.pick(names);
  const remaining = tokens.filter(([n]) => n !== leaving);
  const moved = keyNames.filter((_, i) => ringOwner(keyPos[i], tokens) === leaving);
  const takeover = ringOwner((positions[names.indexOf(leaving)] + 1) % RING, remaining);
  return {
    family: "ring",
    seed,
    title: "Placing keys on a hash ring",
    given: [
      `Nodes and keys are hashed to positions 0 to 99 on a ring. A key belongs to the first node at or after its position, going clockwise and wrapping from 99 to 0.`,
      "With replication, a key is stored on its owner and the next distinct nodes clockwise (its preference list).",
    ],
    table: {
      columns: ["item", "position"],
      rows: [...tokens.map(([n, p]) => [`node ${n}`, p] as [string, number]), ...keyNames.map((k, i) => [`key ${k}`, keyPos[i]] as [string, number])].sort((a, b) => a[1] - b[1]),
    },
    questions: [
      { id: "owner", label: `Which node owns ${keyNames[probe]}?`, kind: "choice", choices: names, answer: ringOwner(keyPos[probe], tokens), explain: `Walk clockwise from ${keyPos[probe]} to the first node.` },
      {
        id: "pref",
        label: `With a replication factor of 3, which nodes store ${keyNames[probe]}? List them in order, separated by commas.`,
        kind: "list",
        ordered: true,
        answer: preferenceList(keyPos[probe], tokens, 3),
        explain: "The owner first, then the next two distinct nodes clockwise.",
      },
      {
        id: "moved",
        label: `Without replication, node ${leaving} leaves. Which keys change owner? List them, or write "none".`,
        kind: "list",
        answer: moved.length ? moved : ["none"],
        explain: `Only keys owned by ${leaving} move, all to its clockwise successor; every other key stays put. That locality is the point of consistent hashing.`,
      },
      {
        id: "takeover",
        label: `Which node takes over ${leaving}'s keys?`,
        kind: "choice",
        choices: names.filter((n) => n !== leaving),
        answer: takeover,
        explain: `The next node clockwise after ${leaving}'s position.`,
      },
    ],
    data: { tokens, keyNames, keyPos, probe, leaving },
  };
}

/* ---------------------------------- hdfs --------------------------------- */

function hdfs(seed: number): DProblem {
  const r = new Rng(seed);
  const blockMB = r.pick([64, 128, 128, 256]);
  const sizeMB = r.int(1, 40) * 64 + r.pick([0, 0, 1, 13, 37, 100]);
  const rep = r.pick([2, 3, 3, 3]);
  const nodes = r.int(6, 12);
  const blocks = Math.ceil(sizeMB / blockMB);
  const last = sizeMB - (blocks - 1) * blockMB;
  return {
    family: "hdfs",
    seed,
    title: `Storing a ${sizeMB} MB file in HDFS`,
    given: [
      `The cluster has ${nodes} DataNodes on several racks, a block size of ${blockMB} MB and a replication factor of ${rep}. A client writes one file of ${sizeMB} MB.`,
      "A block holds at most one block size of data; the last block takes only the space it needs. Default rack-aware placement: the first replica on the writer's node, the second on a node in another rack, the third on another node in that second rack.",
    ],
    questions: [
      { id: "blocks", label: "How many blocks does the file have?", kind: "number", answer: blocks, explain: `ceil(${sizeMB} / ${blockMB}) = ${blocks}.` },
      { id: "last", label: "How large is the last block?", kind: "number", unit: "MB", answer: last, explain: `${sizeMB} - ${blocks - 1} x ${blockMB} = ${last} MB. HDFS does not pad the last block.` },
      { id: "replicas", label: "How many block replicas does the cluster store for this file?", kind: "number", answer: blocks * rep, explain: `${blocks} blocks x ${rep} replicas.` },
      { id: "raw", label: "How much raw disk space does the file use across the cluster?", kind: "number", unit: "MB", answer: sizeMB * rep, explain: `Every byte is stored ${rep} times: ${sizeMB} x ${rep} = ${sizeMB * rep} MB.` },
      {
        id: "racks",
        label: "With the default placement, on how many different racks does one block live?",
        kind: "number",
        answer: rep === 1 ? 1 : 2,
        explain: rep === 1 ? "One replica, one rack." : "Replica 1 on the writer's rack, replicas 2 and 3 together on one other rack: two racks, so losing a whole rack never loses a block while keeping cross-rack traffic to one transfer.",
      },
      {
        id: "lose",
        label: "How many DataNodes holding a given block can fail at once without losing that block?",
        kind: "number",
        answer: rep - 1,
        explain: `With ${rep} replicas the block survives ${rep - 1} lost replica(s); the NameNode then re-replicates it.`,
      },
    ],
    data: { blockMB, sizeMB, rep },
  };
}

/* -------------------------------- failover -------------------------------- */

const ORDINALS = ["P", "S1", "S2", "S3", "S4"];

function failover(seed: number): DProblem {
  const r = new Rng(seed);
  const n = r.pick([3, 3, 5]);
  const members = ORDINALS.slice(0, n);
  const majority = Math.floor(n / 2) + 1;
  const wOpts = n === 3 ? ["1", "majority", "3"] : ["1", "2", "majority", "5"];
  const w = r.pick(wOpts);
  const wNum = w === "majority" ? majority : Number(w);
  // The write reached the primary and `copies - 1` secondaries before the primary crashed.
  const copies = r.int(1, n);
  const holders = ["P", ...r.sample(members.slice(1), copies - 1)];
  const acked = copies >= wNum;
  // Other failures at the same time: some secondaries may also be down.
  const alsoDown = n === 5 ? r.sample(members.slice(1), r.int(0, 2)) : r.sample(members.slice(1), r.int(0, 1));
  const alive = members.filter((m) => m !== "P" && !alsoDown.includes(m));
  const electable = alive.length >= majority;
  // A member votes only for a candidate whose log is at least as recent as its own. A holder can collect every
  // live vote; a non-holder only the votes of live non-holders.
  const aliveHolders = alive.filter((m) => holders.includes(m));
  const aliveOthers = alive.filter((m) => !holders.includes(m));
  const outcome = !electable ? "no primary" : aliveHolders.length === 0 ? "rolled back" : aliveOthers.length >= majority ? "may be rolled back" : "kept";
  return {
    family: "failover",
    seed,
    title: `A ${n}-member replica set loses its primary`,
    given: [
      `A replica set has ${n} voting members: primary P and secondaries ${members.slice(1).join(", ")}. A client writes with write concern w: ${w === "majority" ? '"majority"' : w}.`,
      `Before P crashes, the write has reached ${holders.join(", ")}.${alsoDown.length ? ` At the same time, ${alsoDown.join(" and ")} ${alsoDown.length > 1 ? "are" : "is"} down.` : ""}`,
      "An election needs votes from a majority of all members, and a member votes only for a candidate whose log is at least as recent as its own.",
    ],
    questions: [
      { id: "acked", label: "Did the client receive an acknowledgement before the crash?", kind: "bool", answer: acked, explain: `w: ${w} needs ${wNum} member(s) to hold the write; ${copies} did.` },
      { id: "elect", label: "Can the remaining members elect a new primary?", kind: "bool", answer: electable, explain: `${alive.length} member(s) remain; an election needs ${majority} of ${n}.` },
      {
        id: "outcome",
        label: "What happens to the write?",
        kind: "choice",
        choices: ["kept", "may be rolled back", "rolled back", "no primary"],
        answer: outcome,
        explain:
          outcome === "no primary"
            ? `Only ${alive.length} of ${n} members are up, fewer than a majority (${majority}): no primary can be elected, and the set accepts no writes until members return.`
            : outcome === "rolled back"
              ? "No surviving member holds the write, so the new primary never saw it; when P returns, it rolls the write back. A write on a majority of members cannot be lost this way, which is what w: majority guarantees."
              : outcome === "kept"
                ? `Any winner needs ${majority} votes, and members holding the write refuse to vote for one that lacks it. The live members without the write (${aliveOthers.length}) cannot reach ${majority} alone, so the new primary must hold the write.`
                : `It depends on who wins. A holder can win, but the ${aliveOthers.length} live members without the write form a majority on their own and could elect one of themselves; then the write is rolled back. Only a write on a majority of members is safe.`,
      },
    ],
    data: { n, holders, alsoDown },
  };
}

/* ---------------------------------- cap ---------------------------------- */

export const PARTITION_BEHAVIOURS = [
  { text: "the side without a majority of replicas refuses writes and linearizable reads until the partition heals", cap: "CP" },
  { text: "a node that cannot reach the leader returns an error rather than possibly stale data", cap: "CP" },
  { text: "both sides keep accepting writes, and conflicting versions are reconciled after the partition heals", cap: "AP" },
  { text: "every reachable replica keeps answering reads and writes, even if it cannot reach the others", cap: "AP" },
] as const;

export const NORMAL_BEHAVIOURS = [
  { text: "reads are served by any one replica without coordinating with the others, so they are fast but may be slightly stale", pacelc: "EL" },
  { text: "writes return after one replica stores them and are copied to the others in the background", pacelc: "EL" },
  { text: "every read and write goes through the leader of the data's replica group, waiting for replication to a majority", pacelc: "EC" },
  { text: "reads contact a quorum of replicas and wait for them, trading latency for the latest value", pacelc: "EC" },
] as const;

function cap(seed: number): DProblem {
  const r = new Rng(seed);
  const p = r.pick(PARTITION_BEHAVIOURS);
  const e = r.pick(NORMAL_BEHAVIOURS);
  const letter = p.cap === "CP" ? "PC" : "PA";
  return {
    family: "cap",
    seed,
    title: "Classify a replicated store",
    given: [`During a network partition, ${p.text}.`, `When there is no partition, ${e.text}.`],
    questions: [
      { id: "cap", label: "During a partition, which does the store keep?", kind: "choice", choices: ["CP", "AP"], answer: p.cap, explain: p.cap === "CP" ? "It gives up availability on part of the system to stay consistent." : "It stays available and accepts temporary inconsistency." },
      {
        id: "pacelc",
        label: "Its PACELC class?",
        kind: "choice",
        choices: ["PA/EL", "PA/EC", "PC/EL", "PC/EC"],
        answer: `${letter}/${e.pacelc}`,
        explain: `Partition: ${letter === "PC" ? "consistency (PC)" : "availability (PA)"}. Else: ${e.pacelc === "EL" ? "latency (EL), since nothing waits for other replicas" : "consistency (EC), since operations wait for coordination"}.`,
      },
    ],
    data: { p: p.text, e: e.text },
  };
}

/* -------------------------------- shard key ------------------------------- */

export interface Candidate {
  field: string;
  distinct: number;
  /** Share of documents having the most frequent value. */
  topShare: number;
  monotonic: boolean;
}

const CANDIDATE_FIELDS: { field: string; make: (r: Rng, docs: number) => Candidate }[] = [
  { field: "created_at", make: (_r, docs) => ({ field: "created_at", distinct: docs, topShare: 1 / docs, monotonic: true }) },
  { field: "order_id", make: (_r, docs) => ({ field: "order_id", distinct: docs, topShare: 1 / docs, monotonic: true }) },
  { field: "country", make: (r) => ({ field: "country", distinct: r.int(8, 30), topShare: r.pick([0.18, 0.31, 0.42]), monotonic: false }) },
  { field: "status", make: (r) => ({ field: "status", distinct: r.int(3, 5), topShare: r.pick([0.55, 0.7]), monotonic: false }) },
  { field: "customer_id", make: (r, docs) => ({ field: "customer_id", distinct: Math.round(docs / r.int(8, 30)), topShare: r.pick([0.0004, 0.001, 0.002]), monotonic: false }) },
  { field: "hashed(order_id)", make: (_r, docs) => ({ field: "hashed(order_id)", distinct: docs, topShare: 1 / docs, monotonic: false }) },
  { field: "device_id", make: (r, docs) => ({ field: "device_id", distinct: Math.round(docs / r.int(50, 400)), topShare: r.pick([0.001, 0.12, 0.25]), monotonic: false }) },
];

/** A key is fit to shard on when inserts spread, values are many, and no value dominates. */
export function candidateProblems(c: Candidate, shards: number): string[] {
  const out: string[] = [];
  if (c.monotonic) out.push("monotonic");
  if (c.distinct < shards * 4) out.push("low cardinality");
  if (c.topShare > 1 / (shards * 2)) out.push("frequent value");
  return out;
}

function shardkey(seed: number): DProblem {
  const r = new Rng(seed);
  const docs = r.pick([2_000_000, 5_000_000, 20_000_000]);
  const shards = r.pick([4, 6, 8]);
  // Always include exactly one sound candidate.
  const good = r.pick(CANDIDATE_FIELDS.filter((f) => f.field === "hashed(order_id)" || f.field === "customer_id")).make(r, docs);
  const bad = r
    .sample(
      CANDIDATE_FIELDS.filter((f) => f.field !== good.field && f.field !== "hashed(order_id)" && f.field !== "customer_id"),
      3,
    )
    .map((f) => f.make(r, docs))
    .filter((c) => candidateProblems(c, shards).length > 0);
  const cands = r.shuffle([good, ...bad]);
  const best = cands.find((c) => candidateProblems(c, shards).length === 0)!;
  const mono = cands.filter((c) => c.monotonic).map((c) => c.field);
  const lowCard = cands.filter((c) => candidateProblems(c, shards).includes("low cardinality")).map((c) => c.field);
  return {
    family: "shardkey",
    seed,
    title: `Sharding an orders collection over ${shards} shards`,
    given: [
      `An orders collection holds ${docs.toLocaleString("en-US")} documents and grows by inserts; most queries look up one customer's orders or one order. It will be sharded over ${shards} shards: by ranges of the chosen key, or by ranges of its hash for a hashed candidate.`,
      `Rules of thumb used here: a key whose values only grow sends every insert to the last chunk (monotonic); fewer than ${shards * 4} distinct values cannot be split finely enough (low cardinality); a value held by more than ${(100 / (shards * 2)).toFixed(1)}% of documents makes a chunk that cannot be split (frequent value).`,
    ],
    table: {
      columns: ["candidate", "distinct values", "share of the most frequent value", "grows monotonically"],
      rows: cands.map((c) => [c.field, c.distinct, `${(c.topShare * 100).toFixed(c.topShare < 0.01 ? 2 : 0)}%`, c.monotonic ? "yes" : "no"]),
    },
    questions: [
      { id: "best", label: "Which candidate avoids all three problems?", kind: "choice", choices: cands.map((c) => c.field), answer: best.field, explain: `${best.field} has many values, none frequent, and inserts spread over the key range.` },
      {
        id: "monotonic",
        label: 'Which candidates would send every new insert to one shard? List them, or write "none".',
        kind: "list",
        answer: mono.length ? mono : ["none"],
        explain: "Ever-increasing values all land after the current maximum: one chunk, one shard takes every insert.",
      },
      {
        id: "lowcard",
        label: 'Which candidates have too few distinct values? List them, or write "none".',
        kind: "list",
        answer: lowCard.length ? lowCard : ["none"],
        explain: `Fewer than ${shards * 4} distinct values: chunks cannot be split below one value, so data and load cannot be balanced.`,
      },
    ],
    data: { cands, shards },
  };
}

/* --------------------------------- entry --------------------------------- */

const GENERATORS: Record<Family, (seed: number) => DProblem> = { quorum, hashslot, ring, hdfs, failover, cap, shardkey };

export function generateDist(family: Family, seed: number): DProblem {
  return GENERATORS[family](seed);
}

export function distPreset(id: string): DistPreset | undefined {
  return DIST_PRESETS.find((p) => p.id === id);
}
