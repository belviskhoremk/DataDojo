/**
 * An in-memory Redis emulator for teaching: one client, one database, a simulated clock.
 * Strings are byte strings (one char per byte), so bitmaps, APPEND and STRLEN behave as in Redis.
 * Replies follow RESP2 as redis-cli shows them. Unsupported commands answer with an error that says so.
 */

export type Reply =
  | { t: "status"; v: string }
  | { t: "error"; v: string }
  | { t: "int"; v: number }
  | { t: "bulk"; v: string | null }
  | { t: "arr"; v: Reply[] | null };

type Value =
  | { type: "string"; v: string }
  | { type: "list"; v: string[] }
  | { type: "set"; v: Set<string> }
  | { type: "zset"; v: Map<string, number> }
  | { type: "hash"; v: Map<string, string> }
  | { type: "hll"; v: Set<string> };

interface Entry {
  value: Value;
  expireAt: number | null;
}

export class RedisError extends Error {}

const OK: Reply = { t: "status", v: "OK" };
const NIL: Reply = { t: "bulk", v: null };
const int = (v: number): Reply => ({ t: "int", v });
const bulk = (v: string | null): Reply => ({ t: "bulk", v });
const arr = (v: Reply[] | null): Reply => ({ t: "arr", v });
const bulks = (xs: string[]) => arr(xs.map(bulk));

const WRONGTYPE = "WRONGTYPE Operation against a key holding the wrong kind of value";
const NOT_INT = "ERR value is not an integer or out of range";
const NOT_FLOAT = "ERR value is not a valid float";
const SYNTAX = "ERR syntax error";

/** The simulated clock starts at a fixed instant so runs are reproducible. */
export const CLOCK_START_MS = Date.UTC(2026, 0, 5, 9, 0, 0);

/* ------------------------------ helpers ------------------------------ */

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });

/** Text typed by the learner to a byte string. */
export function toBytes(s: string): string {
  let out = "";
  for (const b of enc.encode(s)) out += String.fromCharCode(b);
  return out;
}

/** A byte string to display text: UTF-8 when valid, else redis-cli escapes. */
export function fromBytes(s: string): string {
  const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0));
  try {
    const t = dec.decode(bytes);
    // eslint-disable-next-line no-control-regex
    if (!/[\x00-\x08\x0e-\x1f\x7f]/.test(t)) return t;
  } catch {
    /* not UTF-8 */
  }
  return [...bytes].map((b) => (b >= 32 && b < 127 && b !== 92 ? String.fromCharCode(b) : `\\x${b.toString(16).padStart(2, "0")}`)).join("");
}

function parseInt64(s: string): number {
  if (!/^-?\d+$/.test(s)) throw new RedisError(NOT_INT);
  const n = Number(s);
  if (!Number.isSafeInteger(n)) throw new RedisError(NOT_INT);
  return n;
}

function parseFloatArg(s: string, err = NOT_FLOAT): number {
  const t = s.toLowerCase();
  if (t === "inf" || t === "+inf") return Infinity;
  if (t === "-inf") return -Infinity;
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) throw new RedisError(err);
  return Number(s);
}

/** Redis formats doubles with up to 17 significant digits. */
export function fmtScore(n: number): string {
  if (n === Infinity) return "inf";
  if (n === -Infinity) return "-inf";
  if (Number.isInteger(n) && Math.abs(n) < 1e17) return String(n);
  return String(Number(n.toPrecision(17)));
}

export function globToRegExp(pattern: string): RegExp {
  let re = "^";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "*") re += "[\\s\\S]*";
    else if (c === "?") re += "[\\s\\S]";
    else if (c === "[") {
      const end = pattern.indexOf("]", i + 1);
      if (end < 0) re += "\\[";
      else {
        let body = pattern.slice(i + 1, end);
        if (body.startsWith("^")) body = "^" + body.slice(1).replace(/\\/g, "\\\\");
        else body = body.replace(/\\/g, "\\\\");
        re += `[${body}]`;
        i = end;
      }
    } else if (c === "\\" && i + 1 < pattern.length) re += "\\" + pattern[++i];
    else re += c.replace(/[.+^${}()|\]\\/]/g, "\\$&");
  }
  return new RegExp(re + "$");
}

/** CRC16-CCITT (XMODEM), the hash Redis Cluster uses for key slots. */
export function crc16(s: string): number {
  let crc = 0;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

/** Cluster hash slot of a key (bytes), honouring {hash tags}. */
export function keySlot(key: string): number {
  const open = key.indexOf("{");
  if (open >= 0) {
    const close = key.indexOf("}", open + 1);
    if (close > open + 1) key = key.slice(open + 1, close);
  }
  return crc16(key) % 16384;
}

/* -------------------------------- geo -------------------------------- */

const GEO_LAT_MIN = -85.05112878;
const GEO_LAT_MAX = 85.05112878;
const EARTH_R = 6372797.560856;

function interleave(x: number, y: number): number {
  // 26 bits each; result has 52 bits, which a double holds exactly.
  let out = 0;
  for (let i = 25; i >= 0; i--) {
    out = out * 4 + ((y >> i) & 1) * 2 + ((x >> i) & 1);
  }
  return out;
}

export function geoEncode(lon: number, lat: number): number {
  const lonBits = Math.floor(((lon + 180) / 360) * (1 << 26));
  const latBits = Math.floor(((lat - GEO_LAT_MIN) / (GEO_LAT_MAX - GEO_LAT_MIN)) * (1 << 26));
  const clamp = (v: number) => Math.min((1 << 26) - 1, Math.max(0, v));
  // Longitude bits take the even positions (counted from the most significant bit pair's high bit).
  return interleave(clamp(latBits), clamp(lonBits));
}

export function geoDecode(score: number): [number, number] {
  let lat = 0;
  let lon = 0;
  let s = score;
  const bits: number[] = [];
  for (let i = 0; i < 52; i++) {
    bits.push(s % 2);
    s = Math.floor(s / 2);
  }
  // bits[0] is the least significant. Pairs from the top: (lon, lat) as encoded by interleave(lat, lon).
  for (let i = 25; i >= 0; i--) {
    lon = lon * 2 + bits[2 * i + 1];
    lat = lat * 2 + bits[2 * i];
  }
  const lonMin = -180 + (lon / (1 << 26)) * 360;
  const lonMax = -180 + ((lon + 1) / (1 << 26)) * 360;
  const latMin = GEO_LAT_MIN + (lat / (1 << 26)) * (GEO_LAT_MAX - GEO_LAT_MIN);
  const latMax = GEO_LAT_MIN + ((lat + 1) / (1 << 26)) * (GEO_LAT_MAX - GEO_LAT_MIN);
  return [(lonMin + lonMax) / 2, (latMin + latMax) / 2];
}

export function haversine(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const r = Math.PI / 180;
  const u = Math.sin(((lat2 - lat1) * r) / 2);
  const v = Math.sin(((lon2 - lon1) * r) / 2);
  return 2 * EARTH_R * Math.asin(Math.sqrt(u * u + Math.cos(lat1 * r) * Math.cos(lat2 * r) * v * v));
}

const UNITS: Record<string, number> = { m: 1, km: 1000, mi: 1609.34, ft: 0.3048 };

function unit(u: string): number {
  const f = UNITS[u.toLowerCase()];
  if (!f) throw new RedisError("ERR unsupported unit provided. please use M, KM, FT, MI");
  return f;
}

/** Four decimals, as GEODIST and WITHDIST print. */
const fmtDist = (m: number) => (Math.round(m * 10000) / 10000).toFixed(4);

/* ------------------------------ tokenizer ---------------------------- */

/** Splits a redis-cli line into arguments: whitespace separated, "double" and 'single' quotes. */
export function tokenize(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < line.length) {
    while (i < line.length && /\s/.test(line[i])) i++;
    if (i >= line.length) break;
    let tok = "";
    if (line[i] === '"') {
      // Bytes are built directly: typed characters as UTF-8, \xNN as one raw byte.
      i++;
      while (i < line.length && line[i] !== '"') {
        if (line[i] === "\\" && i + 1 < line.length) {
          const e = line[++i];
          if (e === "x" && /^[0-9a-f]{2}/i.test(line.slice(i + 1, i + 3))) {
            tok += String.fromCharCode(parseInt(line.slice(i + 1, i + 3), 16));
            i += 3;
            continue;
          }
          tok += e === "n" ? "\n" : e === "t" ? "\t" : e === "r" ? "\r" : toBytes(e);
          i++;
        } else {
          const cp = line.codePointAt(i)!;
          const ch = String.fromCodePoint(cp);
          tok += toBytes(ch);
          i += ch.length;
        }
      }
      if (line[i] !== '"') throw new RedisError("Invalid argument(s): unbalanced quotes");
      i++;
      out.push(tok);
    } else if (line[i] === "'") {
      i++;
      while (i < line.length && line[i] !== "'") {
        if (line[i] === "\\" && line[i + 1] === "'") i++;
        tok += line[i++];
      }
      if (line[i] !== "'") throw new RedisError("Invalid argument(s): unbalanced quotes");
      i++;
      out.push(toBytes(tok));
    } else {
      while (i < line.length && !/\s/.test(line[i])) tok += line[i++];
      out.push(toBytes(tok));
    }
  }
  return out;
}

