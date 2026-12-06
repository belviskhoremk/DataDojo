/**
 * A mongosh-like shell over in-memory collections. Query, update and aggregation semantics come from mingo
 * (MIT); this file parses statements such as `db.trips.find({fare: {$gt: 10}}, {_id: 0}).sort({fare: -1})`,
 * keeps collections and indexes, and implements what mingo leaves to a database: inserts with generated _id,
 * unique indexes, upserts, deletes, replaceOne, $out, distinct and counts.
 */
import { aggregate, find, updateMany as mingoUpdateMany, updateOne as mingoUpdateOne } from "mingo";
import { fromExtendedJson, LiteralError, Reader } from "./literal";

export type Doc = Record<string, unknown>;

export interface MongoFixture {
  collections: Record<string, Doc[]>;
  indexes?: Record<string, { key: Record<string, number>; unique?: boolean; name?: string }[]>;
}

export interface Index {
  name: string;
  key: Record<string, number | string>;
  unique: boolean;
}

export interface StatementResult {
  /** The statement's source text. */
  statement: string;
  /** Documents for find and aggregate, otherwise a value (count, write result, list...). */
  docs?: Doc[];
  value?: unknown;
  /** The statement sorted its output, so order matters when comparing. */
  sorted: boolean;
}

export interface ShellError {
  message: string;
  statement?: string;
  line?: number;
}

export interface ShellRun {
  results: StatementResult[];
  error: ShellError | null;
}

export class MongoError extends Error {}

const clone = <T>(v: T): T => structuredClone(v);

/** Collections, indexes and the shell interpreter. Each instance is one isolated database. */
export class MongoDatabase {
  collections = new Map<string, Doc[]>();
  indexes = new Map<string, Index[]>();
  private nextId = 1;

  constructor(fixture?: MongoFixture) {
    if (!fixture) return;
    for (const [name, docs] of Object.entries(fixture.collections)) {
      this.collections.set(name, (fromExtendedJson(docs) as Doc[]).map((d) => d));
      this.indexes.set(name, [{ name: "_id_", key: { _id: 1 }, unique: true }]);
    }
    for (const [name, list] of Object.entries(fixture.indexes ?? {})) {
      for (const ix of list) this.createIndex(name, ix.key, { unique: ix.unique, name: ix.name });
    }
  }

  clone(): MongoDatabase {
    const db = new MongoDatabase();
    db.collections = new Map([...this.collections].map(([k, v]) => [k, structuredClone(v)]));
    db.indexes = new Map([...this.indexes].map(([k, v]) => [k, structuredClone(v)]));
    db.nextId = this.nextId;
    return db;
  }

  coll(name: string, create = false): Doc[] {
    let c = this.collections.get(name);
    if (!c) {
      c = [];
      if (create) {
        this.collections.set(name, c);
        this.indexes.set(name, [{ name: "_id_", key: { _id: 1 }, unique: true }]);
      }
    }
    return c;
  }

  private newId(): string {
    return (this.nextId++).toString(16).padStart(24, "0");
  }

  /* --------------------------- indexes ---------------------------- */

  private indexKey(doc: Doc, key: Record<string, unknown>): string {
    return JSON.stringify(Object.keys(key).map((f) => getPath(doc, f) ?? null));
  }

  private checkUnique(name: string, docs: Doc[]) {
    for (const ix of this.indexes.get(name) ?? []) {
      if (!ix.unique) continue;
      const seen = new Map<string, Doc>();
      for (const d of docs) {
        const k = this.indexKey(d, ix.key);
        if (seen.has(k)) {
          const dup = Object.keys(ix.key).map((f) => `${f}: ${show(getPath(d, f) ?? null)}`).join(", ");
          throw new MongoError(`E11000 duplicate key error collection: ${name} index: ${ix.name} dup key: { ${dup} }`);
        }
        seen.set(k, d);
      }
    }
  }

