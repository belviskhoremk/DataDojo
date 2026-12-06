import { describe, expect, it } from "vitest";
import { compareValues } from "../../../src/sandboxes/compare-docs";
import { DistributedSandbox, distSelfCheck, DIST_PRESETS, checkAnswer } from "../../../src/sandboxes/distributed";
import { MongoSandbox } from "../../../src/sandboxes/mongo";
import { parseLiteral } from "../../../src/sandboxes/mongo/literal";
import { MongoDatabase } from "../../../src/sandboxes/mongo/shell";
import { crc16, formatReply, geoEncode, keySlot, RedisDatabase, replyToJson, tokenize } from "../../../src/sandboxes/redis/emulator";
import { RedisSandbox } from "../../../src/sandboxes/redis";
import { RowkeySandbox, type RowkeyFixture } from "../../../src/sandboxes/rowkey";
import type { DbItem } from "../../../src/sandboxes/types";

const item = (o: Partial<DbItem>): DbItem => ({ id: "t", checks: [], ...o }) as DbItem;

describe("mongo literal parser", () => {
  it("reads relaxed JS literals", () => {
    expect(parseLiteral(`{ a: 1, 'b c': "x", $gt: -2.5e1, arr: [1, 'two',], n: null, t: true, }`)).toEqual({ a: 1, "b c": "x", $gt: -25, arr: [1, "two"], n: null, t: true });
    expect(parseLiteral(`ISODate("2025-01-02T00:00:00Z")`)).toEqual(new Date("2025-01-02T00:00:00Z"));
    const re = parseLiteral("/^Lo[a-z/]+/i") as RegExp;
    expect(re.source).toBe("^Lo[a-z/]+");
    expect(re.flags).toBe("i");
    expect(() => parseLiteral("{ a: foo }")).toThrow(/Unknown name "foo"/);
  });
});

const fx = {
  collections: {
    trips: [
      { _id: 1, rider: "r1", city: "Lomé", fare: 12, tags: ["night"] },
      { _id: 2, rider: "r2", city: "Lomé", fare: 8, tags: [] },
      { _id: 3, rider: "r1", city: "Kara", fare: 20, tags: ["airport", "night"] },
    ],
    riders: [{ _id: "r1", name: "Ama" }, { _id: "r2", name: "Kofi" }],
  },
};

describe("mongo shell", () => {
  it("finds, projects, sorts, aggregates and updates", () => {
    const db = new MongoDatabase(fx);
    const r = db.run(`db.trips.find({ fare: { $gt: 10 } }, { _id: 0, fare: 1 }).sort({ fare: -1 })
db.trips.aggregate([{ $group: { _id: "$rider", total: { $sum: "$fare" } } }, { $sort: { total: -1 } }])
db.trips.updateMany({ city: "Lomé" }, { $inc: { fare: 1 } })
db.trips.find({ city: "Lomé" }).count()`);
    expect(r.error).toBeNull();
    expect(r.results[0].docs).toEqual([{ fare: 20 }, { fare: 12 }]);
    expect(r.results[0].sorted).toBe(true);
    expect(r.results[1].docs).toEqual([{ _id: "r1", total: 32 }, { _id: "r2", total: 8 }]);
    expect(r.results[2].value).toMatchObject({ matchedCount: 2, modifiedCount: 2 });
    expect(r.results[3].value).toBe(2);
  });
  it("enforces unique indexes, supports upserts and $lookup by name", () => {
    const db = new MongoDatabase(fx);
    const r = db.run(`db.riders.createIndex({ name: 1 }, { unique: true })
db.riders.updateOne({ _id: "r3" }, { $set: { name: "Esi" } }, { upsert: true })
db.trips.aggregate([{ $lookup: { from: "riders", localField: "rider", foreignField: "_id", as: "r" } }, { $limit: 1 }, { $project: { "r.name": 1 } }])
db.riders.insertOne({ name: "Ama" })`);
    expect(r.results[1].value).toMatchObject({ upsertedCount: 1, upsertedId: "r3" });
    expect(r.results[2].docs).toEqual([{ _id: 1, r: [{ name: "Ama" }] }]);
    expect(r.error?.message).toMatch(/E11000 duplicate key/);
  });
  it("explains common mistakes", () => {
    const db = new MongoDatabase(fx);
    expect(db.run(`db.trips.updateOne({ _id: 1 }, { fare: 3 })`).error?.message).toMatch(/atomic operators/);
    expect(db.run(`trips.find()`).error?.message).toMatch(/start with db\./);
    expect(db.run(`db.trips.find({ fare: { $gt: 1 })`).error?.message).toMatch(/Expected "}"/);
  });
});

