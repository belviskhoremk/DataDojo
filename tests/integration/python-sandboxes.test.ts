/** MapReduce and Pregel frameworks in Node Pyodide (the same engine the browser worker uses). */
import fs from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createNodePython, nodePyExec } from "../../scripts/lib/node-engines";
import { MapReduceSandbox } from "../../src/sandboxes/mapreduce";
import { PregelSandbox } from "../../src/sandboxes/pregel";
import type { PyExec } from "../../src/sandboxes/python-sandbox";
import type { DbItem } from "../../src/sandboxes/types";

let exec: PyExec;
beforeAll(async () => {
  exec = nodePyExec(await createNodePython());
}, 240_000);

const item = (o: Partial<DbItem>): DbItem => ({ id: "t", checks: [], ...o }) as DbItem;
const WC = "def mapper(key, line):\n    for w in line.split():\n        yield w.lower(), 1\n\ndef reducer(word, counts):\n    yield word, sum(counts)\n";

describe("MapReduce sandbox", () => {
  it("runs word count, counts the shuffle and checks the combiner effect", async () => {
    const sb = new MapReduceSandbox(exec, fs.readFileSync("src/sandboxes/mapreduce/framework.py", "utf8"));
    sb.load({ lines: ["a b a", "b a c", "a a"], splits: 2, reducers: 2 });
    const r = await sb.run(WC);
    expect(r.result.ok).toBe(true);
    if (!r.result.ok) return;
    expect(Object.fromEntries(r.result.output.flat() as [string, number][])).toEqual({ a: 5, b: 2, c: 1 });
    expect(r.result.counters.shuffled_records).toBe(8);
    const it1 = item({ id: "wc", solution_python: WC + "combiner = reducer\n", checks: [{ kind: "mr_output" }, { kind: "mr_shuffle_max", value: 5 }] });
    expect((await sb.grade(it1, WC)).map((c) => c.passed)).toEqual([true, false]);
    expect((await sb.grade(it1, WC + "combiner = reducer\n")).every((c) => c.passed)).toBe(true);
    const err = await sb.grade(it1, "def mapper(k, v):\n    return v.split()\ndef reducer(k, vs):\n    yield k, 1\n");
    expect(err[0].message).toMatch(/must yield \(key, value\) pairs/);
  });
});

describe("Pregel sandbox", () => {
  it("propagates the maximum, enforces halting and superstep limits", async () => {
    const sb = new PregelSandbox(exec, fs.readFileSync("src/sandboxes/pregel/framework.py", "utf8"));
    sb.load({ directed: false, vertices: ["a", "b", "c", "d"], edges: [["a", "b"], ["b", "c"], ["c", "d"]], values: { a: 5, b: 1, c: 7, d: 2 } });
    const MAX = "def compute(v, messages, superstep):\n    best = max([v.value] + messages)\n    if superstep == 0 or best > v.value:\n        v.value = best\n        v.send_to_neighbors(best)\n    v.vote_to_halt()\n";
    const r = await sb.run(MAX);
    expect(r.result.ok && r.result.values).toEqual({ a: 7, b: 7, c: 7, d: 7 });
    const it1 = item({ id: "mx", solution_python: MAX, checks: [{ kind: "pregel_result" }, { kind: "pregel_supersteps_max", value: 4 }] });
    expect((await sb.grade(it1, MAX)).every((c) => c.passed)).toBe(true);
    const never = await sb.grade(it1, "def compute(v, messages, superstep):\n    v.send_to_neighbors(v.value)\n");
    expect(never[0].message).toMatch(/no convergence/);
  });
});
