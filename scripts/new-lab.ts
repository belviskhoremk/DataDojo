/**
 * Scaffolds a lab following the standard arc.
 * npm run new:lab -- --id lab-my-question --usecase penguins-field-study [--language python|r|both]
 */
import path from "node:path";
import { need, parseArgs, ROOT, writeNew } from "./lib/scaffold";

const USAGE = "Usage: npm run new:lab -- --id <lab-id> --usecase <usecase-id> [--language python|r|both]";
const args = parseArgs(process.argv.slice(2));
const id = need(args, "id", USAGE);
const usecase = need(args, "usecase", USAGE);
const language = args.language ?? "python";

const stepNames = ["Load", "Inspect", "Clean", "Transform", "Visualise", "Analyse"];
const codeBlock = (lang: string) =>
  lang === "r" ? "    starter: |\n      # TODO\n    solution: |\n      # TODO\n" : "    starter: |\n      # TODO\n    solution: |\n      # TODO\n";
const steps = stepNames
  .map((t, i) => {
    const body =
      language === "both"
        ? `    r:\n  ${codeBlock("r").replace(/\n {4}/g, "\n      ").trimEnd()}\n      checks: []\n    python:\n  ${codeBlock("python").replace(/\n {4}/g, "\n      ").trimEnd()}\n      checks: []\n`
        : `${codeBlock(language)}    checks: []\n`;
    return `  - id: s${i + 1}\n    title: ${t}\n    task: |\n      TODO\n${body}`;
  })
  .join("");

const yaml = `id: ${id}
title: TODO question as a title
usecase: ${usecase}
language: ${language}
tracks: [A]
modules: [D3]
estimated_minutes: 60
datasets: [TODO]
packages: [${language === "r" ? "dplyr, ggplot2, readr" : language === "both" ? "pandas, matplotlib, dplyr, ggplot2, readr" : "pandas, matplotlib"}]
context: |
  TODO: who asked, why it matters, what decision depends on it.
steps:
${steps}  - id: q1
    type: interpret
    question: |
      TODO
    choices:
      - { text: "TODO", correct: true, why: "TODO" }
      - { text: "TODO", correct: false, why: "TODO" }
conclusion_prompt: |
  Write 3 to 5 sentences for the stakeholder: what you found and what they should do.
model_conclusion: |
  TODO
`;
writeNew(path.join(ROOT, "content/labs", `${id}.yaml`), yaml);
console.log("Fill the TODOs, add checks to each step, then run: npm run validate:content -- --only " + id);