/* ------------------------------ database ----------------------------- */

export interface CommandResult {
  command: string;
  args: string[];
  reply: Reply;
}

/** One Redis database with a simulated clock. */
export class RedisDatabase {
  private data = new Map<string, Entry>();
  now = CLOCK_START_MS;
  private queue: string[][] | null = null;
  private queueError = false;
  private rng = 0x2f6b9a1d;

  clone(): RedisDatabase {
    const db = new RedisDatabase();
    db.now = this.now;
    db.rng = this.rng;
    for (const [k, e] of this.data) {
      const v = e.value;
      const copy: Value =
        v.type === "string"
          ? { type: "string", v: v.v }
          : v.type === "list"
            ? { type: "list", v: [...v.v] }
            : v.type === "set"
              ? { type: "set", v: new Set(v.v) }
              : v.type === "hll"
                ? { type: "hll", v: new Set(v.v) }
                : v.type === "zset"
                  ? { type: "zset", v: new Map(v.v) }
                  : { type: "hash", v: new Map(v.v) };
      db.data.set(k, { value: copy, expireAt: e.expireAt });
    }
    return db;
  }

  /** Runs a script: one command per line, # comments. Errors are replies, and the script continues (like redis-cli). */
  run(script: string): CommandResult[] {
    const out: CommandResult[] = [];
    for (const raw of script.split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("#") || line.startsWith("//")) continue;
      let args: string[];
      try {
        args = tokenize(line);
      } catch (e) {
        out.push({ command: line, args: [], reply: { t: "error", v: (e as Error).message } });
        continue;
      }
      if (!args.length) continue;
      out.push({ command: line, args, reply: this.exec(args) });
    }
    return out;
  }

  exec(args: string[]): Reply {
    const name = args[0].toUpperCase();
    if (this.queue && !["EXEC", "DISCARD", "MULTI", "WATCH"].includes(name)) {
      const spec = COMMANDS[name];
      if (!spec) {
        this.queueError = true;
        return { t: "error", v: `ERR unknown command '${fromBytes(args[0])}', with args beginning with: ${args.slice(1, 4).map((a) => `'${fromBytes(a)}'`).join(" ")}` };
      }
      if (!arityOk(spec.arity, args.length)) {
        this.queueError = true;
        return { t: "error", v: `ERR wrong number of arguments for '${name.toLowerCase()}' command` };
      }
      this.queue.push(args);
      return { t: "status", v: "QUEUED" };
    }
    try {
      return this.dispatch(name, args);
    } catch (e) {
      if (e instanceof RedisError) return { t: "error", v: e.message };
      throw e;
    }
  }

  private dispatch(name: string, args: string[]): Reply {
    const spec = COMMANDS[name];
    if (!spec) {
      if (UNSUPPORTED[name]) return { t: "error", v: `ERR ${name} is not available in this sandbox: ${UNSUPPORTED[name]}` };
      return { t: "error", v: `ERR unknown command '${fromBytes(args[0])}', with args beginning with: ${args.slice(1, 4).map((a) => `'${fromBytes(a)}'`).join(" ")}` };
    }
    if (!arityOk(spec.arity, args.length)) return { t: "error", v: `ERR wrong number of arguments for '${name.toLowerCase()}' command` };
    return spec.fn(this, args.slice(1));
  }

  /* --------------------------- key space ---------------------------- */

  private alive(key: string): Entry | undefined {
    const e = this.data.get(key);
    if (e && e.expireAt !== null && e.expireAt <= this.now) {
      this.data.delete(key);
      return undefined;
    }
    return e;
  }

  keys(): string[] {
    return [...this.data.keys()].filter((k) => this.alive(k));
  }

  /** Snapshot of the key space for display and grading. */
  dump(): { key: string; type: string; ttl: number; value: unknown }[] {
    return this.keys()
      .sort()
      .map((k) => {
        const e = this.data.get(k)!;
        return { key: fromBytes(k), type: typeName(e.value), ttl: e.expireAt === null ? -1 : Math.ceil((e.expireAt - this.now) / 1000), value: showValue(e.value) };
      });
  }

  get(key: string, type?: Value["type"]): Value | undefined {
    const e = this.alive(key);
    if (!e) return undefined;
    if (type && e.value.type !== type && !(type === "string" && e.value.type === "hll")) throw new RedisError(WRONGTYPE);
    return e.value;
  }

  getOrCreate<T extends Value["type"]>(key: string, type: T): Extract<Value, { type: T }> {
    const v = this.get(key, type);
    if (v) {
      if (v.type !== type) throw new RedisError(WRONGTYPE);
      return v as Extract<Value, { type: T }>;
    }
    const fresh = (
      type === "string"
        ? { type, v: "" }
        : type === "list"
          ? { type, v: [] }
          : type === "set" || type === "hll"
            ? { type, v: new Set() }
            : { type, v: new Map() }
    ) as Extract<Value, { type: T }>;
    this.data.set(key, { value: fresh, expireAt: null });
    return fresh;
  }

  set(key: string, value: Value, keepTtl = false) {
    const old = this.alive(key);
    this.data.set(key, { value, expireAt: keepTtl && old ? old.expireAt : null });
  }

  del(key: string): boolean {
    const had = !!this.alive(key);
    this.data.delete(key);
    return had;
  }

  /** Removes empty aggregates, as Redis does. */
  tidy(key: string) {
    const e = this.data.get(key);
    if (!e) return;
    const v = e.value;
    const size = v.type === "list" ? v.v.length : v.type === "set" || v.type === "zset" || v.type === "hash" ? v.v.size : 1;
    if (size === 0) this.data.delete(key);
  }

  entry(key: string) {
    return this.alive(key);
  }

  random(): number {
    // mulberry32: SPOP and SRANDMEMBER are reproducible.
    let t = (this.rng += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /* ---------------------------- MULTI ------------------------------- */

  multi(): Reply {
    if (this.queue) throw new RedisError("ERR MULTI calls can not be nested");
    this.queue = [];
    this.queueError = false;
    return OK;
  }

  execQueue(): Reply {
    if (!this.queue) throw new RedisError("ERR EXEC without MULTI");
    const q = this.queue;
    const failed = this.queueError;
    this.queue = null;
    this.queueError = false;
    if (failed) throw new RedisError("EXECABORT Transaction discarded because of previous errors.");
    return arr(q.map((a) => this.exec(a)));
  }

  discard(): Reply {
    if (!this.queue) throw new RedisError("ERR DISCARD without MULTI");
    this.queue = null;
    this.queueError = false;
    return OK;
  }
}

function typeName(v: Value): string {
  return v.type === "hll" ? "string" : v.type;
}

function showValue(v: Value): unknown {
  switch (v.type) {
    case "string":
      return fromBytes(v.v);
    case "hll":
      return `HyperLogLog of ${v.v.size} element(s)`;
    case "list":
      return v.v.map(fromBytes);
    case "set":
      return [...v.v].map(fromBytes).sort();
    case "zset":
      return sortedZ(v.v).map(([m, s]) => [fromBytes(m), s]);
    case "hash":
      return Object.fromEntries([...v.v].map(([k, x]) => [fromBytes(k), fromBytes(x)]));
  }
}

function arityOk(arity: number, n: number): boolean {
  return arity >= 0 ? n === arity : n >= -arity;
}

function sortedZ(z: Map<string, number>): [string, number][] {
  return [...z].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/* ------------------------------ commands ------------------------------ */

type Fn = (db: RedisDatabase, a: string[]) => Reply;
const COMMANDS: Record<string, { arity: number; fn: Fn }> = {};
const cmd = (name: string, arity: number, fn: Fn) => (COMMANDS[name] = { arity, fn });

const UNSUPPORTED: Record<string, string> = {
  EVAL: "Lua scripting is not emulated; use MULTI/EXEC, and read about scripts in the module.",
  EVALSHA: "Lua scripting is not emulated.",
  FUNCTION: "Redis functions are not emulated.",
  SUBSCRIBE: "pub/sub needs several clients; this sandbox has one.",
  PUBLISH: "pub/sub needs several clients; this sandbox has one.",
  PSUBSCRIBE: "pub/sub needs several clients; this sandbox has one.",
  XADD: "streams are not emulated.",
  XRANGE: "streams are not emulated.",
  XREAD: "streams are not emulated.",
  WAIT: "replication is not emulated.",
  SAVE: "persistence (RDB, AOF) is not emulated.",
  BGSAVE: "persistence (RDB, AOF) is not emulated.",
  BGREWRITEAOF: "persistence (RDB, AOF) is not emulated.",
  CONFIG: "server configuration is not emulated.",
  SELECT: "this sandbox has a single database (0).",
};

/* ---- connection, server, clock ---- */
cmd("PING", -1, (_db, a) => (a.length ? bulk(a[0]) : { t: "status", v: "PONG" }));
cmd("ECHO", 2, (_db, a) => bulk(a[0]));
cmd("TIME", 1, (db) => bulks([String(Math.floor(db.now / 1000)), String((db.now % 1000) * 1000)]));
cmd("DBSIZE", 1, (db) => int(db.keys().length));
cmd("FLUSHDB", -1, (db) => {
  for (const k of db.keys()) db.del(k);
  return OK;
});
cmd("FLUSHALL", -1, (db) => COMMANDS.FLUSHDB.fn(db, []));
/** Not a Redis command: moves the simulated clock forward so expirations can be observed. */
cmd("CLOCK.ADVANCE", 2, (db, a) => {
  const s = parseFloatArg(a[0], NOT_FLOAT);
  if (s < 0) throw new RedisError("ERR the clock only moves forward");
  db.now += Math.round(s * 1000);
  return { t: "status", v: `OK, clock is now ${new Date(db.now).toISOString()}` };
});
cmd("CLUSTER", -2, (_db, a) => {
  const sub = a[0].toUpperCase();
  if (sub === "KEYSLOT" && a.length === 2) return int(keySlot(a[1]));
  throw new RedisError(`ERR only CLUSTER KEYSLOT key is available in this sandbox`);
});
cmd("MULTI", 1, (db) => db.multi());
cmd("EXEC", 1, (db) => db.execQueue());
cmd("DISCARD", 1, (db) => db.discard());
cmd("WATCH", -2, () => OK);
cmd("UNWATCH", 1, () => OK);

/* ---- keys ---- */
cmd("DEL", -2, (db, a) => int(a.filter((k) => db.del(k)).length));
cmd("UNLINK", -2, (db, a) => int(a.filter((k) => db.del(k)).length));
cmd("EXISTS", -2, (db, a) => int(a.filter((k) => db.entry(k)).length));
cmd("TYPE", 2, (db, a) => {
  const e = db.entry(a[0]);
  return { t: "status", v: e ? typeName(e.value) : "none" };
});
cmd("KEYS", 2, (db, a) => {
  const re = globToRegExp(a[0]);
  return bulks(db.keys().filter((k) => re.test(k)).sort());
});
cmd("SCAN", -2, (db, a) => {
  let re: RegExp | null = null;
  let type: string | null = null;
  for (let i = 1; i < a.length; i += 2) {
    const o = a[i].toUpperCase();
    if (o === "MATCH") re = globToRegExp(a[i + 1] ?? "");
    else if (o === "TYPE") type = (a[i + 1] ?? "").toLowerCase();
    else if (o !== "COUNT") throw new RedisError(SYNTAX);
  }
  const keys = db
    .keys()
    .filter((k) => (!re || re.test(k)) && (!type || typeName(db.entry(k)!.value) === type))
    .sort();
  return arr([bulk("0"), bulks(keys)]);
});
cmd("RENAME", 3, (db, a) => {
  const e = db.entry(a[0]);
  if (!e) throw new RedisError("ERR no such key");
  db.del(a[0]);
  db.set(a[1], e.value);
  db.entry(a[1])!.expireAt = e.expireAt;
  return OK;
});
cmd("RENAMENX", 3, (db, a) => {
  if (!db.entry(a[0])) throw new RedisError("ERR no such key");
  if (db.entry(a[1])) return int(0);
  COMMANDS.RENAME.fn(db, a);
  return int(1);
});

function expireGeneric(db: RedisDatabase, key: string, atMs: number, flags: string[]): Reply {
  const e = db.entry(key);
  if (!e) return int(0);
  const f = new Set(flags.map((x) => x.toUpperCase()));
  for (const x of f) if (!["NX", "XX", "GT", "LT"].includes(x)) throw new RedisError(`ERR Unsupported option ${x}`);
  const cur = e.expireAt;
  if (f.has("NX") && cur !== null) return int(0);
  if (f.has("XX") && cur === null) return int(0);
  if (f.has("GT") && (cur === null || atMs <= cur)) return int(0);
  if (f.has("LT") && cur !== null && atMs >= cur) return int(0);
  if (atMs <= db.now) db.del(key);
  else e.expireAt = atMs;
  return int(1);
}
cmd("EXPIRE", -3, (db, a) => expireGeneric(db, a[0], db.now + parseInt64(a[1]) * 1000, a.slice(2)));
cmd("PEXPIRE", -3, (db, a) => expireGeneric(db, a[0], db.now + parseInt64(a[1]), a.slice(2)));
cmd("EXPIREAT", -3, (db, a) => expireGeneric(db, a[0], parseInt64(a[1]) * 1000, a.slice(2)));
cmd("PEXPIREAT", -3, (db, a) => expireGeneric(db, a[0], parseInt64(a[1]), a.slice(2)));
cmd("TTL", 2, (db, a) => {
  const e = db.entry(a[0]);
  if (!e) return int(-2);
  return int(e.expireAt === null ? -1 : Math.round((e.expireAt - db.now) / 1000));
});
cmd("PTTL", 2, (db, a) => {
  const e = db.entry(a[0]);
  if (!e) return int(-2);
  return int(e.expireAt === null ? -1 : e.expireAt - db.now);
});
cmd("EXPIRETIME", 2, (db, a) => {
  const e = db.entry(a[0]);
  if (!e) return int(-2);
  return int(e.expireAt === null ? -1 : Math.floor(e.expireAt / 1000));
});
cmd("PERSIST", 2, (db, a) => {
  const e = db.entry(a[0]);
  if (!e || e.expireAt === null) return int(0);
  e.expireAt = null;
  return int(1);
});

/* ---- strings ---- */
function str(db: RedisDatabase, key: string): string | null {
  const v = db.get(key, "string");
  if (!v) return null;
  if (v.type === "hll") throw new RedisError("ERR this sandbox stores HyperLogLogs as exact sets and cannot show their bytes; use PFCOUNT");
  return (v as { v: string }).v;
}

cmd("GET", 2, (db, a) => bulk(str(db, a[0])));
cmd("SET", -3, (db, a) => {
  const [key, value, ...opts] = a;
  let nx = false;
  let xx = false;
  let get = false;
  let keepTtl = false;
  let expireAt: number | null = null;
  for (let i = 0; i < opts.length; i++) {
    const o = opts[i].toUpperCase();
    const num = () => {
      if (i + 1 >= opts.length) throw new RedisError(SYNTAX);
      const n = parseInt64(opts[++i]);
      if (n <= 0) throw new RedisError("ERR invalid expire time in 'set' command");
      return n;
    };
    if (o === "NX") nx = true;
    else if (o === "XX") xx = true;
    else if (o === "GET") get = true;
    else if (o === "KEEPTTL") keepTtl = true;
    else if (o === "EX") expireAt = db.now + num() * 1000;
    else if (o === "PX") expireAt = db.now + num();
    else if (o === "EXAT") expireAt = num() * 1000;
    else if (o === "PXAT") expireAt = num();
    else throw new RedisError(SYNTAX);
  }
  if (nx && xx) throw new RedisError(SYNTAX);
  const old = get ? str(db, key) : null;
  const exists = !!db.entry(key);
  if ((nx && exists) || (xx && !exists)) return get ? bulk(old) : NIL;
  db.set(key, { type: "string", v: value }, keepTtl);
  if (expireAt !== null) db.entry(key)!.expireAt = expireAt;
  return get ? bulk(old) : OK;
});
cmd("SETNX", 3, (db, a) => {
  if (db.entry(a[0])) return int(0);
  db.set(a[0], { type: "string", v: a[1] });
  return int(1);
});
cmd("SETEX", 4, (db, a) => {
  const s = parseInt64(a[1]);
  if (s <= 0) throw new RedisError("ERR invalid expire time in 'setex' command");
  db.set(a[0], { type: "string", v: a[2] });
  db.entry(a[0])!.expireAt = db.now + s * 1000;
  return OK;
});
cmd("PSETEX", 4, (db, a) => {
  const s = parseInt64(a[1]);
  if (s <= 0) throw new RedisError("ERR invalid expire time in 'psetex' command");
  db.set(a[0], { type: "string", v: a[2] });
  db.entry(a[0])!.expireAt = db.now + s;
  return OK;
});
cmd("GETDEL", 2, (db, a) => {
  const v = str(db, a[0]);
  if (v !== null) db.del(a[0]);
  return bulk(v);
});
cmd("GETEX", -2, (db, a) => {
  const v = str(db, a[0]);
  if (v === null) return NIL;
  const e = db.entry(a[0])!;
  const o = (a[1] ?? "").toUpperCase();
  if (o === "PERSIST") e.expireAt = null;
  else if (o === "EX") e.expireAt = db.now + parseInt64(a[2]) * 1000;
  else if (o === "PX") e.expireAt = db.now + parseInt64(a[2]);
  else if (o) throw new RedisError(SYNTAX);
  return bulk(v);
});
cmd("GETSET", 3, (db, a) => {
  const old = str(db, a[0]);
  db.set(a[0], { type: "string", v: a[1] });
  return bulk(old);
});
cmd("MSET", -3, (db, a) => {
  if (a.length % 2) throw new RedisError("ERR wrong number of arguments for 'mset' command");
  for (let i = 0; i < a.length; i += 2) db.set(a[i], { type: "string", v: a[i + 1] });
  return OK;
});
cmd("MSETNX", -3, (db, a) => {
  if (a.length % 2) throw new RedisError("ERR wrong number of arguments for 'msetnx' command");
  for (let i = 0; i < a.length; i += 2) if (db.entry(a[i])) return int(0);
  for (let i = 0; i < a.length; i += 2) db.set(a[i], { type: "string", v: a[i + 1] });
  return int(1);
});
cmd("MGET", -2, (db, a) =>
  arr(
    a.map((k) => {
      const e = db.entry(k);
      return bulk(e && e.value.type === "string" ? e.value.v : null);
    }),
  ),
);
function incrBy(db: RedisDatabase, key: string, by: number): Reply {
  const cur = str(db, key);
  const n = cur === null ? 0 : parseInt64(cur);
  const next = n + by;
  if (!Number.isSafeInteger(next)) throw new RedisError("ERR increment or decrement would overflow");
  db.set(key, { type: "string", v: String(next) }, true);
  return int(next);
}
cmd("INCR", 2, (db, a) => incrBy(db, a[0], 1));
cmd("DECR", 2, (db, a) => incrBy(db, a[0], -1));
cmd("INCRBY", 3, (db, a) => incrBy(db, a[0], parseInt64(a[1])));
cmd("DECRBY", 3, (db, a) => incrBy(db, a[0], -parseInt64(a[1])));
cmd("INCRBYFLOAT", 3, (db, a) => {
  const cur = str(db, a[0]);
  const n = cur === null ? 0 : parseFloatArg(cur);
  const next = n + parseFloatArg(a[1]);
  if (!Number.isFinite(next)) throw new RedisError("ERR increment would produce NaN or Infinity");
  const s = fmtScore(Number(next.toPrecision(17)));
  db.set(a[0], { type: "string", v: s }, true);
  return bulk(s);
});
cmd("APPEND", 3, (db, a) => {
  const cur = str(db, a[0]) ?? "";
  db.set(a[0], { type: "string", v: cur + a[1] }, true);
  return int(cur.length + a[1].length);
});
cmd("STRLEN", 2, (db, a) => int((str(db, a[0]) ?? "").length));
function rangeIdx(start: number, end: number, len: number): [number, number] {
  if (start < 0) start = Math.max(0, len + start);
  if (end < 0) end = len + end;
  end = Math.min(end, len - 1);
  return [start, end];
}
cmd("GETRANGE", 4, (db, a) => {
  const s = str(db, a[0]) ?? "";
  const [i, j] = rangeIdx(parseInt64(a[1]), parseInt64(a[2]), s.length);
  return bulk(i > j ? "" : s.slice(i, j + 1));
});
cmd("SETRANGE", 4, (db, a) => {
  const off = parseInt64(a[1]);
  if (off < 0) throw new RedisError("ERR offset is out of range");
  let s = str(db, a[0]) ?? "";
  if (s.length < off) s += "\0".repeat(off - s.length);
  s = s.slice(0, off) + a[2] + s.slice(off + a[2].length);
  db.set(a[0], { type: "string", v: s }, true);
  return int(s.length);
});

/* ---- bitmaps ---- */
cmd("SETBIT", 4, (db, a) => {
  const off = parseInt64(a[1]);
  if (off < 0 || off >= 2 ** 32) throw new RedisError("ERR bit offset is not an integer or out of range");
  if (a[2] !== "0" && a[2] !== "1") throw new RedisError("ERR bit is not an integer or out of range");
  let s = str(db, a[0]) ?? "";
  const byte = Math.floor(off / 8);
  if (s.length <= byte) s += "\0".repeat(byte + 1 - s.length);
  const mask = 1 << (7 - (off % 8));
  const cur = s.charCodeAt(byte);
  const old = cur & mask ? 1 : 0;
  const next = a[2] === "1" ? cur | mask : cur & ~mask;
  s = s.slice(0, byte) + String.fromCharCode(next) + s.slice(byte + 1);
  db.set(a[0], { type: "string", v: s }, true);
  return int(old);
});
cmd("GETBIT", 3, (db, a) => {
  const off = parseInt64(a[1]);
  if (off < 0) throw new RedisError("ERR bit offset is not an integer or out of range");
  const s = str(db, a[0]) ?? "";
  const byte = Math.floor(off / 8);
  if (byte >= s.length) return int(0);
  return int(s.charCodeAt(byte) & (1 << (7 - (off % 8))) ? 1 : 0);
});
const popcount = (b: number) => {
  let n = 0;
  for (; b; b &= b - 1) n++;
  return n;
};
cmd("BITCOUNT", -2, (db, a) => {
  const s = str(db, a[0]) ?? "";
  if (a.length === 1) return int([...s].reduce((n, c) => n + popcount(c.charCodeAt(0)), 0));
  if (a.length !== 3 && a.length !== 4) throw new RedisError(SYNTAX);
  const bitMode = (a[3] ?? "BYTE").toUpperCase();
  if (bitMode !== "BYTE" && bitMode !== "BIT") throw new RedisError(SYNTAX);
  const len = bitMode === "BIT" ? s.length * 8 : s.length;
  const [i, j] = rangeIdx(parseInt64(a[1]), parseInt64(a[2]), len);
  let n = 0;
  for (let k = i; k <= j; k++) {
    if (bitMode === "BYTE") n += popcount(s.charCodeAt(k));
    else n += s.charCodeAt(k >> 3) & (1 << (7 - (k & 7))) ? 1 : 0;
  }
  return int(n);
});
cmd("BITOP", -4, (db, a) => {
  const op = a[0].toUpperCase();
  const srcs = a.slice(2).map((k) => str(db, k) ?? "");
  if (op === "NOT" && srcs.length !== 1) throw new RedisError("ERR BITOP NOT must be called with a single source key.");
  if (!["AND", "OR", "XOR", "NOT"].includes(op)) throw new RedisError(SYNTAX);
  const len = Math.max(0, ...srcs.map((s) => s.length));
  let out = "";
  for (let i = 0; i < len; i++) {
    const bytes = srcs.map((s) => (i < s.length ? s.charCodeAt(i) : 0));
    const b = op === "NOT" ? ~bytes[0] & 0xff : bytes.reduce((x, y) => (op === "AND" ? x & y : op === "OR" ? x | y : x ^ y));
    out += String.fromCharCode(b);
  }
  if (len === 0) db.del(a[1]);
  else db.set(a[1], { type: "string", v: out });
  return int(len);
});
cmd("BITPOS", -3, (db, a) => {
  const s = str(db, a[0]) ?? "";
  const bit = a[1] === "1" ? 1 : a[1] === "0" ? 0 : (() => { throw new RedisError("ERR The bit argument must be 1 or 0."); })();
  const hasEnd = a.length >= 4;
  const [i, j] = rangeIdx(a.length >= 3 ? parseInt64(a[2]) : 0, hasEnd ? parseInt64(a[3]) : s.length - 1, s.length);
  for (let k = i * 8; k <= j * 8 + 7 && k < s.length * 8; k++) {
    if (((s.charCodeAt(k >> 3) >> (7 - (k & 7))) & 1) === bit) return int(k);
  }
  if (bit === 0 && !hasEnd) return int(s.length ? s.length * 8 : 0);
  return int(-1);
});

/* ---- lists ---- */
function list(db: RedisDatabase, key: string): string[] | null {
  const v = db.get(key, "list");
  return v ? (v as { v: string[] }).v : null;
}
cmd("LPUSH", -3, (db, a) => {
  const l = db.getOrCreate(a[0], "list").v;
  for (const x of a.slice(1)) l.unshift(x);
  return int(l.length);
});
cmd("RPUSH", -3, (db, a) => {
  const l = db.getOrCreate(a[0], "list").v;
  l.push(...a.slice(1));
  return int(l.length);
});
cmd("LPUSHX", -3, (db, a) => (list(db, a[0]) ? COMMANDS.LPUSH.fn(db, a) : int(0)));
cmd("RPUSHX", -3, (db, a) => (list(db, a[0]) ? COMMANDS.RPUSH.fn(db, a) : int(0)));
function pop(db: RedisDatabase, a: string[], left: boolean): Reply {
  const l = list(db, a[0]);
  if (a.length > 2) throw new RedisError(SYNTAX);
  if (a.length === 2) {
    const n = parseInt64(a[1]);
    if (n < 0) throw new RedisError("ERR value is out of range, must be positive");
    if (!l) return arr(null);
    const out = left ? l.splice(0, n) : l.splice(Math.max(0, l.length - n)).reverse();
    db.tidy(a[0]);
    return bulks(out);
  }
  if (!l) return NIL;
  const v = left ? l.shift()! : l.pop()!;
  db.tidy(a[0]);
  return bulk(v);
}
cmd("LPOP", -2, (db, a) => pop(db, a, true));
cmd("RPOP", -2, (db, a) => pop(db, a, false));
/** No other client can push, so a blocking pop on an empty list returns nil at once (as after its timeout). */
function bpop(db: RedisDatabase, a: string[], left: boolean): Reply {
  for (const k of a.slice(0, -1)) {
    const l = list(db, k);
    if (l && l.length) {
      const v = left ? l.shift()! : l.pop()!;
      db.tidy(k);
      return bulks([k, v]);
    }
  }
  return arr(null);
}
cmd("BLPOP", -3, (db, a) => bpop(db, a, true));
cmd("BRPOP", -3, (db, a) => bpop(db, a, false));
cmd("LLEN", 2, (db, a) => int(list(db, a[0])?.length ?? 0));
cmd("LRANGE", 4, (db, a) => {
  const l = list(db, a[0]) ?? [];
  const [i, j] = rangeIdx(parseInt64(a[1]), parseInt64(a[2]), l.length);
  return bulks(i > j ? [] : l.slice(i, j + 1));
});
cmd("LINDEX", 3, (db, a) => {
  const l = list(db, a[0]) ?? [];
  let i = parseInt64(a[1]);
  if (i < 0) i += l.length;
  return bulk(l[i] ?? null);
});
cmd("LSET", 4, (db, a) => {
  const l = list(db, a[0]);
  if (!l) throw new RedisError("ERR no such key");
  let i = parseInt64(a[1]);
  if (i < 0) i += l.length;
  if (i < 0 || i >= l.length) throw new RedisError("ERR index out of range");
  l[i] = a[2];
  return OK;
});
cmd("LREM", 4, (db, a) => {
  const l = list(db, a[0]);
  if (!l) return int(0);
  const count = parseInt64(a[1]);
  let removed = 0;
  const limit = count === 0 ? Infinity : Math.abs(count);
  if (count >= 0) {
    for (let i = 0; i < l.length && removed < limit; i++) if (l[i] === a[2]) {
      l.splice(i--, 1);
      removed++;
    }
  } else {
    for (let i = l.length - 1; i >= 0 && removed < limit; i--) if (l[i] === a[2]) {
      l.splice(i, 1);
      removed++;
    }
  }
  db.tidy(a[0]);
  return int(removed);
});
cmd("LTRIM", 4, (db, a) => {
  const l = list(db, a[0]);
  if (!l) return OK;
  const [i, j] = rangeIdx(parseInt64(a[1]), parseInt64(a[2]), l.length);
  const keep = i > j ? [] : l.slice(i, j + 1);
  l.splice(0, l.length, ...keep);
  db.tidy(a[0]);
  return OK;
});
cmd("LINSERT", 5, (db, a) => {
  const l = list(db, a[0]);
  if (!l) return int(0);
  const where = a[1].toUpperCase();
  if (where !== "BEFORE" && where !== "AFTER") throw new RedisError(SYNTAX);
  const i = l.indexOf(a[2]);
  if (i < 0) return int(-1);
  l.splice(where === "BEFORE" ? i : i + 1, 0, a[3]);
  return int(l.length);
});
cmd("LPOS", -3, (db, a) => {
  const l = list(db, a[0]) ?? [];
  const i = l.indexOf(a[1]);
  return i < 0 ? NIL : int(i);
});
cmd("LMOVE", 5, (db, a) => {
  const src = list(db, a[0]);
  if (!src || !src.length) return NIL;
  const from = a[2].toUpperCase();
  const to = a[3].toUpperCase();
  if (!["LEFT", "RIGHT"].includes(from) || !["LEFT", "RIGHT"].includes(to)) throw new RedisError(SYNTAX);
  if (db.entry(a[1]) && db.entry(a[1])!.value.type !== "list") throw new RedisError(WRONGTYPE);
  const v = from === "LEFT" ? src.shift()! : src.pop()!;
  db.tidy(a[0]);
  const dst = db.getOrCreate(a[1], "list").v;
  if (to === "LEFT") dst.unshift(v);
  else dst.push(v);
  return bulk(v);
});
cmd("RPOPLPUSH", 3, (db, a) => COMMANDS.LMOVE.fn(db, [a[0], a[1], "RIGHT", "LEFT"]));

/* ---- sets ---- */
function set(db: RedisDatabase, key: string): Set<string> | null {
  const v = db.get(key, "set");
  return v ? (v as { v: Set<string> }).v : null;
}
const sorted = (s: Iterable<string>) => [...s].sort();
cmd("SADD", -3, (db, a) => {
  const s = db.getOrCreate(a[0], "set").v;
  let n = 0;
  for (const x of a.slice(1))
    if (!s.has(x)) {
      s.add(x);
      n++;
    }
  return int(n);
});
cmd("SREM", -3, (db, a) => {
  const s = set(db, a[0]);
  if (!s) return int(0);
  const n = a.slice(1).filter((x) => s.delete(x)).length;
  db.tidy(a[0]);
  return int(n);
});
/** Set replies are sorted here; real Redis returns them in an unspecified order. */
cmd("SMEMBERS", 2, (db, a) => bulks(sorted(set(db, a[0]) ?? [])));
cmd("SISMEMBER", 3, (db, a) => int(set(db, a[0])?.has(a[1]) ? 1 : 0));
cmd("SMISMEMBER", -3, (db, a) => {
  const s = set(db, a[0]);
  return arr(a.slice(1).map((x) => int(s?.has(x) ? 1 : 0)));
});
cmd("SCARD", 2, (db, a) => int(set(db, a[0])?.size ?? 0));
function setAlgebra(db: RedisDatabase, keys: string[], op: "inter" | "union" | "diff"): Set<string> {
  const sets = keys.map((k) => set(db, k) ?? new Set<string>());
  let out = new Set(sets[0]);
  for (const s of sets.slice(1)) {
    if (op === "inter") out = new Set([...out].filter((x) => s.has(x)));
    else if (op === "union") for (const x of s) out.add(x);
    else out = new Set([...out].filter((x) => !s.has(x)));
  }
  return out;
}
for (const [name, op] of [
  ["SINTER", "inter"],
  ["SUNION", "union"],
  ["SDIFF", "diff"],
] as const) {
  cmd(name, -2, (db, a) => bulks(sorted(setAlgebra(db, a, op))));
  cmd(`${name}STORE`, -3, (db, a) => {
    const r = setAlgebra(db, a.slice(1), op);
    db.del(a[0]);
    if (r.size) db.set(a[0], { type: "set", v: r });
    return int(r.size);
  });
}
cmd("SINTERCARD", -3, (db, a) => {
  const n = parseInt64(a[0]);
  const keys = a.slice(1, 1 + n);
  let size = setAlgebra(db, keys, "inter").size;
  const li = a.findIndex((x, i) => i > n && x.toUpperCase() === "LIMIT");
  if (li > 0) {
    const lim = parseInt64(a[li + 1]);
    if (lim > 0) size = Math.min(size, lim);
  }
  return int(size);
});
cmd("SMOVE", 4, (db, a) => {
  const s = set(db, a[0]);
  if (!s || !s.has(a[2])) return int(0);
  if (db.entry(a[1]) && db.entry(a[1])!.value.type !== "set") throw new RedisError(WRONGTYPE);
  s.delete(a[2]);
  db.tidy(a[0]);
  db.getOrCreate(a[1], "set").v.add(a[2]);
  return int(1);
});
cmd("SPOP", -2, (db, a) => {
  const s = set(db, a[0]);
  const count = a[1] === undefined ? null : parseInt64(a[1]);
  if (!s) return count === null ? NIL : arr([]);
  const items = sorted(s);
  const out: string[] = [];
  for (let k = 0; k < (count ?? 1) && items.length; k++) out.push(items.splice(Math.floor(db.random() * items.length), 1)[0]);
  for (const x of out) s.delete(x);
  db.tidy(a[0]);
  return count === null ? bulk(out[0] ?? null) : bulks(out);
});
cmd("SRANDMEMBER", -2, (db, a) => {
  const s = sorted(set(db, a[0]) ?? []);
  if (a[1] === undefined) return bulk(s.length ? s[Math.floor(db.random() * s.length)] : null);
  const n = parseInt64(a[1]);
  if (n >= 0) {
    const pool = [...s];
    const out: string[] = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(db.random() * pool.length), 1)[0]);
    return bulks(out);
  }
  return bulks(s.length ? Array.from({ length: -n }, () => s[Math.floor(db.random() * s.length)]) : []);
});

