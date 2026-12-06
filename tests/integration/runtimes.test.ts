/**
 * Runtime integration: known snippets in Pyodide and webR (Node builds of the same engines
 * the browser workers use), package preloading, datasets, serialization, plots and grading.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createNodePython, createNodeR } from "../../scripts/lib/node-engines";
import { compareCanonical } from "../../src/grading/canonical";
import { gradeCode, gradeSql, sqlTables } from "../../src/grading/grade";
import type { PythonEngine } from "../../src/runtimes/python-engine";
import type { REngine } from "../../src/runtimes/r-engine";

let py: PythonEngine;
let r: REngine;
let closeR: () => void = () => {};

beforeAll(async () => {
  py = await createNodePython();
  const nodeR = await createNodeR();
  r = nodeR.engine;
  closeR = () => nodeR.webR.close();
}, 240_000);

afterAll(() => closeR());

describe("Python runtime", () => {
  it("runs code, captures stdout and reports errors with a line", async () => {
    await py.newEnv("p1");
    const ok = await py.exec("p1", "x = 21 * 2\nprint(x)");
    expect(ok.error).toBeNull();
    expect(ok.stdout.trim()).toBe("42");
    const bad = await py.exec("p1", "y = 1\nraise ValueError('boom')");
    expect(bad.error?.message).toContain("boom");
    expect(bad.error?.line).toBe(2);
  });

  it("keeps environments separate", async () => {
    await py.newEnv("p2");
    const res = await py.exec("p2", "print('x' in globals())");
    expect(res.stdout.trim()).toBe("False");
  });

  it("preloads pandas, loads a dataset and serializes a frame", async () => {
    await py.preload(["pandas"]);
    await py.loadDatasets(["penguins"]);
    await py.newEnv("p3");
    await py.exec("p3", 'import pandas as pd\ndf = pd.read_csv("/data/penguins/penguins.csv")\nn = len(df)');
    const s = await py.serialize("p3", ["df", "n"]);
    expect(s.n).toMatchObject({ type: "scalar", value: 344 });
    expect(s.df).toMatchObject({ type: "dataframe", nrow: 344 });
  }, 120_000);

  it("captures a matplotlib figure as PNG and its structure", async () => {
    await py.preload(["matplotlib"]);
    await py.newEnv("p4");
    const res = await py.exec("p4", "import matplotlib.pyplot as plt\nfig, ax = plt.subplots()\nax.bar(['a','b'], [1,2])\nax.set_title('T')", { images: true });
    expect(res.images[0]).toMatch(/^data:image\/png;base64,/);
    expect(res.plotSpecs[0].layers.some((l) => l.geom === "bar")).toBe(true);
    expect(res.plotSpecs[0].labels.title).toBe("T");
  }, 120_000);

  it("grades a write item: solution passes, wrong code gets a specific message", async () => {
    const item = {
      id: "t-py",
      language: "python" as const,
      packages: ["pandas"],
      datasets: ["penguins"],
      setup: 'import pandas as pd\npenguins = pd.read_csv("/data/penguins/penguins.csv")',
      solution: 'result = penguins.dropna(subset=["body_mass_g"])',
      checks: [{ kind: "compare_object" as const, name: "result" }],
    };
    const good = await gradeCode({ python: py }, item, item.solution);
    expect(good.passed).toBe(true);
    const bad = await gradeCode({ python: py }, item, "result = penguins");
    expect(bad.passed).toBe(false);
    expect(bad.checks[0].message).toContain("344 rows, expected 342");
  }, 120_000);

  it("runs SQL through DuckDB", async () => {
    const manifest = { datasets: [{ name: "penguins", files: [{ path: "penguins.csv" }] }] };
    const item = { id: "t-sql", schema_datasets: ["penguins"], solution_sql: "SELECT species, COUNT(*) AS n FROM penguins GROUP BY species ORDER BY species" };
    const res = await gradeSql({ python: py }, item, "SELECT species, COUNT(*) AS n FROM penguins GROUP BY 1 ORDER BY 1", sqlTables(manifest, ["penguins"]));
    expect(res.passed).toBe(true);
  }, 180_000);
});

describe("R runtime", () => {
  it("runs code and captures output and errors", async () => {
    await r.newEnv("r1");
    const ok = await r.exec("r1", "x <- 21 * 2\nprint(x)");
    expect(ok.error).toBeNull();
    expect(ok.stdout).toContain("42");
    const bad = await r.exec("r1", 'stop("boom")');
    expect(bad.error?.message).toContain("boom");
  }, 120_000);

  it("preloads dplyr, loads a dataset and matches Python's canonical form", async () => {
    await r.preload(["dplyr", "readr"]);
    await r.loadDatasets(["penguins"]);
    await r.newEnv("r2");
    await r.exec("r2", 'library(dplyr)\nresult <- readr::read_csv("/data/penguins/penguins.csv", show_col_types = FALSE) |> count(species)');
    await py.newEnv("p5");
    await py.exec("p5", 'import pandas as pd\nresult = pd.read_csv("/data/penguins/penguins.csv").groupby("species", as_index=False).size().rename(columns={"size": "n"})');
    const a = (await r.serialize("r2", ["result"])).result;
    const b = (await py.serialize("p5", ["result"])).result;
    expect(compareCanonical(a, b, "result").equal).toBe(true);
  }, 240_000);

  it("inspects a ggplot", async () => {
    await r.preload(["ggplot2"]);
    await r.newEnv("r3");
    await r.exec("r3", "library(ggplot2)\np <- ggplot(mtcars, aes(wt, mpg, colour = factor(cyl))) + geom_point() + labs(title = 'T')\np", { images: true });
    const specs = await r.plotSpecs("r3", "p");
    expect(specs[0].layers[0].geom).toBe("point");
    expect(specs[0].layers[0].aes.x).toBe("wt");
    expect(specs[0].labels.title).toBe("T");
  }, 240_000);
});
