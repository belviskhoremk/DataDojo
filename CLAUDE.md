# CLAUDE.md

Instructions for Claude Code when building **DataDojo**. Read `README.md` first: it is the product spec. This file says how to build it.

## What this project is

A local-first web app for daily data science practice in R and Python, on real data. Code runs in the browser (Pyodide for Python, webR for R). Exercises are graded automatically. A spaced repetition scheduler and a goal-aware planner build each day's session. Larger labs run in the browser on real dataset subsets; full projects are downloaded as ready-made folders and done in the user's own editor.

It also contains a full databases track (README section 4.8) for the course *Advanced Databases: SQL, NoSQL and Cloud Systems*, with in-browser sandboxes for SQL, relational algebra, normalization, MongoDB, Redis, HBase-style row keys, MapReduce and Pregel.

The target learner is at Master in Data Science level (the app was first built around the MADS programme of the University of Luxembourg), often with some engineering background. Do not oversimplify. Aim for the level of a strong junior to mid-level data scientist, then beyond.

## How to work

- Build in the phases in `README.md` section 10. Finish and test each phase before the next.
- At the start of each phase, write a short plan in `docs/plan-phase-N.md`, then implement it.
- After each phase, run `npm run lint`, `npm run typecheck`, `npm test` and `npm run validate:content`. All must pass.
- Log non-obvious technical choices in `docs/DECISIONS.md`, one short entry each.
- If something is ambiguous, choose the simplest option that keeps the app offline and local, record it in `docs/DECISIONS.md`, and continue.
- No backend and no user accounts. Everything runs in the browser or on the user's machine.

## Commands

```bash
npm install
npm run dev
npm run build
npm run preview
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run validate:content   # schemas, references, and every solution and check executed in Pyodide and webR (Node)
npm run data:build         # run scripts/data pipelines, write public/data and the data manifest
npm run packs:build        # build downloadable project packs (zip) from templates/projects
npm run new:exercise       # scaffold content files
npm run new:lab
npm run new:project
```

## Stack

- Vite, React 18+, TypeScript (strict), React Router, Tailwind CSS.
- CodeMirror 6 (R, Python, SQL).
- Pyodide in a Web Worker. Target packages: numpy, pandas, matplotlib, scipy, scikit-learn, statsmodels, networkx, seaborn, and duckdb. Load lazily, per exercise needs.
- webR in a Web Worker. Target packages: dplyr, tidyr, ggplot2, readr, readxl, stringr, forcats, lubridate, purrr, tibble, broom, and others as available (for example duckdb, igraph, tidymodels parts).
- Dexie (IndexedDB), ts-fsrs, Zod, Vitest, Playwright, vite-plugin-pwa, JSZip for packs.

Use the latest stable versions. Check the official Pyodide and webR docs for APIs instead of guessing.

### Package availability

In Phase 1, write `scripts/check-packages.ts` that tries to load every target package in both runtimes (in Node) and writes `docs/package-matrix.md` (package, language, available yes or no, load time). Content may only use packages marked available for browser exercises and labs. Anything else (polars, geopandas, sf, Shiny, Streamlit, large models, full-size data) goes into local **projects**, never into browser exercises. Every content file declares `packages:` so the runner preloads them and validation checks them against the matrix.

### Cross-origin isolation

webR and Pyodide work best with `SharedArrayBuffer`, which needs:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Set them in `vite.config.ts` for dev and preview. For hosts that cannot set headers, use a service-worker workaround (for example coi-serviceworker). webR must also work with its PostMessage channel as a fallback. Record the choice in `docs/DECISIONS.md`.

## Folder structure