/* ---- sorted sets ---- */
function zset(db: RedisDatabase, key: string): Map<string, number> | null {
  const v = db.get(key, "zset");
  return v ? (v as { v: Map<string, number> }).v : null;
}
cmd("ZADD", -4, (db, a) => {
  const key = a[0];
  let i = 1;
  const f = new Set<string>();
  while (i < a.length && ["NX", "XX", "GT", "LT", "CH", "INCR"].includes(a[i].toUpperCase())) f.add(a[i++].toUpperCase());
  const pairs = a.slice(i);
  if (!pairs.length || pairs.length % 2) throw new RedisError(SYNTAX);
  if (f.has("NX") && (f.has("XX") || f.has("GT") || f.has("LT"))) throw new RedisError("ERR XX and NX options at the same time are not compatible");
  if (f.has("INCR") && pairs.length !== 2) throw new RedisError("ERR INCR option supports a single increment-element pair");
  const scores = pairs.filter((_, k) => k % 2 === 0).map((s) => parseFloatArg(s));
  if (!zset(db, key) && f.has("XX")) return f.has("INCR") ? NIL : int(0);
  const z = db.getOrCreate(key, "zset").v;
  let added = 0;
  let changed = 0;
  let last: number | null = null;
  for (let k = 0; k < pairs.length; k += 2) {
    const m = pairs[k + 1];
    const old = z.get(m);
    let s = scores[k / 2];
    if (f.has("INCR")) s = (old ?? 0) + s;
    if (old === undefined) {
      if (f.has("XX")) continue;
    } else {
      if (f.has("NX")) continue;
      if (f.has("GT") && !(s > old)) continue;
      if (f.has("LT") && !(s < old)) continue;
    }
    if (old === undefined) added++;
    else if (old !== s) changed++;
    z.set(m, s);
    last = s;
  }
  db.tidy(key);
  if (f.has("INCR")) return last === null ? NIL : bulk(fmtScore(last));
  return int(f.has("CH") ? added + changed : added);
});
cmd("ZINCRBY", 4, (db, a) => {
  const z = db.getOrCreate(a[0], "zset").v;
  const s = (z.get(a[2]) ?? 0) + parseFloatArg(a[1]);
  z.set(a[2], s);
  return bulk(fmtScore(s));
});
cmd("ZSCORE", 3, (db, a) => {
  const s = zset(db, a[0])?.get(a[1]);
  return bulk(s === undefined ? null : fmtScore(s));
});
cmd("ZMSCORE", -3, (db, a) => {
  const z = zset(db, a[0]);
  return arr(a.slice(1).map((m) => bulk(z?.has(m) ? fmtScore(z.get(m)!) : null)));
});
cmd("ZCARD", 2, (db, a) => int(zset(db, a[0])?.size ?? 0));
cmd("ZREM", -3, (db, a) => {
  const z = zset(db, a[0]);
  if (!z) return int(0);
  const n = a.slice(1).filter((m) => z.delete(m)).length;
  db.tidy(a[0]);
  return int(n);
});

