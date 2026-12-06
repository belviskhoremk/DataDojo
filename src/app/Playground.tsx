import { useEffect, useState } from "react";
import { CodeEditor } from "../components/CodeEditor";
import { OutputPanel } from "../components/Output";
import { RuntimeStatus } from "../components/RuntimeStatus";
import { PageHeader } from "../components/ui";
import { useManifest } from "../lib/manifest";
import type { ExecResult } from "../runtimes/protocol";
import { runner } from "../runtimes/runner";
import { db } from "../store/db";

type Lang = "r" | "python" | "sql";

const DEFAULTS: Record<Lang, string> = {
  python: `import pandas as pd\n\npenguins = pd.read_csv("/data/penguins/penguins.csv")\npenguins.groupby("species")["body_mass_g"].agg(["mean", "count"])\n`,
  r: `library(dplyr)\n\npenguins <- readr::read_csv("/data/penguins/penguins.csv", show_col_types = FALSE)\npenguins |>\n  group_by(species) |>\n  summarise(mean_mass = mean(body_mass_g, na.rm = TRUE), n = n())\n`,
  sql: `SELECT species, AVG(body_mass_g) AS mean_mass, COUNT(*) AS n\nFROM penguins\nGROUP BY species\nORDER BY mean_mass DESC;\n`,
};

export function PlaygroundPage() {
  const manifest = useManifest();
  const [lang, setLang] = useState<Lang>("python");
  const [code, setCode] = useState<Record<Lang, string>>(DEFAULTS);
  const [result, setResult] = useState<ExecResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const bundled = (manifest?.datasets ?? []).filter((d) => d.bundled);
  // Only load what the code uses: a /data/<name>/ path, or (SQL) a table named after one of its files.
  const usedDatasets = (src: string, sql: boolean) =>
    bundled
      .filter((d) =>
        sql
          ? d.files.some((f) => new RegExp(`\\b${f.path.replace(/\.csv$/, "").replace(/[^a-z0-9_]/gi, "_").toLowerCase()}\\b`, "i").test(src))
          : src.includes(`/data/${d.name}/`),
      )
      .map((d) => d.name);

  useEffect(() => {
    db.drafts.get("playground").then((d) => {
      if (d) {
        try {
          setCode({ ...DEFAULTS, ...JSON.parse(d.code) });
        } catch {
          /* ignore broken draft */
        }
      }
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => db.drafts.put({ key: "playground", code: JSON.stringify(code), updatedAt: Date.now() }), 500);
    return () => clearTimeout(t);
  }, [code, loaded]);

  const run = async () => {
    setBusy(true);
    try {
      if (lang === "sql") setResult(await runner.runSql(code.sql, usedDatasets(code.sql, true)));
      else setResult(await runner.run(lang, code[lang], { datasets: usedDatasets(code[lang], false), timeoutMs: 60_000 }));
    } catch (e) {
      setResult({ stdout: "", stderr: "", error: { type: "Error", message: (e as Error).message, line: null }, images: [], tables: [], plotSpecs: [], durationMs: 0 });
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    if (lang !== "sql") await runner.reset(lang);
    setResult(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Playground"
        subtitle="Free R, Python and SQL with every bundled dataset under /data. The session keeps your objects until you reset it."
        actions={
          <div className="flex gap-1" role="tablist" aria-label="Language">
            {(["python", "r", "sql"] as Lang[]).map((l) => (
              <button key={l} role="tab" aria-selected={lang === l} className={`btn ${lang === l ? "btn-primary" : ""}`} onClick={() => setLang(l)}>
                {l === "r" ? "R" : l === "python" ? "Python" : "SQL"}
              </button>
            ))}
          </div>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-2">
          <CodeEditor value={code[lang]} onChange={(v) => setCode((c) => ({ ...c, [lang]: v }))} language={lang} onRun={run} onSubmit={run} minHeight={360} label={`${lang} playground editor`} />
          <div className="flex items-center gap-2">
            <button className="btn btn-primary" onClick={run} disabled={busy} data-testid="run">
              {busy ? "Running..." : "Run"} <span className="kbd">Ctrl+Enter</span>
            </button>
            <button className="btn" onClick={reset} disabled={busy}>
              Reset session
            </button>
            <span className="ml-auto">
              <RuntimeStatus language={lang === "r" ? "r" : "python"} />
            </span>
          </div>
          <div className="panel">
            <OutputPanel result={result} running={busy} />
          </div>
        </div>
        <aside className="panel h-fit space-y-2 p-4 text-sm" aria-label="Datasets">
          <h2 className="h-section">Datasets</h2>
          {manifest?.datasets.map((d) => (
            <details key={d.name}>
              <summary className="cursor-pointer font-medium">{d.title}</summary>
              <div className="muted mt-1 text-xs">{d.license}</div>
              <ul className="mt-1 space-y-1 font-mono text-xs">
                {d.files.map((f) => (
                  <li key={f.path}>
                    /data/{d.name}/{f.path} <span className="muted">({f.rows ?? "?"} rows)</span>
                    {lang === "sql" && f.path.endsWith(".csv") && <div className="muted">table: {f.path.replace(/\.csv$/, "").replace(/[^a-z0-9_]/gi, "_").toLowerCase()}</div>}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </aside>
      </div>
    </div>
  );
}
