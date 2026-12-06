import { describe, expect, it } from "vitest";
import { checkPlot } from "../../src/grading/plot-checks";
import type { PlotSpec } from "../../src/runtimes/protocol";

const gg = (over: Partial<PlotSpec> = {}): PlotSpec => ({
  library: "ggplot2",
  axes: 1,
  layers: [{ geom: "point", aliases: [], aes: { x: "flipper_length_mm", y: "body_mass_g", colour: "species" } }],
  facets: [],
  labels: { title: "A title" },
  scales: {},
  coord_flip: false,
  ...over,
});

describe("checkPlot", () => {
  it("fails without a plot", () => {
    const r = checkPlot([], { geoms: ["point"] });
    expect(r.passed).toBe(false);
    expect(r.message).toContain("No plot");
  });

  it("passes when geoms, aesthetics and labels match", () => {
    expect(checkPlot([gg()], { geoms: ["point"], aes: { x: "flipper_length_mm", color: "species" }, labels: ["title"] }).passed).toBe(true);
  });

  it("names a missing layer and the layers present", () => {
    const r = checkPlot([gg()], { geoms: ["smooth"] });
    expect(r.passed).toBe(false);
    expect(r.message).toContain("smooth");
    expect(r.message).toContain("point");
  });

  it("explains a wrong mapping", () => {
    const r = checkPlot([gg()], { aes: { colour: "island" } });
    expect(r.message).toContain("`colour` should map to `island`");
  });

  it("checks facets, scales and labels", () => {
    const r = checkPlot([gg({ labels: {} })], { facets: ["species"], scales: { y: "log10" }, labels: ["title"] });
    expect(r.message).toContain("Facet the plot by species");
    expect(r.message).toContain("log10");
    expect(r.message).toContain("Add a title");
  });

  it("accepts aliases such as col for bar", () => {
    const mpl: PlotSpec = { library: "matplotlib", axes: 2, layers: [{ geom: "bar", aliases: ["col", "histogram"], aes: {} }], facets: [], labels: {}, scales: { x: "linear", y: "linear" }, coord_flip: false };
    expect(checkPlot([mpl], { geoms: ["histogram"], axes: 2 }).passed).toBe(true);
    expect(checkPlot([mpl], { axes: 1 }).passed).toBe(false);
  });

  it("can take expectations from the solution's plot", () => {
    const sol = gg({ layers: [{ geom: "line", aliases: [], aes: { x: "year" } }] });
    const r = checkPlot([gg()], { match_solution: ["geoms"] }, [sol]);
    expect(r.passed).toBe(false);
    expect(r.message).toContain("line");
  });
});