interface ScoreBound {
  v: number;
  open: boolean;
}
function scoreBound(s: string): ScoreBound {
  const open = s.startsWith("(");
  return { v: parseFloatArg(open ? s.slice(1) : s, "ERR min or max is not a float"), open };
}
const aboveMin = (x: number, b: ScoreBound) => (b.open ? x > b.v : x >= b.v);
const belowMax = (x: number, b: ScoreBound) => (b.open ? x < b.v : x <= b.v);

function lexBound(s: string): { v: string; open: boolean; inf: -1 | 0 | 1 } {
  if (s === "-") return { v: "", open: false, inf: -1 };
  if (s === "+") return { v: "", open: false, inf: 1 };
  if (s[0] === "(" || s[0] === "[") return { v: s.slice(1), open: s[0] === "(", inf: 0 };
  throw new RedisError("ERR min or max not valid string range item");
}

function withScores(items: [string, number][], ws: boolean): Reply {
  return bulks(ws ? items.flatMap(([m, s]) => [m, fmtScore(s)]) : items.map(([m]) => m));
}

/** ZRANGE key start stop [BYSCORE | BYLEX] [REV] [LIMIT offset count] [WITHSCORES] */
function zrange(db: RedisDatabase, a: string[], forceRev = false, forceBy: "score" | null = null): Reply {
  const [key, startArg, stopArg, ...opts] = a;
  let by: "rank" | "score" | "lex" = forceBy ?? "rank";
  let rev = forceRev;
  let ws = false;
  let limit: [number, number] | null = null;
  for (let i = 0; i < opts.length; i++) {
    const o = opts[i].toUpperCase();
    if (o === "BYSCORE") by = "score";
    else if (o === "BYLEX") by = "lex";
    else if (o === "REV") rev = true;
    else if (o === "WITHSCORES") ws = true;
    else if (o === "LIMIT") {
      if (opts[i + 2] === undefined) throw new RedisError(SYNTAX);
      limit = [parseInt64(opts[i + 1]), parseInt64(opts[i + 2])];
      i += 2;
    } else throw new RedisError(SYNTAX);
  }
  if (limit && by === "rank") throw new RedisError("ERR syntax error, LIMIT is only supported in combination with either BYSCORE or BYLEX");
  if (ws && by === "lex") throw new RedisError("ERR syntax error, WITHSCORES not supported in combination with BYLEX");
  const z = zset(db, key);
  let items = z ? sortedZ(z) : [];
  if (by === "rank") {
    if (rev) items.reverse();
    const [i, j] = rangeIdx(parseInt64(startArg), parseInt64(stopArg), items.length);
    return withScores(i > j ? [] : items.slice(i, j + 1), ws);
  }
  if (by === "score") {
    const [lo, hi] = rev ? [scoreBound(stopArg), scoreBound(startArg)] : [scoreBound(startArg), scoreBound(stopArg)];
    items = items.filter(([, s]) => aboveMin(s, lo) && belowMax(s, hi));
  } else {
    const [lo, hi] = rev ? [lexBound(stopArg), lexBound(startArg)] : [lexBound(startArg), lexBound(stopArg)];
    items = items.filter(([m]) => {
      const okLo = lo.inf === -1 || (lo.inf === 0 && (lo.open ? m > lo.v : m >= lo.v));
      const okHi = hi.inf === 1 || (hi.inf === 0 && (hi.open ? m < hi.v : m <= hi.v));
      return okLo && okHi;
    });
  }
  if (rev) items.reverse();
  if (limit) {
    const [off, count] = limit;
    items = off < 0 ? [] : items.slice(off, count < 0 ? undefined : off + count);
  }
  return withScores(items, ws);
}
cmd("ZRANGE", -4, (db, a) => zrange(db, a));
cmd("ZREVRANGE", -4, (db, a) => {
  if (a.length > 4 || (a[3] && a[3].toUpperCase() !== "WITHSCORES")) throw new RedisError(SYNTAX);
  return zrange(db, a, true);
});
cmd("ZRANGEBYSCORE", -4, (db, a) => zrange(db, a, false, "score"));
cmd("ZREVRANGEBYSCORE", -4, (db, a) => zrange(db, a, true, "score"));
cmd("ZRANGEBYLEX", -4, (db, a) => zrange(db, [...a.slice(0, 3), "BYLEX", ...a.slice(3)]));
cmd("ZCOUNT", 4, (db, a) => {
  const lo = scoreBound(a[1]);
  const hi = scoreBound(a[2]);
  return int([...(zset(db, a[0]) ?? new Map()).values()].filter((s) => aboveMin(s, lo) && belowMax(s, hi)).length);
});
function zrank(db: RedisDatabase, a: string[], rev: boolean): Reply {
  const z = zset(db, a[0]);
  if (!z || !z.has(a[1])) return a[2] ? arr(null) : NIL;
  const items = sortedZ(z);
  if (rev) items.reverse();
  const r = items.findIndex(([m]) => m === a[1]);
  if (a[2]) {
    if (a[2].toUpperCase() !== "WITHSCORE") throw new RedisError(SYNTAX);
    return arr([int(r), bulk(fmtScore(z.get(a[1])!))]);
  }
  return int(r);
}
cmd("ZRANK", -3, (db, a) => zrank(db, a, false));
cmd("ZREVRANK", -3, (db, a) => zrank(db, a, true));
cmd("ZREMRANGEBYRANK", 4, (db, a) => {
  const z = zset(db, a[0]);
  if (!z) return int(0);
  const items = sortedZ(z);
  const [i, j] = rangeIdx(parseInt64(a[1]), parseInt64(a[2]), items.length);
  const gone = i > j ? [] : items.slice(i, j + 1);
  for (const [m] of gone) z.delete(m);
  db.tidy(a[0]);
  return int(gone.length);
});
cmd("ZREMRANGEBYSCORE", 4, (db, a) => {
  const z = zset(db, a[0]);
  if (!z) return int(0);
  const lo = scoreBound(a[1]);
  const hi = scoreBound(a[2]);
  let n = 0;
  for (const [m, s] of [...z])
    if (aboveMin(s, lo) && belowMax(s, hi)) {
      z.delete(m);
      n++;
    }
  db.tidy(a[0]);
  return int(n);
});
function zpop(db: RedisDatabase, a: string[], max: boolean): Reply {
  const z = zset(db, a[0]);
  const n = a[1] === undefined ? 1 : parseInt64(a[1]);
  if (!z) return arr([]);
  const items = sortedZ(z);
  if (max) items.reverse();
  const out = items.slice(0, n);
  for (const [m] of out) z.delete(m);
  db.tidy(a[0]);
  return withScores(out, true);
}
cmd("ZPOPMIN", -2, (db, a) => zpop(db, a, false));
cmd("ZPOPMAX", -2, (db, a) => zpop(db, a, true));
function zstore(db: RedisDatabase, a: string[], op: "union" | "inter"): Reply {
  const dest = a[0];
  const n = parseInt64(a[1]);
  if (n < 1) throw new RedisError("ERR at least 1 input key is needed for ZUNIONSTORE/ZINTERSTORE");
  const keys = a.slice(2, 2 + n);
  if (keys.length !== n) throw new RedisError(SYNTAX);
  let weights = keys.map(() => 1);
  let agg = "SUM";
  const rest = a.slice(2 + n);
  for (let i = 0; i < rest.length; i++) {
    const o = rest[i].toUpperCase();
    if (o === "WEIGHTS") {
      weights = rest.slice(i + 1, i + 1 + n).map((w) => parseFloatArg(w, "ERR weight value is not a float"));
      if (weights.length !== n) throw new RedisError(SYNTAX);
      i += n;
    } else if (o === "AGGREGATE") {
      agg = (rest[++i] ?? "").toUpperCase();
      if (!["SUM", "MIN", "MAX"].includes(agg)) throw new RedisError(SYNTAX);
    } else throw new RedisError(SYNTAX);
  }
  const srcs = keys.map((k) => {
    const e = db.entry(k);
    if (!e) return new Map<string, number>();
    if (e.value.type === "set") return new Map([...e.value.v].map((m) => [m, 1]));
    if (e.value.type !== "zset") throw new RedisError(WRONGTYPE);
    return e.value.v;
  });
  const out = new Map<string, number>();
  const members = op === "union" ? new Set(srcs.flatMap((s) => [...s.keys()])) : new Set([...srcs[0].keys()].filter((m) => srcs.every((s) => s.has(m))));
  for (const m of members) {
    const vals = srcs.map((s, i) => (s.has(m) ? s.get(m)! * weights[i] : null)).filter((x): x is number => x !== null);
    out.set(m, agg === "SUM" ? vals.reduce((x, y) => x + y, 0) : agg === "MIN" ? Math.min(...vals) : Math.max(...vals));
  }
  db.del(dest);
  if (out.size) db.set(dest, { type: "zset", v: out });
  return int(out.size);
}
cmd("ZUNIONSTORE", -4, (db, a) => zstore(db, a, "union"));
cmd("ZINTERSTORE", -4, (db, a) => zstore(db, a, "inter"));

