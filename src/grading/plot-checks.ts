import type { PlotExpect } from "../content/schemas";
import type { PlotSpec } from "../runtimes/protocol";

export interface PlotCheckResult {
  passed: boolean;
  message: string;
}

const LABEL_NAMES: Record<string, string> = {
  title: "a title",
  subtitle: "a subtitle",
  x: "an x-axis label",
  y: "a y-axis label",
  caption: "a caption",
  colour: "a colour legend title",
  fill: "a fill legend title",
};

function hasGeom(spec: PlotSpec, geom: string): boolean {
  const g = geom.toLowerCase();
  return spec.layers.some((l) => l.geom === g || (l.aliases ?? []).includes(g));
}

function normAes(k: string): string {
  return k === "color" ? "colour" : k;
}

function cleanExpr(v: string): string {
  return v.replace(/\s+/g, "").replace(/^\.data\$/, "").replace(/^\.data\[\["(.*)"\]\]$/, "$1");
}

function aesValue(spec: PlotSpec, key: string): string[] {
  return spec.layers.map((l) => l.aes?.[normAes(key)]).filter((v): v is string => !!v).map(cleanExpr);
}

function geomList(spec: PlotSpec): string {
  return spec.layers.length ? spec.layers.map((l) => l.geom).join(", ") : "no layers";
}

/** Structural plot check. `specs` are the plots the user produced (last one is checked). */
export function checkPlot(specs: PlotSpec[], expect: PlotExpect, solutionSpecs: PlotSpec[] = []): PlotCheckResult {
  const spec = specs[specs.length - 1];
  if (!spec) {
    return { passed: false, message: "No plot was produced. Build the plot (and print it, or leave it as the last expression)." };
  }
  if (spec.error) return { passed: false, message: `The plot could not be inspected: ${spec.error}` };
  const problems: string[] = [];
  const sol = solutionSpecs[solutionSpecs.length - 1];

  const geoms = [...(expect.geoms ?? [])];
  const aes = { ...(expect.aes ?? {}) };
  const facets = [...(expect.facets ?? [])];
  const scales = { ...(expect.scales ?? {}) };
  let axes = expect.axes;
  if (sol && expect.match_solution) {
    for (const what of expect.match_solution) {
      if (what === "geoms") sol.layers.forEach((l) => geoms.includes(l.geom) || geoms.push(l.geom));
      if (what === "aes") sol.layers.forEach((l) => Object.entries(l.aes ?? {}).forEach(([k, v]) => (aes[k] ??= v)));
      if (what === "facets") sol.facets.forEach((f) => facets.includes(f) || facets.push(f));
      if (what === "scales") Object.entries(sol.scales).forEach(([k, v]) => (scales[k] ??= v));
      if (what === "axes") axes ??= sol.axes;
    }
  }

  for (const g of geoms) {
    if (!hasGeom(spec, g)) problems.push(`The plot needs a ${g} layer; it has ${geomList(spec)}.`);
  }
  if (spec.library === "ggplot2") {
    for (const [k, v] of Object.entries(aes)) {
      const got = aesValue(spec, k);
      if (!got.includes(cleanExpr(v))) {
        problems.push(
          got.length ? `\`${normAes(k)}\` should map to \`${v}\`, but it maps to \`${got.join("`, `")}\`.` : `Map \`${v}\` to the \`${normAes(k)}\` aesthetic.`,
        );
      }
    }
    const missingFacets = facets.filter((f) => !spec.facets.includes(f));
    if (missingFacets.length) {
      problems.push(spec.facets.length ? `Facet by ${missingFacets.join(", ")} (you facet by ${spec.facets.join(", ")}).` : `Facet the plot by ${missingFacets.join(", ")}.`);
    }
  }
  for (const l of expect.labels ?? []) {
    if (!spec.labels[l]) problems.push(`Add ${LABEL_NAMES[l] ?? l}.`);
  }
  for (const [axis, s] of Object.entries(scales)) {
    const got = spec.scales[axis] ?? "linear";
    const norm = (x: string) => (x === "identity" || x === "continuous" || x === "ScaleContinuousPosition" ? "linear" : x);
    if (norm(got) !== norm(s)) problems.push(`The ${axis} scale should be ${s}; it is ${norm(got)}.`);
  }
  if (axes !== undefined && spec.axes !== axes) problems.push(`The figure should have ${axes} panel(s) (axes); it has ${spec.axes}.`);
  if (expect.coord_flip !== undefined && spec.coord_flip !== expect.coord_flip) {
    problems.push(expect.coord_flip ? "Flip the coordinates so the categories run along the y axis." : "The coordinates should not be flipped.");
  }
  return problems.length ? { passed: false, message: problems.join(" ") } : { passed: true, message: "The plot has the expected structure." };
}
