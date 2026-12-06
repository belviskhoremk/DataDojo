/**
 * Scaffolds a project: metadata in content/projects and a pack in templates/projects.
 * npm run new:project -- --id proj-my-project --usecase online-retail [--language python|r]
 */
import path from "node:path";
import { need, parseArgs, ROOT, writeNew } from "./lib/scaffold";

const USAGE = "Usage: npm run new:project -- --id <proj-id> --usecase <usecase-id> [--language python|r]";
const args = parseArgs(process.argv.slice(2));
const id = need(args, "id", USAGE);
const usecase = need(args, "usecase", USAGE);
const language = args.language === "r" ? "r" : "python";
const pkg = id.replace(/^proj-/, "").replace(/-/g, "");
const pack = path.join(ROOT, "templates/projects", id);

writeNew(
  path.join(ROOT, "content/projects", `${id}.yaml`),
  `id: ${id}
title: TODO
usecase: ${usecase}
language: ${language}
tracks: [B]
skills: [TODO]
estimated_hours: 10
packages: []
summary: |
  TODO
milestones:
  - { id: m1, title: Get and clean the data }
  - { id: m2, title: Explore and visualise }
  - { id: m3, title: Model or analyse }
  - { id: m4, title: Write the report }
rubric:
  - { criterion: Correctness, description: TODO }
  - { criterion: Code quality, description: TODO }
  - { criterion: Figures, description: TODO }
  - { criterion: Reasoning, description: TODO }
  - { criterion: Conclusion, description: TODO }
`,
);
writeNew(path.join(pack, "README.md"), `# TODO title\n\n## Context\n\nTODO\n\n## Questions\n\n1. TODO\n\n## Deliverables\n\n- report.qmd rendered to HTML\n- passing tests\n\n## Milestones\n\n1. Get and clean the data\n2. Explore\n3. Model or analyse\n4. Report\n\n## Rubric\n\nCorrectness, code quality, figures, reasoning, conclusion.\n`);
writeNew(path.join(pack, "report.qmd"), `---\ntitle: "TODO"\nformat: html\n---\n\n## Question\n\n## Data\n\n## Findings\n\n## Conclusion\n`);
writeNew(path.join(pack, ".gitignore"), language === "python" ? ".venv/\n__pycache__/\ndata/raw/\n*.html\n" : ".Rhistory\n.RData\nrenv/library/\ndata/raw/\n*.html\n");
if (language === "python") {
  writeNew(path.join(pack, "pyproject.toml"), `[project]\nname = "${pkg}"\nversion = "0.1.0"\nrequires-python = ">=3.11"\ndependencies = ["pandas"]\n\n[tool.pytest.ini_options]\npythonpath = ["src"]\n`);
  writeNew(path.join(pack, "data/fetch_data.py"), `"""Downloads the full data from the official source into data/raw/."""\n\n\ndef main() -> None:\n    raise NotImplementedError("TODO: download from the official source")\n\n\nif __name__ == "__main__":\n    main()\n`);
  writeNew(path.join(pack, `src/${pkg}/__init__.py`), "");
  writeNew(path.join(pack, `src/${pkg}/core.py`), `def clean(df):\n    raise NotImplementedError\n`);
  writeNew(path.join(pack, "tests/test_core.py"), `from ${pkg}.core import clean\n\n\ndef test_clean_exists():\n    assert callable(clean)\n`);
  writeNew(path.join(pack, `.solution/src/${pkg}/core.py`), `def clean(df):\n    return df\n`);
} else {
  writeNew(path.join(pack, "renv-setup.R"), `install.packages("renv")\nrenv::init()\nrenv::install(c("dplyr", "readr", "ggplot2", "testthat"))\nrenv::snapshot()\n`);
  writeNew(path.join(pack, "data/fetch_data.R"), `# Downloads the full data from the official source into data/raw/.\nstop("TODO: download from the official source")\n`);
  writeNew(path.join(pack, "R/core.R"), `clean <- function(df) stop("TODO")\n`);
  writeNew(path.join(pack, "tests/testthat/helper-load.R"), `for (f in list.files("../../R", full.names = TRUE)) source(f)\n`);
  writeNew(path.join(pack, "tests/testthat/test-core.R"), `test_that("clean exists", expect_true(is.function(clean)))\n`);
  writeNew(path.join(pack, ".solution/R/core.R"), `clean <- function(df) df\n`);
}
console.log("Fill the TODOs, then run: npm run validate:content");