/* ---- hashes ---- */
function hash(db: RedisDatabase, key: string): Map<string, string> | null {
  const v = db.get(key, "hash");
  return v ? (v as { v: Map<string, string> }).v : null;
}
cmd("HSET", -4, (db, a) => {
  if ((a.length - 1) % 2) throw new RedisError("ERR wrong number of arguments for 'hset' command");
  const h = db.getOrCreate(a[0], "hash").v;
  let n = 0;
  for (let i = 1; i < a.length; i += 2) {
    if (!h.has(a[i])) n++;
    h.set(a[i], a[i + 1]);
  }
  return int(n);
});
cmd("HMSET", -4, (db, a) => {
  COMMANDS.HSET.fn(db, a);
  return OK;
});
cmd("HSETNX", 4, (db, a) => {
  const h = db.getOrCreate(a[0], "hash").v;
  if (h.has(a[1])) return int(0);
  h.set(a[1], a[2]);
  return int(1);
});
cmd("HGET", 3, (db, a) => bulk(hash(db, a[0])?.get(a[1]) ?? null));
cmd("HMGET", -3, (db, a) => {
  const h = hash(db, a[0]);
  return arr(a.slice(1).map((f) => bulk(h?.get(f) ?? null)));
});
cmd("HGETALL", 2, (db, a) => bulks([...(hash(db, a[0]) ?? new Map())].flat()));
cmd("HKEYS", 2, (db, a) => bulks([...(hash(db, a[0])?.keys() ?? [])]));
cmd("HVALS", 2, (db, a) => bulks([...(hash(db, a[0])?.values() ?? [])]));
cmd("HLEN", 2, (db, a) => int(hash(db, a[0])?.size ?? 0));
cmd("HEXISTS", 3, (db, a) => int(hash(db, a[0])?.has(a[1]) ? 1 : 0));
cmd("HSTRLEN", 3, (db, a) => int(hash(db, a[0])?.get(a[1])?.length ?? 0));
cmd("HDEL", -3, (db, a) => {
  const h = hash(db, a[0]);
  if (!h) return int(0);
  const n = a.slice(1).filter((f) => h.delete(f)).length;
  db.tidy(a[0]);
  return int(n);
});
cmd("HINCRBY", 4, (db, a) => {
  const h = db.getOrCreate(a[0], "hash").v;
  const cur = h.get(a[1]);
  if (cur !== undefined && !/^-?\d+$/.test(cur)) throw new RedisError("ERR hash value is not an integer");
  const next = Number(cur ?? 0) + parseInt64(a[2]);
  h.set(a[1], String(next));
  return int(next);
});
cmd("HINCRBYFLOAT", 4, (db, a) => {
  const h = db.getOrCreate(a[0], "hash").v;
  const cur = h.get(a[1]);
  const next = (cur === undefined ? 0 : parseFloatArg(cur, "ERR hash value is not a float")) + parseFloatArg(a[2]);
  const s = fmtScore(next);
  h.set(a[1], s);
  return bulk(s);
});
cmd("HRANDFIELD", -2, (db, a) => {
  const keys = [...(hash(db, a[0])?.keys() ?? [])].sort();
  return bulk(keys.length ? keys[Math.floor(db.random() * keys.length)] : null);
});

