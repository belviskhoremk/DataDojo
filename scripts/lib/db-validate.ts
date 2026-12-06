/** Static checks and execution jobs for database items. Grading goes through the same sandboxes as the app. */
import fs from "node:fs";
import path from "node:path";
import type { ItemT } from "../../src/content/parse";
import { distPreset, DistributedSandbox } from "../../src/sandboxes/distributed";
import { MapReduceSandbox, type MrFixture } from "../../src/sandboxes/mapreduce";
import { MongoSandbox, type MongoFixture } from "../../src/sandboxes/mongo";
import { NormalizationSandbox } from "../../src/sandboxes/normalization";
import { resolveSpec, selfCheck } from "../../src/sandboxes/normalization/selfcheck";
import { PregelSandbox, type PregelGraph } from "../../src/sandboxes/pregel";
import type { PyExec } from "../../src/sandboxes/python-sandbox";
import { RedisSandbox } from "../../src/sandboxes/redis";
import { RelalgSandbox } from "../../src/sandboxes/relalg";
import type { Fixture } from "../../src/sandboxes/relalg/eval";
import { RowkeySandbox, type RowkeyFixture } from "../../src/sandboxes/rowkey";
import { SqlSandbox, type SqlExecutor } from "../../src/sandboxes/sql";
import type { SandboxCheck } from "../../src/sandboxes/types";

type DbItem = Extract<ItemT, { type: "db" }>;

const ROOT = path.resolve(import.meta.dirname, "../..");
const framework = (name: string) => fs.readFileSync(path.join(ROOT, `src/sandboxes/${name}/framework.py`), "utf8");

export function isDb(it: ItemT): it is DbItem {
  return it.type === "db";
}

const CODE = ["code_uses", "code_avoids"];
const KINDS: Record<string, string[]> = {
  sql: ["sql_result", "sql_error", "sql_ok", ...CODE],
  relalg: ["relalg_result", ...CODE],
  normalization: [],
  mongo: ["mongo_result", "mongo_state", "mongo_index", ...CODE],
  redis: ["redis_last", "redis_query", ...CODE],
  rowkey: ["rowkey_scans", "rowkey_spread", ...CODE],
  mapreduce: ["mr_output", "mr_shuffle_max", "mr_total_order", ...CODE],
  pregel: ["pregel_result", "pregel_supersteps_max", "pregel_messages_max", ...CODE],
  distributed: [],
};

function jsonFixture(it: DbItem, fixtures: Record<string, string>, out: string[], test: (x: Record<string, unknown>) => string | null) {
  if (!it.fixture?.endsWith(".json")) {
    out.push(`${it.sandbox} items need a JSON fixture`);
    return;
  }
  const raw = fixtures[it.fixture];
  if (raw === undefined) return;
  try {
    const msg = test(JSON.parse(raw));
    if (msg) out.push(`fixture ${it.fixture}: ${msg}`);
  } catch (e) {
    out.push(`fixture ${it.fixture} is not valid JSON: ${(e as Error).message}`);
  }
}

export function staticDbErrors(it: DbItem, fixtures: Record<string, string>): string[] {
  const out: string[] = [];
  const need = (cond: unknown, msg: string) => cond || out.push(msg);
  if (it.fixture) need(fixtures[it.fixture] !== undefined, `fixture "${it.fixture}" not found under content/db/fixtures`);
  for (const c of it.checks) {
    if (c.kind === "code_uses" || c.kind === "code_avoids") {
      try {
        new RegExp(c.pattern);
      } catch {
        out.push(`check pattern is not a valid regular expression: ${c.pattern}`);
      }
    }
    need(KINDS[it.sandbox].includes(c.kind), `check kind ${c.kind} does not apply to the ${it.sandbox} sandbox`);
  }
  switch (it.sandbox) {
    case "sql":
      need(it.fixture, "sql items need a fixture");
      need(it.solution_sql, "sql items need solution_sql");
      break;
    case "relalg":
      need(it.solution, "relalg items need a solution expression");
      jsonFixture(it, fixtures, out, (f) => (f.relations && Object.keys(f.relations as object).length ? null : "no relations"));
      break;
    case "normalization":
      need(it.generator, "normalization items need a generator");
      if (it.generator) need(resolveSpec(it.generator), "generator needs a known preset or attributes, fds and ask");
      break;
    case "distributed":
      need(it.generator?.preset && distPreset(it.generator.preset), `distributed items need generator.preset, one of the distributed presets`);
      break;
    case "mongo":
      need(it.solution, "mongo items need a solution script");
      jsonFixture(it, fixtures, out, (f) => (f.collections && typeof f.collections === "object" ? null : "needs { collections: { name: [documents] } }"));
      break;
    case "redis":
      need(it.solution, "redis items need a solution script");
      if (it.fixture) need(it.fixture.endsWith(".redis"), "redis fixtures are .redis command scripts");
      break;
    case "rowkey":
      need(it.solution, "rowkey items need a solution template");
      jsonFixture(it, fixtures, out, (f) => (Array.isArray(f.rows) && Array.isArray(f.queries) && Array.isArray(f.fields) ? null : "needs fields, rows and queries"));
      break;
    case "mapreduce":
      need(it.solution_python, "mapreduce items need solution_python");
      need(it.language === "python", "mapreduce items are language: python");
      jsonFixture(it, fixtures, out, (f) => (Array.isArray(f.lines) || Array.isArray(f.records) ? null : "needs lines or records"));
      break;
    case "pregel":
      need(it.solution_python, "pregel items need solution_python");
      need(it.language === "python", "pregel items are language: python");
      jsonFixture(it, fixtures, out, (f) => {
        if (!Array.isArray(f.vertices) || !Array.isArray(f.edges)) return "needs vertices and edges";
        const ids = new Set((f.vertices as unknown[]).map(String));
        const bad = (f.edges as unknown[][]).find((e) => !ids.has(String(e[0])) || !ids.has(String(e[1])));
        return bad ? `edge ${JSON.stringify(bad)} uses an unknown vertex` : null;
      });
      break;
  }
  return out;
}

