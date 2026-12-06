/** Every figure the app renders from code, with what it needs to run. Shared by render-figures and validation. */
import type { Content } from "../../src/content/parse";
import { figureKey } from "../../src/lib/figure-key";

export interface FigureJob {
  key: string;
  where: string;
  language: "r" | "python";
  code: string;
  packages: string[];
  datasets: string[];
}

export function listFigures(c: Content): FigureJob[] {
  const out = new Map<string, FigureJob>();
  const add = (where: string, language: string, code: string | undefined, packages: string[] = [], datasets: string[] = []) => {
    if (!code || (language !== "r" && language !== "python")) return;
    const key = figureKey(language, code);
    if (!out.has(key)) out.set(key, { key, where, language, code, packages, datasets });
  };
  for (const g of c.gallery) {
    add(`viz/gallery/${g.id}`, g.language, g.code, g.packages, g.datasets);
    add(`viz/gallery/${g.id} (fix)`, g.language, g.fix_code, g.packages, g.datasets);
  }
  for (const it of c.items) {
    // Mirrors PromptExtras in src/components/ExerciseView.tsx: the code string must match exactly.
    if (it.type === "recreate_chart") add(it.id, it.language === "r" ? "r" : "python", `${it.setup ?? ""}\n${it.solution}`, it.packages, it.datasets);
    if ((it.type === "critique_chart" || it.type === "choose" || it.type === "interpret") && it.figure)
      add(it.id, it.figure.language, it.figure.code, it.packages, it.datasets);
  }
  return [...out.values()];
}
