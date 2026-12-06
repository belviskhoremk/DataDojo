import { afterAll, describe, expect, it } from "vitest";
import { DbItem as DbItemSchema } from "../../../src/content/schemas";
import { NormalizationSandbox } from "../../../src/sandboxes/normalization";
import { RelalgSandbox } from "../../../src/sandboxes/relalg";
import { SqlSandbox } from "../../../src/sandboxes/sql";
import { nodeSqlExecutor } from "../../../src/sandboxes/sql/node-executor";
import { codeChecks, type DbItem } from "../../../src/sandboxes/types";

const item = (x: Record<string, unknown>) =>
  ({ ...DbItemSchema.parse({ id: "db-test-001", title: "Test item", type: "db", module: "DB3", skills: ["sql.filtering"], difficulty: 1, ...x }), file: "x" }) as unknown as DbItem;

const exec = nodeSqlExecutor();
afterAll(() => exec.close());

const fixture = `CREATE TABLE t (id INT PRIMARY KEY, v INT); INSERT INTO t VALUES (1, 10), (2, NULL), (3, 30);`;

describe("SqlSandbox", () => {
  it("loads, reports state and runs", async () => {
    const sb = new SqlSandbox(exec);
    await sb.load(fixture);
    expect(sb.state().tables.map((t) => [t.name, t.rows])).toEqual([["t", 3]]);
    const r = await sb.run("SELECT COUNT(v) FROM t");
    expect(r.statements[0].rows).toEqual([[2]]);
  });

  it("grades against the solution with specific messages", async () => {
    const sb = new SqlSandbox(exec);
    await sb.load(fixture);
    const dbItem = item({ sandbox: "sql", fixture: "x.sql", solution_sql: "SELECT id FROM t WHERE v IS NULL" });
    expect((await sb.grade(dbItem, "SELECT id FROM t WHERE v IS NULL")).every((c) => c.passed)).toBe(true);
    const bad = await sb.grade(dbItem, "SELECT id FROM t WHERE v = NULL");
    expect(bad[0].passed).toBe(false);
    expect(bad[0].message).toMatch(/0 rows, expected 1/);
  });

  it("checks constraints with sql_error", async () => {
    const sb = new SqlSandbox(exec);
    await sb.load("SELECT 1;");
    const dbItem = item({
      sandbox: "sql",
      fixture: "x.sql",
      solution_sql: "CREATE TABLE r (n INT CHECK (n > 0));",
      checks: [{ kind: "sql_error", statement: "INSERT INTO r VALUES (0)", message: "0 must be rejected" }],
    });
    expect((await sb.grade(dbItem, "CREATE TABLE r (n INT CHECK (n > 0));"))[0].passed).toBe(true);
    const weak = await sb.grade(dbItem, "CREATE TABLE r (n INT);");
    expect(weak[0]).toMatchObject({ passed: false, message: "0 must be rejected" });
  });
});

describe("RelalgSandbox", () => {
  const sb = new RelalgSandbox();
  sb.load({ relations: { R: { columns: ["a", "b"], rows: [[1, "x"], [2, "y"], [3, "x"]] }, S: { columns: ["b"], rows: [["x"]] } } });
  const dbItem = item({ sandbox: "relalg", fixture: "x.json", solution: "π[a](R ⋈ S)", checks: [{ kind: "code_avoids", pattern: "÷", message: "no division" }] });

  it("runs and exposes the fixture", () => {
    expect(sb.run("π[b](R)").result.rows).toHaveLength(2);
    expect(Object.keys(sb.state().relations)).toEqual(["R", "S"]);
  });

  it("grades results and code checks", () => {
    expect(sb.grade(dbItem, "π[a](σ[b = 'x'](R))").every((c) => c.passed)).toBe(true);
    const wrong = sb.grade(dbItem, "π[a](R)");
    expect(wrong[0].passed).toBe(false);
    expect(wrong[0].message).toMatch(/3 tuples, expected 2/);
    expect(sb.grade(dbItem, "π[a, b](R) ÷ S")[1]).toMatchObject({ passed: false, message: "no division" });
    expect(sb.grade(dbItem, "π[a](R")[0].name).toBe("The expression evaluates");
  });
});

describe("NormalizationSandbox", () => {
  it("loads a reproducible problem and grades answers", () => {
    const a = new NormalizationSandbox();
    const b = new NormalizationSandbox();
    a.load({ generator: { preset: "keys" }, seed: 42 });
    b.load({ generator: { preset: "keys" }, seed: 42 });
    expect(a.state()).toEqual(b.state());
    const res = a.run({});
    expect(res.map((r) => r.name)).toEqual(["Attribute closure", "Candidate keys", "Highest normal form"]);
    expect(res.every((r) => !r.passed)).toBe(true);
  });

  it("rejects unknown presets", () => {
    expect(() => new NormalizationSandbox().load({ generator: { preset: "nope" }, seed: 1 })).toThrow(/Unknown/);
  });
});

describe("codeChecks", () => {
  it("is case insensitive and multiline", () => {
    const r = codeChecks([{ kind: "code_uses", pattern: "^\\s*begin\\b", message: "use BEGIN" }], "-- x\nBEGIN;\nCOMMIT;");
    expect(r[0].passed).toBe(true);
  });
});