  createIndex(name: string, key: Record<string, number | string>, opts: { unique?: boolean; name?: string } = {}): string {
    const docs = this.coll(name, true);
    const ixName = opts.name ?? Object.entries(key).map(([f, d]) => `${f}_${d}`).join("_");
    const list = this.indexes.get(name)!;
    const existing = list.find((i) => i.name === ixName);
    if (existing) return ixName;
    const ix: Index = { name: ixName, key, unique: !!opts.unique };
    list.push(ix);
    try {
      this.checkUnique(name, docs);
    } catch (e) {
      list.pop();
      throw e;
    }
    return ixName;
  }

  /* --------------------------- writes ----------------------------- */

  insert(name: string, docs: Doc[]): string[] {
    const coll = this.coll(name, true);
    const ids: string[] = [];
    for (const raw of docs) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new MongoError("Documents to insert must be objects.");
      const d = clone(raw);
      if (d._id === undefined) d._id = this.newId();
      this.checkUnique(name, [...coll, d]);
      coll.push(d);
      ids.push(d._id as string);
    }
    return ids;
  }

  update(name: string, query: Doc, update: Doc | Doc[], many: boolean, opts: Doc = {}) {
    const coll = this.coll(name, true);
    const before = clone(coll);
    const isPipeline = Array.isArray(update);
    const mod = isPipeline ? update : stripSetOnInsert(update);
    if (!isPipeline) {
      const keys = Object.keys(update);
      if (!keys.length || keys.some((k) => !k.startsWith("$")))
        throw new MongoError("Update document requires atomic operators such as $set or $inc. To replace a whole document, use replaceOne.");
    }
    const matched = find(coll, query).all().length;
    let res: { matchedCount: number; modifiedCount: number; upsertedId?: unknown };
    if (matched === 0 && opts.upsert) {
      const doc = seedFromQuery(query);
      const ops = isPipeline ? update : { ...(update as Doc) };
      if (!isPipeline && (ops as Doc).$setOnInsert) {
        Object.assign(doc, (ops as Doc).$setOnInsert as Doc);
        delete (ops as Doc).$setOnInsert;
      }
      const tmp = [doc];
      if (Object.keys(ops).length) mingoUpdateOne(tmp, {}, ops as never);
      if (tmp[0]._id === undefined) tmp[0]._id = this.newId();
      this.checkUnique(name, [...coll, tmp[0]]);
      coll.push(tmp[0]);
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: tmp[0]._id };
    }
    if (isPipeline || Object.keys(mod).length) {
      res = many ? mingoUpdateMany(coll, query, mod as never) : mingoUpdateOne(coll, query, mod as never);
    } else res = { matchedCount: Math.min(matched, many ? matched : 1), modifiedCount: 0 };
    try {
      this.checkUnique(name, coll);
    } catch (e) {
      coll.splice(0, coll.length, ...before);
      throw e;
    }
    return { acknowledged: true, matchedCount: res.matchedCount, modifiedCount: res.modifiedCount, upsertedCount: 0 };
  }

  replace(name: string, query: Doc, doc: Doc, opts: Doc = {}) {
    if (Object.keys(doc).some((k) => k.startsWith("$"))) throw new MongoError("Replacement document must not contain update operators; use updateOne.");
    const coll = this.coll(name, true);
    const hit = find(coll, query).all()[0] as Doc | undefined;
    if (!hit) {
      if (!opts.upsert) return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };
      const ids = this.insert(name, [{ ...seedFromQuery(query), ...doc }]);
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: ids[0] };
    }
    const i = coll.indexOf(hit);
    const next = { _id: hit._id, ...clone(doc) };
    const before = coll[i];
    coll[i] = next;
    try {
      this.checkUnique(name, coll);
    } catch (e) {
      coll[i] = before;
      throw e;
    }
    return { acknowledged: true, matchedCount: 1, modifiedCount: JSON.stringify(before) === JSON.stringify(next) ? 0 : 1, upsertedCount: 0 };
  }

  remove(name: string, query: Doc, many: boolean) {
    const coll = this.coll(name);
    const hits = new Set(find(coll, query).all() as Doc[]);
    let n = 0;
    for (let i = 0; i < coll.length; i++) {
      if (hits.has(coll[i]) && (many || n === 0)) {
        coll.splice(i--, 1);
        n++;
      }
    }
    return { acknowledged: true, deletedCount: n };
  }

  /* --------------------------- reads ------------------------------ */

  aggregate(name: string, pipeline: Doc[]): Doc[] {
    if (!Array.isArray(pipeline)) throw new MongoError("aggregate() expects an array of stages: aggregate([ {...}, {...} ]).");
    let out: string | null = null;
    const last = pipeline[pipeline.length - 1];
    if (last && typeof last.$out === "string") {
      out = last.$out;
      pipeline = pipeline.slice(0, -1);
    }
    for (const st of pipeline) {
      const keys = Object.keys(st ?? {});
      if (keys.length !== 1 || !keys[0].startsWith("$")) throw new MongoError(`Each stage must be an object with one $-operator, found ${show(st)}.`);
    }
    const docs = aggregate(clone(this.coll(name)), pipeline, {
      collectionResolver: (n: string) => clone(this.coll(n)),
    } as never) as Doc[];
    if (out) {
      this.collections.set(out, clone(docs));
      if (!this.indexes.has(out)) this.indexes.set(out, [{ name: "_id_", key: { _id: 1 }, unique: true }]);
      return [];
    }
    return docs;
  }

  /* --------------------------- shell ------------------------------ */

  /** Runs a script of shell statements. Stops at the first error, like mongosh running a file. */
  run(src: string): ShellRun {
    const r = new Reader(src);
    const results: StatementResult[] = [];
    for (;;) {
      while (r.eat(";"));
      if (!r.peek()) break;
      const start = r.pos;
      try {
        const res = this.statement(r);
        res.statement = src.slice(start, r.pos).trim();
        results.push(res);
      } catch (e) {
        const statement = src.slice(start, Math.max(r.pos, start + 1)).trim().split("\n")[0];
        const line = src.slice(0, start).split("\n").length;
        const msg = e instanceof LiteralError || e instanceof MongoError ? e.message : `${(e as Error).message}`;
        return { results, error: { message: msg, statement, line } };
      }
    }
    return { results, error: null };
  }

  private statement(r: Reader): StatementResult {
    const head = r.ident();
    if (head === "show") {
      const what = r.ident();
      if (what === "collections" || what === "tables") return { statement: "", value: [...this.collections.keys()].sort(), sorted: true };
      r.error(`"show ${what ?? ""}" is not supported here; use "show collections"`);
    }
    if (head === "use") {
      r.ident();
      return { statement: "", value: "This sandbox has one database; use is ignored.", sorted: false };
    }
    if (head !== "db") r.error(`Statements start with db. (for example db.trips.find()), found "${head ?? r.peek()}"`);
    r.expect(".");
    let name = r.ident();
    if (name === "getCollection") {
      r.expect("(");
      name = String(r.value());
      r.expect(")");
    } else if (name === "getCollectionNames") {
      r.expect("(");
      r.expect(")");
      return { statement: "", value: [...this.collections.keys()].sort(), sorted: true };
    }
    if (!name) r.error("Expected a collection name after db.");
    const calls: { method: string; args: unknown[] }[] = [];
    while (r.eat(".")) {
      const method = r.ident();
      if (!method) r.error("Expected a method name");
      r.expect("(");
      const args: unknown[] = [];
      while (!r.eat(")")) {
        args.push(r.value());
        if (!r.eat(",")) {
          r.expect(")");
          break;
        }
      }
      calls.push({ method, args });
    }
    if (!calls.length) r.error(`db.${name} needs a method, for example db.${name}.find()`);
    return this.call(name, calls, r);
  }

  private call(name: string, calls: { method: string; args: unknown[] }[], r: Reader): StatementResult {
    const [first, ...rest] = calls;
    const a = first.args as Doc[];
    const obj = (v: unknown, what: string): Doc => {
      if (v === undefined) return {};
      if (!v || typeof v !== "object" || Array.isArray(v)) throw new MongoError(`${what} must be a document {...}, found ${show(v)}.`);
      return v as Doc;
    };
    const known = (): never => r.error(`Unsupported method ${first.method}(). Supported: find, findOne, countDocuments, estimatedDocumentCount, distinct, aggregate, insertOne, insertMany, updateOne, updateMany, replaceOne, deleteOne, deleteMany, createIndex, getIndexes, dropIndex, drop`);
    const value = (v: unknown, sorted = false): StatementResult => {
      for (const c of rest) if (!["pretty", "toArray"].includes(c.method)) r.error(`.${c.method}() cannot follow ${first.method}()`);
      return { statement: "", value: v, sorted };
    };
    switch (first.method) {
      case "find":
      case "findOne": {
        const cursor = find(clone(this.coll(name)), obj(a[0], "The filter"), a[1] === undefined ? undefined : (obj(a[1], "The projection") as never));
        let sorted = false;
        let count = false;
        for (const c of rest) {
          const arg = c.args[0];
          if (c.method === "sort") {
            cursor.sort(obj(arg, "sort()") as never);
            sorted = true;
          } else if (c.method === "limit") cursor.limit(Number(arg));
          else if (c.method === "skip") cursor.skip(Number(arg));
          else if (c.method === "count" || c.method === "itcount") count = true;
          else if (c.method === "pretty" || c.method === "toArray") continue;
          else r.error(`.${c.method}() is not supported on a cursor; use sort, skip, limit, count`);
        }
        const docs = cursor.all() as Doc[];
        if (count) return { statement: "", value: docs.length, sorted: false };
        if (first.method === "findOne") return { statement: "", value: docs[0] ?? null, sorted };
        return { statement: "", docs, sorted };
      }
      case "countDocuments":
        return value(find(this.coll(name), obj(a[0], "The filter")).all().length);
      case "estimatedDocumentCount":
        return value(this.coll(name).length);
      case "distinct": {
        if (typeof a[0] !== "string") throw new MongoError("distinct() takes a field name: distinct('city').");
        const seen = new Map<string, unknown>();
        for (const d of find(this.coll(name), obj(a[1], "The filter")).all() as Doc[]) {
          const v = getPath(d, a[0] as unknown as string);
          for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined) seen.set(canonicalKey(x), x);
        }
        return value([...seen.values()]);
      }
      case "aggregate": {
        const pipeline = a[0] as unknown as Doc[];
        const docs = this.aggregate(name, pipeline);
        for (const c of rest) if (!["pretty", "toArray"].includes(c.method)) r.error(`.${c.method}() cannot follow aggregate(); add a stage instead`);
        const sorted = Array.isArray(pipeline) && pipeline.some((s) => s && ("$sort" in s || "$sortByCount" in s));
        return { statement: "", docs, sorted };
      }
      case "insertOne": {
        const ids = this.insert(name, [obj(a[0], "The document")]);
        return value({ acknowledged: true, insertedId: ids[0] });
      }
      case "insertMany": {
        if (!Array.isArray(a[0])) throw new MongoError("insertMany() expects an array of documents.");
        const ids = this.insert(name, a[0] as unknown as Doc[]);
        return value({ acknowledged: true, insertedIds: ids });
      }
      case "updateOne":
      case "updateMany":
        return value(this.update(name, obj(a[0], "The filter"), a[1] as Doc, first.method === "updateMany", obj(a[2], "The options")));
      case "replaceOne":
        return value(this.replace(name, obj(a[0], "The filter"), obj(a[1], "The replacement"), obj(a[2], "The options")));
      case "deleteOne":
      case "deleteMany":
        return value(this.remove(name, obj(a[0], "The filter"), first.method === "deleteMany"));
      case "createIndex": {
        const o = obj(a[1], "The options");
        return value(this.createIndex(name, obj(a[0], "The index key") as Record<string, number>, { unique: !!o.unique, name: o.name as string | undefined }));
      }
      case "getIndexes":
        return value((this.indexes.get(name) ?? []).map((i) => ({ v: 2, key: i.key, name: i.name, ...(i.unique && i.name !== "_id_" ? { unique: true } : {}) })));
      case "dropIndex": {
        const list = this.indexes.get(name) ?? [];
        const i = list.findIndex((x) => x.name === (a[0] as unknown) || JSON.stringify(x.key) === JSON.stringify(a[0]));
        if (i <= 0) throw new MongoError(`index not found with name [${show(a[0])}]`);
        list.splice(i, 1);
        return value({ ok: 1 });
      }
      case "drop":
        this.collections.delete(name);
        this.indexes.delete(name);
        return value(true);
      default:
        return known();
    }
  }
}