/* ---- HyperLogLog (exact counts; see README) ---- */
function hll(db: RedisDatabase, key: string, create: boolean): Set<string> | null {
  const e = db.entry(key);
  if (!e) return create ? db.getOrCreate(key, "hll").v : null;
  if (e.value.type !== "hll") throw new RedisError("WRONGTYPE Key is not a valid HyperLogLog string value.");
  return e.value.v;
}
cmd("PFADD", -2, (db, a) => {
  const existed = !!db.entry(a[0]);
  const h = hll(db, a[0], true)!;
  const before = h.size;
  for (const x of a.slice(1)) h.add(x);
  return int(!existed || h.size !== before ? 1 : 0);
});
cmd("PFCOUNT", -2, (db, a) => {
  const u = new Set<string>();
  for (const k of a) for (const x of hll(db, k, false) ?? []) u.add(x);
  return int(u.size);
});
cmd("PFMERGE", -2, (db, a) => {
  const u = new Set<string>(hll(db, a[0], false) ?? []);
  for (const k of a.slice(1)) for (const x of hll(db, k, false) ?? []) u.add(x);
  db.set(a[0], { type: "hll", v: u }, true);
  return OK;
});

/* ---- geo (sorted sets scored by a 52-bit geohash, as in Redis) ---- */
cmd("GEOADD", -5, (db, a) => {
  let i = 1;
  const f = new Set<string>();
  while (["NX", "XX", "CH"].includes(a[i]?.toUpperCase())) f.add(a[i++].toUpperCase());
  const rest = a.slice(i);
  if (!rest.length || rest.length % 3) throw new RedisError(SYNTAX);
  const zaddArgs: string[] = [a[0], ...f];
  for (let k = 0; k < rest.length; k += 3) {
    const lon = parseFloatArg(rest[k]);
    const lat = parseFloatArg(rest[k + 1]);
    if (lon < -180 || lon > 180 || lat < GEO_LAT_MIN || lat > GEO_LAT_MAX)
      throw new RedisError(`ERR invalid longitude,latitude pair ${rest[k]},${rest[k + 1]}`);
    zaddArgs.push(String(geoEncode(lon, lat)), rest[k + 2]);
  }
  return COMMANDS.ZADD.fn(db, zaddArgs);
});
cmd("GEOPOS", -2, (db, a) => {
  const z = zset(db, a[0]);
  return arr(
    a.slice(1).map((m) => {
      const s = z?.get(m);
      if (s === undefined) return arr(null);
      const [lon, lat] = geoDecode(s);
      return bulks([lon.toFixed(17).replace(/0+$/, ""), lat.toFixed(17).replace(/0+$/, "")]);
    }),
  );
});
cmd("GEODIST", -4, (db, a) => {
  const z = zset(db, a[0]);
  const s1 = z?.get(a[1]);
  const s2 = z?.get(a[2]);
  const f = unit(a[3] ?? "m");
  if (s1 === undefined || s2 === undefined) return NIL;
  const [lo1, la1] = geoDecode(s1);
  const [lo2, la2] = geoDecode(s2);
  return bulk(fmtDist(haversine(lo1, la1, lo2, la2) / f));
});
/** GEOSEARCH key FROMMEMBER m | FROMLONLAT lon lat  BYRADIUS r unit | BYBOX w h unit  [ASC|DESC] [COUNT n [ANY]] [WITHCOORD] [WITHDIST] */
cmd("GEOSEARCH", -7, (db, a) => {
  const z = zset(db, a[0]);
  let center: [number, number] | null = null;
  let radius: number | null = null;
  let box: [number, number] | null = null;
  let f = 1;
  let order: "ASC" | "DESC" | null = null;
  let count: number | null = null;
  let withCoord = false;
  let withDist = false;
  for (let i = 1; i < a.length; i++) {
    const o = a[i].toUpperCase();
    if (o === "FROMMEMBER") {
      const s = z?.get(a[++i]);
      if (s === undefined) throw new RedisError("ERR could not decode requested zset member");
      center = geoDecode(s);
    } else if (o === "FROMLONLAT") {
      center = [parseFloatArg(a[++i]), parseFloatArg(a[++i])];
    } else if (o === "BYRADIUS") {
      radius = parseFloatArg(a[++i]);
      f = unit(a[++i] ?? "");
    } else if (o === "BYBOX") {
      box = [parseFloatArg(a[++i]), parseFloatArg(a[++i])];
      f = unit(a[++i] ?? "");
    } else if (o === "ASC" || o === "DESC") order = o;
    else if (o === "COUNT") {
      count = parseInt64(a[++i]);
      if (a[i + 1]?.toUpperCase() === "ANY") i++;
    } else if (o === "WITHCOORD") withCoord = true;
    else if (o === "WITHDIST") withDist = true;
    else if (o === "WITHHASH") continue;
    else throw new RedisError(SYNTAX);
  }
  if (!center) throw new RedisError("ERR exactly one of FROMMEMBER or FROMLONLAT can be specified for geosearch");
  if ((radius === null) === (box === null)) throw new RedisError("ERR exactly one of BYRADIUS and BYBOX can be specified for geosearch");
  if (count !== null && !order) order = "ASC";
  const [clon, clat] = center;
  let hits: { m: string; d: number; lon: number; lat: number }[] = [];
  for (const [m, s] of z ?? []) {
    const [lon, lat] = geoDecode(s);
    const d = haversine(clon, clat, lon, lat);
    let inside: boolean;
    if (radius !== null) inside = d <= radius * f;
    else {
      const dx = haversine(clon, lat, lon, lat);
      const dy = haversine(clon, clat, clon, lat);
      inside = dx <= (box![0] * f) / 2 && dy <= (box![1] * f) / 2;
    }
    if (inside) hits.push({ m, d, lon, lat });
  }
  if (order) hits.sort((x, y) => (order === "ASC" ? x.d - y.d : y.d - x.d));
  if (count !== null) hits = hits.slice(0, count);
  if (!withCoord && !withDist) return bulks(hits.map((h) => h.m));
  return arr(
    hits.map((h) => {
      const parts: Reply[] = [bulk(h.m)];
      if (withDist) parts.push(bulk(fmtDist(h.d / f)));
      if (withCoord) parts.push(bulks([String(h.lon), String(h.lat)]));
      return arr(parts);
    }),
  );
});