describe("mongo sandbox grading", () => {
  const sb = new MongoSandbox();
  sb.load(fx);
  const it1 = item({ id: "m1", solution: `db.trips.find({ city: "Lomé" }, { _id: 0, fare: 1 })` });
  it("accepts an equivalent query and ignores order when the solution does not sort", () => {
    const checks = sb.grade(it1, `db.trips.find({ city: { $eq: "Lomé" } }, { fare: 1, _id: 0 }).sort({ fare: 1 })`);
    expect(checks.every((c) => c.passed)).toBe(true);
  });
  it("says why a result differs", () => {
    const [c] = sb.grade(it1, `db.trips.find({ city: "Lomé" }, { fare: 1 })`);
    expect(c.passed).toBe(false);
    expect(c.message).toMatch(/_id is included unless you exclude it/);
  });
  it("checks final collection state and indexes", () => {
    const it2 = item({
      id: "m2",
      solution: `db.trips.updateMany({ tags: "night" }, { $set: { surcharge: true } })\ndb.trips.createIndex({ rider: 1, fare: -1 })`,
      checks: [
        { kind: "mongo_state", collection: "trips" },
        { kind: "mongo_index", collection: "trips", key: { rider: 1, fare: -1 } },
      ],
    });
    expect(sb.grade(it2, `db.trips.updateMany({ tags: { $in: ["night"] } }, { $set: { surcharge: true } })\ndb.trips.createIndex({ rider: 1, fare: -1 })`).every((c) => c.passed)).toBe(true);
    const bad = sb.grade(it2, `db.trips.updateOne({ tags: "night" }, { $set: { surcharge: true } })\ndb.trips.createIndex({ fare: -1, rider: 1 })`);
    expect(bad.map((c) => c.passed)).toEqual([false, false]);
  });
});

describe("redis emulator", () => {
  it("matches documented Redis results", () => {
    expect(crc16("123456789")).toBe(0x31c3);
    expect(keySlot("foo")).toBe(12182);
    expect(keySlot("{user1000}.following")).toBe(keySlot("{user1000}.followers"));
    expect(geoEncode(13.361389, 38.115556)).toBe(3479099956230698);
    const db = new RedisDatabase();
    const r = db.run(`GEOADD Sicily 13.361389 38.115556 "Palermo" 15.087269 37.502669 "Catania"\nGEODIST Sicily Palermo Catania`);
    expect(replyToJson(r[1].reply)).toBe("166274.1516");
  });
  it("simulates time, transactions and type errors", () => {
    const db = new RedisDatabase();
    const r = db.run(`SET s 1 EX 10\nCLOCK.ADVANCE 9\nTTL s\nCLOCK.ADVANCE 1\nGET s\nMULTI\nINCR n\nLPUSH n x\nEXEC\nZADD b 3 x 1 y\nZRANGE b 0 -1 WITHSCORES`);
    const j = r.map((x) => replyToJson(x.reply));
    expect(j[2]).toBe(1);
    expect(j[4]).toBeNull();
    expect(j[8]).toEqual([1, { error: "WRONGTYPE Operation against a key holding the wrong kind of value" }]);
    expect(j[10]).toEqual(["y", "1", "x", "3"]);
    expect(formatReply(r[10].reply)).toBe('1) "y"\n2) "1"\n3) "x"\n4) "3"');
  });
  it("tokenizes like redis-cli", () => {
    // Arguments are byte strings: "café" typed as text and "caf\xc3\xa9" written as escapes are the same bytes.
    const bytes = "cafÃ©";
    expect(tokenize(`SET "a key" 'it\\'s' "caf\\xc3\\xa9" café`)).toEqual(["SET", "a key", "it's", bytes, bytes]);
    expect(() => tokenize(`SET "open`)).toThrow(/unbalanced/);
  });
});

describe("redis sandbox grading", () => {
  const sb = new RedisSandbox();
  sb.load("ZADD scores 10 ana 30 ben 20 cleo");
  it("compares the last reply and verification commands", () => {
    const it1 = item({ id: "r1", solution: "ZREVRANGE scores 0 1", checks: [{ kind: "redis_last" }] });
    expect(sb.grade(it1, "ZRANGE scores 0 1 REV")[0].passed).toBe(true);
    expect(sb.grade(it1, "ZRANGE scores 1 2")[0].message).toMatch(/wrong order/);
    const it2 = item({ id: "r2", solution: "ZINCRBY scores 5 ana", checks: [{ kind: "redis_query", command: "ZSCORE scores ana" }] });
    expect(sb.grade(it2, "ZADD scores INCR 5 ana")[0].passed).toBe(true);
    expect(sb.grade(it2, "ZADD scores 5 ana")[0].passed).toBe(false);
  });
});