```
content/
  curriculum.yaml            # modules, skills, prerequisites, sources, goal tracks
  goals.yaml                 # default goal tracks and milestones (editable in the app)
  exercises/{r,python,pair,sql}/<module>/<id>.yaml
  cards/<module>.yaml
  labs/<id>.yaml
  projects/<id>.yaml         # project metadata; the pack itself lives in templates/projects/<id>/
  usecases/<id>.yaml         # story, questions, datasets, skills, tracks
  viz/gallery/<id>.yaml      # good and bad chart examples
  ecosystem/<tool>.md
  rosetta.yaml               # R vs Python vs SQL idioms
public/data/
  <dataset>/<files>          # bundled subsets (CSV or Parquet, plus TXT/JSON when needed)
  manifest.json              # generated
  README.md                  # generated: source, license, retrieval date, processing, size
scripts/
  data/<dataset>.py          # download, clean, subset, document (one per dataset)
  data/generate_<name>.py    # synthetic datasets (A/B tests, messy data gauntlet)
  validate-content.ts
  check-packages.ts
  build-packs.ts
  new-*.ts
templates/projects/<id>/     # project pack source (database packs include docker-compose.yml)
content/db/                  # databases track: exercises per sandbox, generated-problem configs, cards
src/sandboxes/               # sql (PGlite, DuckDB), relalg, normalization, mongo, redis, rowkey, mapreduce, pregel, distributed
src/
  app/                       # routes: Today, Goals, Learn, Skill, Exercise, Labs, Lab, Projects, Portfolio, VizStudio, Playground, Rosetta, Progress, Exam, Ecosystem, Settings
  components/
  runtimes/                  # python.worker.ts, r.worker.ts, runner.ts, protocol.ts
  grading/                   # python/dojo_checks.py, r/dojo_checks.R, grade.ts, canonical.ts, plot-checks
  planner/                   # FSRS wrapper, mastery, session generator, weekly planner
  content/                   # loader, Zod schemas
  store/                     # Dexie
  lib/
tests/
docs/
```

## Runtime layer

- One worker per language, created lazily and reused.
- `runner.ts` API: `run(language, code, opts)`, `runWithChecks(item, userCode)`, `reset(language)`, `loadDatasets(language, names)`, `preload(language, packages)`.
- A run returns stdout, stderr, error (message and line when possible), plots (PNG), tables (first rows of returned data frames for display), duration and check results.
- Each exercise runs in a fresh environment (R: new environment; Python: new globals dict). Labs keep one environment for the whole lab, so later steps build on earlier ones. The Playground keeps a session until reset.
- Timeout per run (default 15 s, labs 60 s). On timeout, terminate and recreate the worker, then tell the user.
- Datasets are fetched once, cached, and written to the virtual file system under `/data/<dataset>/`.
- R plots via webR's canvas device. Python plots via matplotlib Agg to PNG.
- SQL exercises run DuckDB inside Pyodide (or webR if only available there). If DuckDB is unavailable in both, use duckdb-wasm directly from the main thread and record it in `docs/DECISIONS.md`.

## Database sandboxes

Each sandbox lives in `src/sandboxes/<name>/` with the same interface: `load(fixture)`, `run(input)`, `state()`, `grade(item, input)`. Each has its own unit tests. Keep them small and correct rather than complete; document unsupported features in the sandbox's README and in the UI.