const failed = (checks: SandboxCheck[]) => checks.filter((c) => !c.passed);

/** The code a learner starts from, by sandbox. */
export function starterOf(it: DbItem): string {
  return it.sandbox === "mapreduce" || it.sandbox === "pregel" ? (it.starter_python ?? it.starter) : it.starter;
}

/** Runs an item in its sandbox: the solution must pass every check, a non-empty starter must fail one. */
export async function runDbItem(it: DbItem, fixtures: Record<string, string>, sql: () => SqlExecutor, py: () => PyExec): Promise<string[]> {
  const out: string[] = [];
  const starter = starterOf(it);
  const verify = async (grade: (code: string) => Promise<SandboxCheck[]> | SandboxCheck[], solution: string) => {
    try {
      for (const c of failed(await grade(solution))) out.push(`solution fails "${c.name}": ${c.message}`);
      if (starter.trim() && failed(await grade(starter)).length === 0) out.push("starter already passes every check");
    } catch (e) {
      out.push((e as Error).message);
    }
    return out;
  };
  const json = <T>() => JSON.parse(fixtures[it.fixture!]) as T;
  switch (it.sandbox) {
    case "sql": {
      const sb = new SqlSandbox(sql());
      await sb.load(fixtures[it.fixture!]);
      return verify((code) => sb.grade(it, code), it.solution_sql!);
    }
    case "relalg": {
      const sb = new RelalgSandbox();
      sb.load(json<Fixture>());
      try {
        const expected = sb.run(it.solution!).result;
        if (new Set(expected.attrs.map((a) => a.name)).size !== expected.attrs.length) out.push("solution result has duplicate attribute names; rename them");
      } catch (e) {
        return [`solution fails: ${(e as Error).message}`];
      }
      return verify((code) => sb.grade(it, code), it.solution!);
    }
    case "normalization": {
      // The sandbox must load a problem, and the generator must agree with brute force on 1,000 seeds.
      const sb = new NormalizationSandbox();
      sb.load({ generator: it.generator!, seed: 1 });
      return selfCheck(resolveSpec(it.generator!)!, 1000).map((p) => `generator: ${p}`);
    }
    case "distributed": {
      const sb = new DistributedSandbox();
      sb.load({ preset: it.generator!.preset!, seed: 1 });
      return [];
    }
    case "mongo": {
      const sb = new MongoSandbox();
      sb.load(json<MongoFixture>());
      const empty = sb.run(it.solution!);
      if (empty.error) return [`solution fails: ${empty.error.message}`];
      return verify((code) => sb.grade(it, code), it.solution!);
    }
    case "redis": {
      const sb = new RedisSandbox();
      sb.load(it.fixture ? fixtures[it.fixture] : "");
      const errs = sb
        .run(it.solution!)
        .results.filter((r) => r.reply.t === "error")
        .map((r) => `solution command fails: ${r.command}: ${r.reply.v}`);
      // Items that teach an error (WRONGTYPE inside EXEC, for example) say so with the tag errors-expected.
      if (errs.length && !it.tags.includes("errors-expected")) return errs;
      return verify((code) => sb.grade(it, code), it.solution!);
    }
    case "rowkey": {
      const sb = new RowkeySandbox();
      sb.load(json<RowkeyFixture>());
      return verify((code) => sb.grade(it, code), it.solution!);
    }
    case "mapreduce": {
      const sb = new MapReduceSandbox(py(), framework("mapreduce"));
      sb.load(json<MrFixture>());
      return verify((code) => sb.grade(it, code), it.solution_python!);
    }
    case "pregel": {
      const sb = new PregelSandbox(py(), framework("pregel"));
      sb.load(json<PregelGraph>());
      return verify((code) => sb.grade(it, code), it.solution_python!);
    }
  }
}