function stripSetOnInsert(u: Doc): Doc {
  const { $setOnInsert: _ignored, ...rest } = u;
  return rest;
}

/** The document an upsert starts from: the equality conditions of the filter. */
function seedFromQuery(q: Doc): Doc {
  const doc: Doc = {};
  for (const [k, v] of Object.entries(q)) {
    if (k.startsWith("$")) continue;
    if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof RegExp)) {
      const ops = Object.keys(v);
      if (ops.length === 1 && ops[0] === "$eq") setPath(doc, k, (v as Doc).$eq);
      else if (!ops.some((o) => o.startsWith("$"))) setPath(doc, k, v);
    } else if (!(v instanceof RegExp)) setPath(doc, k, v);
  }
  return doc;
}

export function getPath(doc: unknown, path: string): unknown {
  let cur: unknown = doc;
  for (const part of path.split(".")) {
    if (Array.isArray(cur) && !/^\d+$/.test(part)) {
      const vals = cur.map((x) => getPath(x, part)).filter((x) => x !== undefined);
      cur = vals.flat();
      continue;
    }
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Doc)[part];
  }
  return cur;
}

function setPath(doc: Doc, path: string, v: unknown) {
  const parts = path.split(".");
  let cur = doc;
  for (const p of parts.slice(0, -1)) cur = (cur[p] ??= {}) as Doc;
  cur[parts[parts.length - 1]] = v;
}