| Sandbox | Implementation |
|---|---|
| `sql` | PGlite (PostgreSQL in WebAssembly) in a worker for DB0 to DB4: DDL, constraints, transactions (BEGIN, COMMIT, ROLLBACK), `EXPLAIN`. DuckDB for analytics and data science SQL. Fixtures are SQL scripts. The course writes Oracle SQL (NUMBER, VARCHAR2, MINUS, `DATE '...'`): write items in standard SQL and add a "dialect note" field where Oracle differs |
| `relalg` | An in-house relational algebra parser and evaluator in TypeScript. Operators: σ, π (set semantics), ρ, ∪, ∩, −, ×, theta join, natural join, left/right/full outer join, ÷. Accept Unicode symbols and an ASCII syntax (`select[cond](R)`, `project[a,b](R)`, `R join[cond] S`, `R div S`). Show the query tree and intermediate results |
| `normalization` | Pure TypeScript: attribute closure, FD implication, minimal cover, all candidate keys, normal form detection (1NF assumed, 2NF, 3NF, BCNF), 3NF synthesis, BCNF decomposition, lossless-join test (chase), dependency preservation. Includes a seeded **problem generator** (random schemas and FDs of tunable difficulty) so practice never runs out |
| `mongo` | A JavaScript MongoDB query engine (evaluate mingo or a similar library first; check it supports find, projection, sort, limit, update operators and the aggregation stages used in content: $match, $group, $project, $unwind, $lookup, $sort, $limit, $count, $addFields). Wrap it in a small mongosh-like shell: `db.trips.find({...})`, `db.trips.aggregate([...])`. Fixtures are JSON collections |
| `redis` | A Redis command emulator: use an existing in-memory implementation if one runs in the browser, otherwise write one. Required: strings, INCR/INCRBY, EXPIRE/TTL (with a simulated clock), lists, sets, sorted sets (ranges, ranks, scores), hashes, bitmaps (SETBIT, GETBIT, BITCOUNT), HyperLogLog (PFADD, PFCOUNT, may be exact with a note), MULTI/EXEC, GEO commands if feasible. Also a helper that computes a key's cluster hash slot (CRC16 mod 16384) |
| `rowkey` | A sorted key-value store simulator (HBase-like: row key, column family, qualifier, timestamp). The user designs a row-key template; the grader runs target queries and checks they become prefix or range scans, and reports scanned rows vs returned rows. Visualize region splits |
| `mapreduce` | Python (Pyodide) framework: the user writes `mapper`, `reducer`, optional `combiner` and `partitioner`. The simulator splits input into a configurable number of splits and reducers, shows map output, combine, partition, shuffle and sort, reduce, and counts records moved across the "network" to show why combiners and local aggregation matter. Can simulate a failed or slow task to show re-execution and backup tasks |
| `pregel` | Python (Pyodide) BSP framework: the user writes `compute(vertex, messages, superstep)` with `send_message`, `vote_to_halt`, vertex value, optional combiner and aggregators. The simulator runs supersteps until all vertices are halted with no messages in flight, and shows a per-superstep table and a graph view. Fixtures are small graphs (edge lists) |
| `distributed` | Generators with computed answers: quorum consistency (N, R, W), CAP and PACELC classification of scenarios, shard key quality (cardinality, frequency, monotonicity), hash slot and consistent hashing placement, HDFS block count and raw storage with replication, replica placement, read and write concern outcomes |

Cypher: there is no reliable in-browser Neo4j. In the browser, Cypher items are `predict` and `choose` items on a small graph shown visually, and graph modeling items. Real Cypher writing goes into local Docker packs. Optional stretch: an interpreter for a small Cypher subset (MATCH with simple patterns, WHERE, RETURN, ORDER BY, LIMIT, CREATE) over an in-memory graph; only if it can be made correct and tested.

