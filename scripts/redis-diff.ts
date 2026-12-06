/**
 * Differential test of the Redis emulator against a real Redis server (dev tool, not part of CI).
 *   docker run -d --rm --name dojo-redis-diff -p 127.0.0.1:6391:6379 redis:7.4-alpine
 *   npx tsx scripts/redis-diff.ts tests/fixtures/redis-diff.txt
 * Expected differences: PTTL (real time passes), KEYS and SCAN order (unspecified in Redis, sorted here),
 * CLUSTER KEYSLOT (needs --cluster-enabled yes on the server).
 */
import net from "node:net";
import { RedisDatabase, replyToJson, tokenize, fromBytes } from "../src/sandboxes/redis/emulator";

function encode(args: string[]) {
  let s = `*${args.length}\r\n`;
  for (const a of args) s += `$${a.length}\r\n${a}\r\n`;
  return Buffer.from(s, "latin1");
}
class Client {
  buf = Buffer.alloc(0); waiters: ((v: unknown) => void)[] = []; sock: net.Socket;
  constructor() { this.sock = net.connect(6391, "127.0.0.1"); this.sock.on("data", (d) => { this.buf = Buffer.concat([this.buf, d as Buffer]); this.pump(); }); }
  pump() { for (;;) { const r = this.parse(0); if (!r) return; this.buf = this.buf.subarray(r[1]); this.waiters.shift()!(r[0]); } }
  parse(i: number): [unknown, number] | null {
    const nl = this.buf.indexOf("\r\n", i); if (nl < 0) return null;
    const t = String.fromCharCode(this.buf[i]); const line = this.buf.subarray(i + 1, nl).toString("latin1");
    if (t === "+") return [line, nl + 2];
    if (t === "-") return [{ error: line }, nl + 2];
    if (t === ":") return [Number(line), nl + 2];
    if (t === "$") { const n = Number(line); if (n < 0) return [null, nl + 2]; if (this.buf.length < nl + 2 + n + 2) return null; return [fromBytes(this.buf.subarray(nl + 2, nl + 2 + n).toString("latin1")), nl + 4 + n]; }
    if (t === "*") { const n = Number(line); if (n < 0) return [null, nl + 2]; const out: unknown[] = []; let p = nl + 2; for (let k = 0; k < n; k++) { const r = this.parse(p); if (!r) return null; out.push(r[0]); p = r[1]; } return [out, p]; }
    throw new Error("bad " + t);
  }
  send(args: string[]) { return new Promise((res) => { this.waiters.push(res); this.sock.write(encode(args)); }); }
}
const script = (await import("node:fs")).readFileSync(process.argv[2], "utf8");
const c = new Client();
await c.send(["FLUSHALL"]);
const db = new RedisDatabase();
let bad = 0, n = 0;
for (const raw of script.split("\n")) {
  const line = raw.trim(); if (!line || line.startsWith("#")) continue;
  const args = tokenize(line);
  const real = await c.send(args);
  const mine = replyToJson(db.exec(args));
  n++;
  const norm = (v: unknown) => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && "error" in x ? { error: String(x.error).split(" ")[0] + " " + String(x.error).split(" ").slice(1).join(" ").slice(0, 40) } : x));
  if (norm(real) !== norm(mine)) { bad++; console.log(`DIFF ${line}\n  real: ${JSON.stringify(real)}\n  mine: ${JSON.stringify(mine)}`); }
}
console.log(`${n} commands, ${bad} differences`);
c.sock.end();
