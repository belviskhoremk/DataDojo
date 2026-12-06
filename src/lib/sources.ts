import type { Sources } from "../content/schemas";

const R4DS: Record<number, [string, string]> = {
  1: ["Data visualization", "data-visualize"],
  2: ["Workflow: basics", "workflow-basics"],
  3: ["Data transformation", "data-transform"],
  4: ["Workflow: code style", "workflow-style"],
  5: ["Data tidying", "data-tidy"],
  6: ["Workflow: scripts and projects", "workflow-scripts"],
  7: ["Data import", "data-import"],
  8: ["Workflow: getting help", "workflow-help"],
  9: ["Layers", "layers"],
  10: ["Exploratory data analysis", "EDA"],
  11: ["Communication", "communication"],
  12: ["Logical vectors", "logicals"],
  13: ["Numbers", "numbers"],
  14: ["Strings", "strings"],
  15: ["Regular expressions", "regexps"],
  16: ["Factors", "factors"],
  17: ["Dates and times", "datetimes"],
  18: ["Missing values", "missing-values"],
  19: ["Joins", "joins"],
  20: ["Spreadsheets", "spreadsheets"],
  21: ["Databases", "databases"],
  22: ["Arrow", "arrow"],
  23: ["Hierarchical data", "rectangling"],
  24: ["Web scraping", "webscraping"],
  25: ["Functions", "functions"],
  26: ["Iteration", "iteration"],
  27: ["A field guide to base R", "base-R"],
  28: ["Quarto", "quarto"],
  29: ["Quarto formats", "quarto-formats"],
};

const PDA: Record<string, [string, string]> = {
  "1": ["Preliminaries", "preliminaries"],
  "2": ["Python Language Basics, IPython, and Jupyter Notebooks", "python-basics"],
  "3": ["Built-In Data Structures, Functions, and Files", "python-builtin"],
  "4": ["NumPy Basics: Arrays and Vectorized Computation", "numpy-basics"],
  "5": ["Getting Started with pandas", "pandas-basics"],
  "6": ["Data Loading, Storage, and File Formats", "accessing-data"],
  "7": ["Data Cleaning and Preparation", "data-cleaning"],
  "8": ["Data Wrangling: Join, Combine, and Reshape", "data-wrangling"],
  "9": ["Plotting and Visualization", "plotting-and-visualization"],
  "10": ["Data Aggregation and Group Operations", "data-aggregation"],
  "11": ["Time Series", "time-series"],
  "12": ["Introduction to Modeling Libraries in Python", "modeling"],
  "13": ["Data Analysis Examples", "data-analysis-examples"],
  A: ["Advanced NumPy", "advanced-numpy"],
  B: ["More on the IPython System", "ipython"],
};

export interface SourceLink {
  label: string;
  href?: string;
  kind: "course" | "r4ds" | "pda" | "docs" | "other";
}

export function r4dsTitle(n: number): string {
  return R4DS[n]?.[0] ?? `Chapter ${n}`;
}
export function pdaTitle(n: string | number): string {
  return PDA[String(n)]?.[0] ?? `Chapter ${n}`;
}

export function sourceLinks(s?: Sources): SourceLink[] {
  if (!s) return [];
  const out: SourceLink[] = [];
  for (const c of s.course ?? []) out.push({ kind: "course", label: `Course: ${c}` });
  for (const n of s.r4ds ?? []) {
    const ch = R4DS[n];
    out.push({ kind: "r4ds", label: `R4DS ch. ${n}${ch ? `: ${ch[0]}` : ""}`, href: ch ? `https://r4ds.hadley.nz/${ch[1]}.html` : "https://r4ds.hadley.nz/" });
  }
  for (const n of s.pda ?? []) {
    const ch = PDA[String(n)];
    const label = typeof n === "number" ? `PDA ch. ${n}` : `PDA appendix ${n}`;
    out.push({ kind: "pda", label: `${label}${ch ? `: ${ch[0]}` : ""}`, href: ch ? `https://wesmckinney.com/book/${ch[1]}.html` : "https://wesmckinney.com/book/" });
  }
  for (const d of s.docs ?? []) out.push({ kind: "docs", label: new URL(d).hostname.replace(/^www\./, "") + new URL(d).pathname.replace(/\/$/, ""), href: d });
  for (const o of s.other ?? []) out.push({ kind: "other", label: o });
  return out;
}