describe("row-key designer", () => {
  const rows = [];
  for (const sensor of ["S1", "S2", "S10"]) for (let h = 0; h < 6; h++) rows.push({ sensor, ts: 1_700_000_000 + h * 3600 });
  const rfx: RowkeyFixture = {
    table: "readings",
    fields: [
      { name: "sensor", type: "string" },
      { name: "ts", type: "int" },
    ],
    rows,
    queries: [
      { id: "q1", description: "all of S1", where: { sensor: "S1" } },
      { id: "q2", description: "latest 2 of S2", where: { sensor: "S2" }, order: { field: "ts", dir: "desc" }, limit: 2 },
    ],
    regions: 3,
    writes: { field: "ts", share: 0.2 },
  };
  const sb = new RowkeySandbox();
  sb.load(rfx);
  const it1 = item({ id: "k", checks: [{ kind: "rowkey_scans" }, { kind: "rowkey_spread", min_regions: 2 }] });
  it("accepts a sensor-first key with a reverse timestamp", () => {
    expect(sb.grade(it1, "{sensor}#{rev(ts, 10)}").every((c) => c.passed)).toBe(true);
  });
  it("flags prefix collisions, unordered limits, hotspots and lost rows", () => {
    const noSep = sb.grade(it1, "{sensor}{rev(ts, 10)}");
    expect(noSep.find((c) => c.name.startsWith("q1"))!.passed).toBe(false);
    const asc = sb.grade(it1, "{sensor}#{ts}");
    expect(asc.find((c) => c.name.startsWith("q2"))!.message).toMatch(/not come back ordered/);
    const tsFirst = sb.grade(it1, "{ts}#{sensor}");
    expect(tsFirst.find((c) => c.name.startsWith("Recent"))!.passed).toBe(false);
    expect(sb.grade(it1, "{sensor}")[0].message).toMatch(/overwrites/);
    expect(sb.grade(it1, "{nope}")[0].message).toMatch(/Unknown field/);
  });
});

describe("distributed generators", () => {
  it.each(DIST_PRESETS.map((p) => p.id))("%s agrees with brute force on 1,000 seeds", (id) => {
    expect(distSelfCheck(id, 1000)).toEqual([]);
  });
  it("grades typed answers leniently", () => {
    expect(checkAnswer({ id: "a", label: "", kind: "number", answer: 384, explain: "" }, "384 MB")).toBeNull();
    expect(checkAnswer({ id: "a", label: "", kind: "bool", answer: true, explain: "" }, "Yes")).toBeNull();
    expect(checkAnswer({ id: "a", label: "", kind: "list", answer: ["k2", "k5"], explain: "" }, "k5, k2")).toBeNull();
    expect(checkAnswer({ id: "a", label: "", kind: "list", ordered: true, answer: ["N1", "N2"], explain: "" }, "N2, N1")).toMatch(/order matters/);
  });
  it("loads a problem and grades the model answers as correct", () => {
    const sb = new DistributedSandbox();
    sb.load({ preset: "hdfs", seed: 7 });
    const p = sb.state();
    const answers = Object.fromEntries(p.questions.map((q) => [q.id, Array.isArray(q.answer) ? q.answer.join(", ") : typeof q.answer === "boolean" ? (q.answer ? "yes" : "no") : String(q.answer)]));
    expect(sb.run(answers).every((c) => c.passed)).toBe(true);
    expect(sb.run({}).some((c) => c.passed)).toBe(false);
  });
});

describe("document comparison", () => {
  it("reports counts, fields, order and tolerance", () => {
    expect(compareValues([{ a: 1 }], [{ a: 1 }, { a: 2 }])).toMatch(/Got 1 documents, expected 2/);
    expect(compareValues([{ a: 2 }, { a: 1 }], [{ a: 1 }, { a: 2 }])).toMatch(/wrong order/);
    expect(compareValues([{ a: 2 }, { a: 1 }], [{ a: 1 }, { a: 2 }], { ignore_order: true })).toBeNull();
    expect(compareValues({ avg: 0.3333 }, { avg: 1 / 3 }, { tolerance: 1e-3 })).toBeNull();
  });
});
