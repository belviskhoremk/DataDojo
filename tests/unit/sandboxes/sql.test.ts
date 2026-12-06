import { afterAll, describe, expect, it } from "vitest";
import { SqlEngine } from "../../../src/sandboxes/sql/engine";
import { gradeSql, hasOrderBy, verifyStatements, type SqlCheck } from "../../../src/sandboxes/sql/grade";

const fixture = `
CREATE TABLE member (member_id INT PRIMARY KEY, name TEXT NOT NULL, city TEXT);
CREATE TABLE workshop (workshop_id INT PRIMARY KEY, topic TEXT NOT NULL, held_on DATE, fee NUMERIC(6,2));
CREATE TABLE attendance (member_id INT REFERENCES member, workshop_id INT REFERENCES workshop, PRIMARY KEY (member_id, workshop_id));
INSERT INTO member VALUES (1,'Ama','Lomé'),(2,'Kofi','Accra'),(3,'Lena',NULL);
INSERT INTO workshop VALUES (10,'SQL','2026-01-10',20.5),(11,'Redis','2026-02-01',15);
INSERT INTO attendance VALUES (1,10),(1,11),(2,10);
`;
const engine = new SqlEngine();
afterAll(() => engine.close());

async function grade(checks: SqlCheck[], user: string, solution: string) {
  const verify = verifyStatements(checks);
  const [u, s] = await Promise.all([engine.run(fixture, user, verify), engine.run(fixture, solution, verify)]);
  return gradeSql(checks, u, s, user, solution);
}

describe("SQL engine", () => {
  it("returns typed results and keeps runs isolated", async () => {
    const r = await engine.run(fixture, "DELETE FROM attendance; SELECT topic, held_on, fee FROM workshop ORDER BY workshop_id");
    expect(r.error).toBeNull();
    expect(r.statements[1].rows).toEqual([["SQL", "2026-01-10", 20.5], ["Redis", "2026-02-01", 15]]);
    expect(r.statements[1].columns.map((c) => c.type)).toEqual(["str", "date", "float"]);
    const again = await engine.run(fixture, "SELECT count(*)::int FROM attendance");
    expect(again.statements[0].rows).toEqual([[3]]);
  });
  it("reports errors with a message", async () => {
    const r = await engine.run(fixture, "SELECT nme FROM member");
    expect(r.error?.message).toMatch(/column "nme" does not exist/);
  });
  it("lists the schema", async () => {
    const s = await engine.schema(fixture);
    expect(s.map((t) => t.name).sort()).toEqual(["attendance", "member", "workshop"]);
    expect(s.find((t) => t.name === "member")?.rows).toBe(3);
  });
});

describe("SQL grading", () => {
  const division = `SELECT m.member_id FROM member m WHERE NOT EXISTS (
    SELECT 1 FROM workshop w WHERE NOT EXISTS (
      SELECT 1 FROM attendance a WHERE a.member_id = m.member_id AND a.workshop_id = w.workshop_id))`;
  it("compares results ignoring row order unless the solution orders", async () => {
    expect((await grade([], "SELECT member_id FROM attendance GROUP BY member_id HAVING count(*) = 2", division))[0].passed).toBe(true);
    const wrong = await grade([], "SELECT DISTINCT member_id FROM attendance", division);
    expect(wrong[0].passed).toBe(false);
    expect(wrong[0].message).toContain("2 rows, expected 1");
    expect(hasOrderBy("SELECT * FROM (SELECT a FROM t ORDER BY a) x")).toBe(false);
    expect(hasOrderBy("SELECT a FROM t ORDER BY a")).toBe(true);
    const ordered = await grade([], "SELECT name FROM member ORDER BY name DESC", "SELECT name FROM member ORDER BY name");
    expect(ordered[0].message).toContain("different order");
  });
  it("checks constraints with statements that must fail or succeed", async () => {
    const checks: SqlCheck[] = [
      { kind: "sql_error", statement: "INSERT INTO course VALUES (1, 'x', -5)" },
      { kind: "sql_ok", statement: "INSERT INTO course VALUES (2, 'y', 3)" },
      { kind: "sql_result", query: "SELECT column_name FROM information_schema.columns WHERE table_name = 'course' ORDER BY ordinal_position" },
    ];
    const sol = "CREATE TABLE course (id INT PRIMARY KEY, title TEXT NOT NULL, credits INT CHECK (credits > 0))";
    const good = await grade(checks, sol, sol);
    expect(good.every((c) => c.passed)).toBe(true);
    const weak = await grade(checks, "CREATE TABLE course (id INT PRIMARY KEY, title TEXT, credits INT)", sol);
    expect(weak[0].passed).toBe(false);
    expect(weak[0].message).toContain("should be rejected");
    expect(weak[1].passed && weak[2].passed).toBe(true);
  });
  it("supports transactions in the learner's script", async () => {
    const checks: SqlCheck[] = [{ kind: "sql_result", query: "SELECT count(*)::int AS n FROM attendance" }];
    const sol = "BEGIN; DELETE FROM attendance WHERE member_id = 2; COMMIT;";
    expect((await grade(checks, "BEGIN; DELETE FROM attendance WHERE member_id = 2; ROLLBACK;", sol))[0].passed).toBe(false);
    expect((await grade(checks, sol, sol))[0].passed).toBe(true);
  });
  it("reports SQL errors before result checks", async () => {
    const r = await grade([], "SELEC 1", "SELECT 1");
    expect(r[0].name).toBe("The SQL runs");
    expect(r[0].message).toContain("syntax error");
  });
});