Course mapping for the databases track (lecturer's chapters): Chapter 0 Intro to RDBMS → DB0 to DB4; Chapter 1 Intro to NoSQL → DB5; Chapter 2 MongoDB → DB6; Chapter 3 Redis → DB7; Chapter 4 Column-oriented, HBase → DB8; Chapter 5 Graph, Neo4j → DB9; Chapter 5-2 Pregel → DB10; course description (HDFS, GFS, MapReduce, Hadoop) → DB11. Do not copy slide text, the course's running examples (the VPC mail-order database, the wine relation, the MegaSale lab) or its exercises (for example the k-core Pregel exercise). Write sibling problems on different schemas and graphs.

## Grading contract

1. Run the reference solution in a fresh environment and keep the objects named in the checks (cache per item).
2. Run the user's code in another fresh environment (or the lab environment).
3. Run each check. Each returns `{ name, passed, message }`. Messages must be specific ("`result` has 344 rows, expected 333. Did you drop rows where `bill_length_mm` is missing?"), never just "wrong".

Check kinds:

| kind | Purpose |
|---|---|
| `compare_object` | Compare a user object to the solution's. Options: `ignore_row_order`, `ignore_col_order`, `ignore_index`, `tolerance`, `check_types` |
| `exists` | Object exists, optionally with a class or type |
| `columns` | Data frame has exactly or at least these columns |
| `value_range` | A numeric result lies in an accepted range (for estimates, simulations with a seed, model metrics) |
| `code_uses` / `code_avoids` | Static check for a function or construct. Use sparingly |
| `plot` | Structural plot check. R: inspect the ggplot object (geoms, mappings, facets, scales, labels). Python: inspect the matplotlib Figure (axes, artist types and counts, labels, log scales) |
| `output` | Compare printed output (whitespace normalized) |
| `sql_result` | Compare a SQL result table to the expected table |
| `custom` | Check code in the item's language, using `dojo_checks` helpers |

Translate and cross-language items: serialize both results to canonical JSON (`grading/canonical.ts`: column names, normalized dtypes, values, NA as null, floats rounded by tolerance) and compare in TypeScript.

Modeling items: always set seeds, prefer `value_range` checks on metrics, and check the pipeline structure (for example that scaling happens inside the pipeline, not before the split) to catch leakage.

## Content schema

Zod schemas in `src/content/schemas.ts` are the source of truth. Example Write exercise:

```yaml
id: r-dplyr-filter-003
title: Long winter delays
language: r
type: write
module: D3
skills: [dplyr.filter, logical.combine]
tracks: [A]
difficulty: 2                  # 1 to 5
estimated_minutes: 4
packages: [dplyr, readr]
datasets: [flights-sample]
sources:
  course: ["Data wrangling with dplyr: selection and transformation"]
  r4ds: [3, 12]
prompt: |
  Keep only flights from January or February that arrived more than
  one hour late. Store the result in `result`.
starter: |
  library(dplyr)
  flights <- readr::read_csv("/data/flights-sample/flights.csv", show_col_types = FALSE)
  result <- flights
solution: |
  library(dplyr)
  flights <- readr::read_csv("/data/flights-sample/flights.csv", show_col_types = FALSE)
  result <- flights |>
    filter(month %in% c(1, 2), arr_delay > 60)
checks:
  - kind: compare_object
    name: result
    options: { ignore_row_order: true }
hints:
  - "`filter()` keeps rows where every condition is TRUE."
  - "`%in%` tests membership in a set of values."
explanation: |
  Comma-separated conditions in `filter()` are combined with AND.
  Rows where `arr_delay` is NA are dropped because the condition is NA, not TRUE.
other_language:
  python: |
    result = flights[flights["month"].isin([1, 2]) & (flights["arr_delay"] > 60)]
pitfalls:
  - "`month == 1 | 2` is always TRUE."
```

Other item types add fields: `predict` (`code`, `answer` or `choices`), `fix` (`broken_code`), `translate` (`from`, `to`, `source_code`), `choose` and `interpret` (`scenario`, optional `figure` or `output`, `choices` each with `text`, `correct`, `why`), `parsons` (`lines`, `distractors`), `recreate_chart` (`target_image` generated from the solution at build time, plot checks), `critique_chart` (`figure`, `problems`, then a linked fix item), `sql` (`schema_datasets`, `solution_sql`, optional `solution_r`, `solution_python`), `explain` (`question`, `model_answer`, `key_points`), cards (`front`, `back`, optional `code_r`, `code_python`).

### Database items

Database items use `type: db` and a `sandbox` field. Examples:

```yaml
id: db-sql-division-002
title: Members who attended every workshop
type: db
sandbox: sql
module: DB3
skills: [sql.not_exists, relalg.division]
tracks: [A]
difficulty: 4
estimated_minutes: 8
fixture: fixtures/sql/workshops.sql
prompt: |
  Return the member_id of every member who attended all workshops.
solution_sql: |
  SELECT m.member_id FROM member m
  WHERE NOT EXISTS (
    SELECT 1 FROM workshop w
    WHERE NOT EXISTS (
      SELECT 1 FROM attendance a
      WHERE a.member_id = m.member_id AND a.workshop_id = w.workshop_id));
checks:
  - kind: sql_result
    options: { ignore_row_order: true }
alternatives: [relalg]       # also offered as an algebra item using ÷
dialect_note: "Oracle uses MINUS where PostgreSQL uses EXCEPT."
explanation: |
  Division asks "for all". SQL has no ∀, so we write "there is no workshop
  this member did not attend": two nested NOT EXISTS.
```

```yaml
id: db-norm-gen-bcnf
type: db
sandbox: normalization
generator: { attributes: [5, 7], fds: [4, 7], ask: [closure, candidate_keys, highest_normal_form, bcnf_decomposition] }
module: DB1
skills: [norm.closure, norm.keys, norm.bcnf]
difficulty: 3
```

```yaml
id: db-pregel-maxvalue-001
type: db
sandbox: pregel
module: DB10
fixture: fixtures/graphs/ring6.json
prompt: |
  Every vertex must end with the maximum value in the graph. Write compute().
starter_python: |
  def compute(vertex, messages, superstep): ...
solution_python: |
  ...
checks:
  - kind: pregel_result          # final vertex values
  - kind: pregel_supersteps_max  # value: 7
```

### Labs

```yaml
id: lab-online-retail-rfm
title: Who are the best customers of an online shop?
usecase: online-retail
language: python              # or r, or both (two parallel versions)
tracks: [D, B]
modules: [D8, D4, T4, V6]
estimated_minutes: 90
datasets: [online-retail-sample]
packages: [pandas, matplotlib]
context: |
  The story: who asked, why it matters, what decision depends on it.
steps:
  - id: s1
    title: Load and inspect
    task: ...
    starter: ...
    solution: ...
    checks: [...]
  - id: s2
    title: Clean returns and cancellations
    ...
  - id: q1
    type: interpret
    question: ...
    choices: [...]
conclusion_prompt: |
  Write 3 to 5 sentences for the shop owner: what you found and what they should do.
model_conclusion: |
  ...
```

Every lab follows the same arc: question, load, inspect, clean, transform, visualise, analyse or model, interpret, write a conclusion.

### Projects

`content/projects/<id>.yaml` holds metadata (use case, tracks, skills, estimated hours, milestones, rubric). `templates/projects/<id>/` is the pack:

```
README.md          # brief: context, questions, deliverables, milestones, rubric
data/fetch_data.py # or fetch_data.R: downloads the full data from the official source
pyproject.toml     # uv project, or renv.lock for R projects
report.qmd         # Quarto report skeleton
src/ or R/         # suggested module layout
tests/             # pytest or testthat acceptance tests on outputs
.gitignore
```

Tests check outputs and invariants (row counts after cleaning, no leakage in the split, required figures exist, metric above a baseline), not exact code. The rubric covers correctness, code quality, figures, reasoning and the written conclusion. The app logs project milestones and the final links into the Portfolio.

### Use cases

Each `content/usecases/<id>.yaml` has: title, story, stakeholder, questions (from easy to open), datasets, license notes, skills, tracks, linked labs and projects.

## Data pipeline

- One script per dataset in `scripts/data/`. Each script downloads from the official source, cleans minimally, creates a bundled subset (target under 5 MB per file, never over 20 MB per dataset), and writes an entry to `public/data/manifest.json`: name, title, source URL, license, attribution text, retrieval date, processing steps, row and column counts, file list, and whether the full version is for local projects only.
- Before writing a script for a source listed in `README.md` section 5, verify the source's current URL, license and terms of use from its official site. If the license does not allow redistribution, do not bundle the data: use it only in project packs through `fetch_data` scripts that the user runs, and record this in the manifest. If anything is unclear, skip the source and record why in `docs/DECISIONS.md`.
- Never bundle personal data. Survey and user data must be anonymised by the source already.
- The same bundled files are used by R and Python.
- Generated datasets (A/B tests, messy data gauntlet, time series with known seasonality) come from seeded scripts so they are reproducible.

## Planner

- **FSRS** for cards and exercises. Outcome to rating: first-try solve without hints = Good (Easy if fast), solved with hints or retries = Hard, gave up or opened the solution = Again. Self-graded items use the user's rating.
- **Mastery** per skill and language: New, Learning, Practiced, Mastered. Mastered needs success on at least 3 distinct items without hints, across at least 2 days, with no recent failure.
- **Frontier**: skills whose prerequisites are at least Practiced and that are not Mastered.
- **Starting point**: the learner can mark modules as already known (Settings, and a prompt on first launch). Their skills count as Practiced until attempts say otherwise.
- **Daily session** (`src/planner/session.ts`, pure function, seeded RNG, fully unit tested): only items the learner is ready for (every skill on the frontier or already started; exam and focus modules excepted); new practice from at most two "day modules" (frontier modules with skills not yet practiced, the best one kept from day to day), about a fifth consolidating started skills elsewhere; due reviews, a warm-up, frontier items weighted by active goal tracks and by optional focus weeks (Settings: modules to practise more in a given week, for example from a course the learner follows; empty by default), one translate or SQL item, one thinking item (choose, interpret, critique). Respect the session length. Always offer a 10 minute minimum session.
- **Weekly planner**: from goals, targets and progress, proposes the week's lab(s) and project milestone. The weekly review (3 questions: what went well, what was hard, focus next week) adjusts the weights.
- Store every attempt (item id, timestamp, code, check results, hints used, duration). All progress views are computed from attempts.

## Content authoring rules

- Write **original** text and code. Never copy sentences, exercises or listings from the books, course slides, course exercise or project pages, or documentation. Link them in `sources`.
- Never reproduce course assignments or project solutions. Practise the same skills on different data or questions.
- Use real data and realistic questions whenever possible. Each lab and project starts with a stakeholder and a decision.
- Teach the **why** and the mental model, not only syntax. Name pitfalls.
- Modern idioms: native pipe `|>`, tidyverse style; pandas method chaining, `.loc`, `.assign`, named aggregation; scikit-learn Pipelines; seeds everywhere.
- Fill `other_language` whenever the idea exists in both.
- Mix easy recall with genuinely hard problems. Difficulty must be honest.
- Visualization items must teach chart choice and honesty, not only syntax. Every explanatory chart has a title that states the finding.
- Tag content beyond the course as "Beyond the course", and date Ecosystem entries.
- Do not use em dashes in UI text or content. Use commas, colons or parentheses.

## Content targets

| Phase | Target |
|---|---|
| 2 | F2 to F4: 60 exercises (both languages), 60 cards |
| 4 | DB0 to DB4: 80 SQL items, 30 relational algebra items, normalization generator with 6 difficulty presets, 60 cards |
| 5 | DB5 to DB12: 30 MongoDB items, 30 Redis items, 12 row-key items, 15 MapReduce items, 15 Pregel items, distributed reasoning generators, 25 Cypher predict and modeling items, 80 cards, 2 Docker database packs |
| 6 | 6 real datasets bundled; D1 to D6, V1 to V3: 200 exercises, 120 cards; Rosetta 100 rows (R, Python, SQL) |
| 7 | 6 labs (at least 3 in both languages); viz gallery with 30 examples |
| 9 | 6 project packs covering all four goal tracks |
| 10 | S1 to S6, D10, T8: 200 exercises, 6 labs, 120 interview items |
| 11 | Remaining modules: 250 exercises, 8 labs, 6 project packs, 20 ecosystem entries |

Quality beats count. Produce content in batches per module and validate after each batch.

## Validation (`npm run validate:content`)

Fails if any of these is false:
- Every file matches its schema. IDs are unique.
- Every referenced skill, module, track, dataset, use case and package exists (packages: available in the matrix).
- Every solution passes its checks in its runtime. Every starter and broken code fails at least one check.
- Translate pairs produce equal canonical output. SQL solutions match the R and Python solutions when present.
- Every lab runs end to end from its solutions.
- Every database item's solution passes in its sandbox; every generator produces valid problems for 1,000 seeds, and its answers agree with an independent brute-force check (for normalization: enumerate attribute subsets for keys and closures).
- Every Docker database pack starts with `docker compose up`, loads its data and passes its tests (run in CI where Docker is available; otherwise document the manual check).
- Every dataset in use has a manifest entry with a license.
- Every project pack builds, its `fetch_data` script is syntactically valid, and its tests pass against a reference solution kept in `templates/projects/<id>/.solution/` (excluded from the zip).
- Each skill has at least 3 items once its module is marked complete.

## UI and UX

- Calm and focused. Dark and light themes. Keyboard first: `Ctrl/Cmd+Enter` runs, `Ctrl/Cmd+Shift+Enter` submits, `H` shows a hint.
- Exercise screen: prompt left, editor and output right (stacked on mobile), with a data preview tab (head, column types, missing counts).
- After submit: per-check feedback, explanation, other-language version, source links.
- Today page shows the plan, progress toward this week's targets and the next milestone of each active goal track.
- Consistent colors for R, Python and SQL. Accessible: labels, focus states, contrast, color-blind safe chart palettes.

## Testing

- Unit: grading helpers, canonical comparison, plot checks, FSRS mapping, mastery, session and weekly planner, content loader, manifest.
- Runtime integration: known snippets in both workers, package preloading.
- E2E (Playwright): complete a Today session with one R and one Python item; complete one lab step; download a project pack; reload and confirm persistence; export and import JSON.

## Do not

- No backend, analytics or tracking.
- No external API calls from the app, except the optional AI tutor (off by default, user key stored locally) and dataset downloads inside project `fetch_data` scripts that the user runs.
- Do not ship content or data that fails validation or lacks a verified license.
- Do not copy copyrighted text from books, courses or documentation.