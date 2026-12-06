/**
 * Scaffolds an exercise file.
 * npm run new:exercise -- --id r-dplyr-filter-010 --language r --module D3 [--type write] [--title "..."]
 */
import path from "node:path";
import { need, parseArgs, ROOT, writeNew } from "./lib/scaffold";

const USAGE = "Usage: npm run new:exercise -- --id <id> --language <r|python|sql|pair> --module <M> [--type write|fix|predict|choose|...] [--title <t>]";
const args = parseArgs(process.argv.slice(2));
const id = need(args, "id", USAGE);
const language = need(args, "language", USAGE);
const module = need(args, "module", USAGE);
const type = args.type ?? (language === "sql" ? "sql" : "write");
const title = args.title ?? "TODO title";
const folder = language === "pair" ? "pair" : language;
const lang = language === "pair" ? "r" : language;

const code = (body: string) => body.split("\n").map((l) => `  ${l}`).join("\n");
const starter = lang === "r" ? "library(dplyr)\nresult <- NULL" : lang === "python" ? "import pandas as pd\nresult = None" : "SELECT 1";
const packages = lang === "r" ? "[dplyr, readr]" : lang === "python" ? "[pandas]" : "[duckdb]";

let extra = "";
if (type === "write" || type === "fix") {
  extra = `starter: |
${code(starter)}
solution: |
${code(starter.replace(/NULL|None/, "TODO"))}
checks:
  - kind: compare_object
    name: result
`;
  if (type === "fix") extra += `broken_code: |\n${code(starter)}\n`;
} else if (type === "sql") {
  extra = `schema_datasets: [TODO]
solution_sql: |
  SELECT 1
`;
} else if (type === "choose" || type === "interpret") {
  extra = `scenario: |
  TODO
choices:
  - { text: "TODO", correct: true, why: "TODO" }
  - { text: "TODO", correct: false, why: "TODO" }
`;
} else if (type === "predict") {
  extra = `code: |
${code(starter)}
answer: "TODO"
`;
}

const yaml = `id: ${id}
title: ${title}
language: ${lang}
type: ${type}
module: ${module}
skills: [TODO]
tracks: [A]
difficulty: 2
estimated_minutes: 4
packages: ${packages}
datasets: []
prompt: |
  TODO: what to do, and which object to store the result in.
${extra}hints:
  - "TODO"
explanation: |
  TODO: the why and the mental model.
pitfalls:
  - "TODO"
`;
writeNew(path.join(ROOT, "content/exercises", folder, module, `${id}.yaml`), yaml);
console.log("Fill the TODOs, then run: npm run validate:content -- --only " + id);
