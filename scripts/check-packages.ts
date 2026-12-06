/**
 * Tries to load every target package in Pyodide and webR (in Node) and writes
 * docs/package-matrix.md (for people) and src/content/package-matrix.json (for validation).
 *
 *   npm run check:packages
 */
import fs from "node:fs";
import path from "node:path";
import { loadPyodide } from "pyodide";
import { WebR } from "webr";

const ROOT = path.resolve(import.meta.dirname, "..");

const PYTHON = [
  "numpy", "pandas", "matplotlib", "scipy", "scikit-learn", "statsmodels", "networkx", "seaborn", "duckdb",
  "pyarrow", "polars", "regex", "beautifulsoup4", "sqlalchemy", "tzdata",
];
/** Import name when it differs from the package name. */
const PY_IMPORT: Record<string, string> = { "scikit-learn": "sklearn", beautifulsoup4: "bs4" };
const PY_MICROPIP = new Set(["seaborn", "polars"]);

const R = [
  "dplyr", "tidyr", "ggplot2", "readr", "readxl", "stringr", "forcats", "lubridate", "purrr", "tibble", "broom",
  "jsonlite", "duckdb", "DBI", "igraph", "rsample", "parsnip", "yardstick", "recipes", "slider", "scales", "palmerpenguins",
  "arrow", "sf", "data.table", "shiny",
];

interface Row {
  pkg: string;
  language: "python" | "r";
  available: boolean;
  seconds: number;
  version?: string;
  note?: string;
}

async function checkPython(): Promise<Row[]> {
  const py = await loadPyodide({ stdout: () => {}, stderr: () => {} });
  const rows: Row[] = [];
  await py.loadPackage("micropip", { messageCallback: () => {} });
  for (const pkg of PYTHON) {
    const t0 = performance.now();
    const imp = PY_IMPORT[pkg] ?? pkg;
    try {
      if (PY_MICROPIP.has(pkg)) {
        await py.runPythonAsync(`import micropip\nawait micropip.install(${JSON.stringify(pkg)})`);
      } else {
        await py.loadPackage(pkg, { messageCallback: () => {}, errorCallback: () => {} });
      }
      const version = String(await py.runPythonAsync(`import ${imp}\ngetattr(${imp}, "__version__", "?")`));
      rows.push({ pkg, language: "python", available: true, seconds: (performance.now() - t0) / 1000, version, note: PY_MICROPIP.has(pkg) ? "from PyPI through micropip" : undefined });
    } catch (e) {
      rows.push({ pkg, language: "python", available: false, seconds: (performance.now() - t0) / 1000, note: String((e as Error).message ?? e).split("\n").filter(Boolean).pop()?.slice(0, 120) });
    }
    console.log(`python ${pkg}: ${rows.at(-1)!.available ? "yes" : "no"} (${rows.at(-1)!.seconds.toFixed(1)} s)`);
  }
  return rows;
}

async function checkR(): Promise<Row[]> {
  const webR = new WebR({ interactive: false });
  await webR.init();
  const rows: Row[] = [];
  for (const pkg of R) {
    const t0 = performance.now();
    let available = false;
    let version: string | undefined;
    let note: string | undefined;
    try {
      await webR.installPackages([pkg], { quiet: true });
      const res = await webR.evalRString(
        `if (suppressMessages(suppressWarnings(requireNamespace("${pkg}", quietly = TRUE)))) as.character(utils::packageVersion("${pkg}")) else ""`,
      );
      available = res !== "";
      version = res || undefined;
      if (!available) note = "not in the webR repository or fails to load";
    } catch (e) {
      note = String((e as Error).message ?? e).slice(0, 120);
    }
    rows.push({ pkg, language: "r", available, seconds: (performance.now() - t0) / 1000, version, note });
    console.log(`r ${pkg}: ${available ? "yes" : "no"} (${rows.at(-1)!.seconds.toFixed(1)} s)`);
  }
  webR.close();
  return rows;
}

const only = process.argv[2];
const rows = [...(only !== "r" ? await checkPython() : []), ...(only !== "python" ? await checkR() : [])];

const jsonPath = path.join(ROOT, "src/content/package-matrix.json");
const prev: { packages: Row[] } = fs.existsSync(jsonPath) ? JSON.parse(fs.readFileSync(jsonPath, "utf8")) : { packages: [] };
const merged = [...prev.packages.filter((p) => !rows.some((r) => r.language === p.language && r.pkg === p.pkg)), ...rows].sort(
  (a, b) => a.language.localeCompare(b.language) || a.pkg.localeCompare(b.pkg),
);
const date = new Date().toISOString().slice(0, 10);
fs.writeFileSync(jsonPath, JSON.stringify({ checked: date, packages: merged.map((r) => ({ ...r, seconds: Math.round(r.seconds * 10) / 10 })) }, null, 2) + "\n");

const md = [
  "# Package matrix",
  "",
  `Checked on ${date} by \`npm run check:packages\` (Pyodide and webR in Node). Load time includes download on a cold cache.`,
  "Content for browser exercises and labs may only use packages marked available. Everything else belongs in local projects.",
  "",
  "| Package | Language | Available | Version | Load time (s) | Note |",
  "|---|---|---|---|---|---|",
  ...merged.map((r) => `| ${r.pkg} | ${r.language === "r" ? "R" : "Python"} | ${r.available ? "yes" : "no"} | ${r.version ?? ""} | ${r.seconds.toFixed(1)} | ${r.note ?? ""} |`),
  "",
].join("\n");
fs.mkdirSync(path.join(ROOT, "docs"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "docs/package-matrix.md"), md);
console.log(`Wrote docs/package-matrix.md (${merged.filter((r) => r.available).length} of ${merged.length} available).`);
process.exit(0);