export const SUPPORTED_COMMANDS = Object.keys(COMMANDS).sort();

/* ------------------------------ display ------------------------------ */

/** A reply as plain JSON for grading: strings, numbers, null, arrays; errors as { error }. */
export function replyToJson(r: Reply): unknown {
  switch (r.t) {
    case "status":
      return r.v;
    case "error":
      return { error: r.v };
    case "int":
      return r.v;
    case "bulk":
      return r.v === null ? null : fromBytes(r.v);
    case "arr":
      return r.v === null ? null : r.v.map(replyToJson);
  }
}

/** redis-cli formatting. */
export function formatReply(r: Reply, indent = ""): string {
  switch (r.t) {
    case "status":
      return r.v;
    case "error":
      return `(error) ${r.v}`;
    case "int":
      return `(integer) ${r.v}`;
    case "bulk":
      return r.v === null ? "(nil)" : `"${fromBytes(r.v).replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
    case "arr": {
      if (r.v === null) return "(nil)";
      if (!r.v.length) return "(empty array)";
      const w = String(r.v.length).length;
      return r.v
        .map((x, i) => {
          const label = `${String(i + 1).padStart(w)}) `;
          const body = formatReply(x, indent + " ".repeat(label.length));
          return (i === 0 ? "" : indent) + label + body;
        })
        .join("\n");
    }
  }
}