/** A stable key for a value: object keys sorted, dates as ISO strings, numbers rounded. */
export function canonicalKey(v: unknown): string {
  return JSON.stringify(canonical(v));
}

export function canonical(v: unknown): unknown {
  if (v instanceof Date) return { $date: v.toISOString() };
  if (v instanceof RegExp) return { $regex: v.source, $options: v.flags };
  if (Array.isArray(v)) return v.map(canonical);
  if (typeof v === "number") return Number.isInteger(v) ? v : Number(v.toPrecision(12));
  if (v && typeof v === "object") {
    const o = v as Doc;
    return Object.fromEntries(
      Object.keys(o)
        .filter((k) => o[k] !== undefined)
        .sort()
        .map((k) => [k, canonical(o[k])]),
    );
  }
  return v;
}

/** mongosh-style rendering: bare keys, single quotes, ISODate(...). */
export function show(v: unknown, indent = 0): string {
  const pad = (n: number) => "  ".repeat(n);
  if (v === null) return "null";
  if (v === undefined) return "undefined";
  if (v instanceof Date) return `ISODate('${v.toISOString()}')`;
  if (v instanceof RegExp) return v.toString();
  if (typeof v === "string") return `'${v.replace(/'/g, "\\'")}'`;
  if (typeof v !== "object") return String(v);
  const inline = JSON.stringify(canonical(v)).length < 70;
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    return inline ? `[ ${v.map((x) => show(x)).join(", ")} ]` : `[\n${v.map((x) => pad(indent + 1) + show(x, indent + 1)).join(",\n")}\n${pad(indent)}]`;
  }
  const entries = Object.entries(v as Doc).filter(([, x]) => x !== undefined);
  if (!entries.length) return "{}";
  const key = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`);
  return inline
    ? `{ ${entries.map(([k, x]) => `${key(k)}: ${show(x)}`).join(", ")} }`
    : `{\n${entries.map(([k, x]) => `${pad(indent + 1)}${key(k)}: ${show(x, indent + 1)}`).join(",\n")}\n${pad(indent)}}`;
}
