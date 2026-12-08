# DataDojo

A personal training platform for becoming a strong data scientist in **R** and **Python**, through daily practice on real data.

DataDojo starts from two MADS courses (University of Luxembourg), *Programming with R and Python* with its two reference books, and *Advanced Databases: SQL, NoSQL and Cloud Systems*, then goes much further. It covers real use cases, real datasets, visualization, data processing, statistics, machine learning workflow, SQL, communication, and the data science way of thinking. Everything is organised so that you practise a little every day and steadily move toward your goals.

Reference books:
- *R for Data Science* (2e), Wickham, Çetinkaya-Rundel, Grolemund: https://r4ds.hadley.nz/
- *Python for Data Analysis* (3e), Wes McKinney: https://wesmckinney.com/book/

> **Built for one learner, made to be adapted.** The goals, course mappings and some use cases in this
> repository are tailored to its author: a MADS student at the University of Luxembourg aiming at exams, a
> data science internship, research on speech and NLP for West African languages, and building data
> products. The exercises, labs, sandboxes and planner are general. Use it as it is, adjust the goals in
> the app, or fork it and replace the personal parts: see [Make DataDojo yours](docs/CUSTOMIZE.md).

**Quick start:** `npm install && npm run dev`, then open http://localhost:5173 (details in [section 9](#9-getting-started)).

## Screenshots

**Today:** a daily plan of due reviews, new cards and new practice, sized to your session length.

![Today page with the daily plan, weekly targets and goal milestones](docs/screenshots/today.png)

**Exercises:** write real code in the browser (Python through Pyodide, R through webR). Each check gives specific feedback.

![A Python exercise: the code, a highlighted bar chart, and the solved message](docs/screenshots/exercise.png)

**Databases track:** sandboxes for SQL, relational algebra, normalization, MongoDB, Redis, MapReduce and Pregel.

![A relational algebra item with its relations, the query and its result](docs/screenshots/relational-algebra.png)

**Learn:** the skill map by module, coloured by mastery.

![Learn page with module cards and skill progress](docs/screenshots/learn.png)

**Labs:** guided analyses on real data, from a stakeholder's question to a written conclusion.

![The online retail lab: the question and its first step](docs/screenshots/lab.png)

---

## 1. Why this exists

The goal is not to memorise syntax. It is to become someone who can take a messy real dataset and a vague question, and turn them into a clear, correct, well communicated answer, in either language.

Concretely, DataDojo trains:

1. **Fluency**: writing correct R and Python quickly, without looking everything up.
2. **Bilingual thinking**: the same idea in tidyverse and in pandas/NumPy, and translating between them.
3. **Data processing**: importing, cleaning, reshaping, joining, validating and scaling real data.
4. **Visualization**: choosing the right chart, building it well, and making it honest and readable.
5. **Statistics and modeling**: inference, regression, experiments, the ML workflow, and avoiding classic traps.
6. **Judgement**: knowing which tool, method or chart fits a problem, and why.
7. **The data science mindset**: framing questions, exploring before concluding, checking assumptions, thinking about causality, bias and ethics.
8. **Communication**: reports, figures and short write-ups that a non-specialist can act on.
9. **Ecosystem awareness**: what exists beyond the basics (polars, DuckDB, Arrow, scikit-learn, tidymodels, Quarto, Shiny, Streamlit, and more) and when to reach for it.
10. **A portfolio**: finished, published projects that prove all of the above.

---

## 2. My goals (what the platform works toward)

These are the author's goals. Yours will differ: [Make DataDojo yours](docs/CUSTOMIZE.md) shows how to
change them in the app or in a fork.

DataDojo is organised around four goal tracks. Each track has milestones, and the daily plan pulls practice from the active tracks.

| Track | Goal | What it means in practice |
|---|---|---|
| **A. Master and exams** | Master *Programming with R and Python* and *Advanced Databases*, and support the other MADS courses | Course aligned drills, the databases track (section 4.8), exam mode, and support modules for probability, signal processing, networks (S1), then statistical learning, data visualization, ML and big data (S2) |
| **B. Internship ready** | Be a strong candidate for the S4 data science internship | A portfolio of 6 or more solid projects, SQL and pandas fluency under time pressure, statistics and ML interview questions, take-home case practice |
| **C. Research and expertise** | Do high-level, reproducible research and become a recognised expert in one area (speech and NLP for West African languages) | Rigorous statistics, reproducible pipelines, publication quality figures, text and speech data work, corpus analysis for low-resource languages |
| **D. Builder and founder** | Build and run AI and data products | Product and business analytics (metrics, cohorts, A/B tests, forecasting), dashboards and data apps, mobility and SME use cases |

Goals, milestones and dates can be edited in the app.

---

## 3. How practice is organised

Four levels, from small and daily to large and occasional:

| Level | Rhythm | Length | Where it runs | Purpose |
|---|---|---|---|---|
| **Drills** | Every day | 20 to 40 min (a 10 minute "minimum day" keeps the streak) | In the browser | Fluency, recall, concepts, judgement |
| **Labs** | 1 to 2 per week | 60 to 120 min | In the browser (real datasets, subsetted) | Guided multi-step analysis of a real use case |
| **Projects** | 1 per month | 6 to 15 h | On your machine (Positron or VS Code, Git, Quarto) | Full end-to-end work on full-size real data, published to the portfolio |
| **Capstone** | 1 per semester | Several weeks | On your machine | A substantial project aligned with a goal track |

Plus a **weekly review** (10 minutes, in the app): what you did, what was hard, next week's focus. The app then adjusts the plan.

---

## 4. Curriculum

The curriculum is a **skill graph**: small, testable skills with prerequisites, grouped into modules. Every skill is tagged with its sources (course lecture, R4DS chapter, PDA chapter) and the goal tracks it serves.

### 4.1 Foundations
| Module | Content |
|---|---|
| F1 Workflow | Positron and VS Code, Jupyter, Quarto, Git and GitHub, project structure, environments (renv, uv or venv), getting help, debugging, backups |
| F2 R core | vectors, types, NA, lists, data frames and tibbles, indexing, the pipe, packages, base R field guide |
| F3 Python core | types, lists, dicts, sets, tuples, comprehensions, files, modules, exceptions, classes basics |
| F4 Arrays and vectorization | NumPy arrays, dtypes, broadcasting, views vs copies, boolean masks, why loops are slow, R vectorization |
| F5 Functions and iteration | writing functions, scoping, functional style, purrr, map/apply, lambdas, generators |
| F6 NumPy in depth (beyond the course) | reshaping and stacking, `where` and `select`, sorting and counting, reproducible random numbers with `default_rng`, NaN and floating point, linear algebra (`@`, `solve`, least squares), fast array code (cumulative sums, `einsum`, in-place operations) |

### 4.2 Data processing
| Module | Content |
|---|---|
| D1 Import | CSV, Excel, JSON and nested data, Parquet, APIs, web scraping basics, encodings |
| D2 Tidy data and reshaping | tidy principles, pivot longer and wider, melt, pivot_table, stack/unstack, separate and unite |
| D3 Transform | select, filter, mutate, arrange; `.loc`, `.assign`, `.query`, method chaining |
| D4 Group and aggregate | group_by and summarise, groupby and agg, window functions, ranking, cumulative and rolling operations |
| D5 Joins and combining | mutating and filtering joins, merge, concat, keys, join cardinality checks, anti joins for data quality |
| D6 Strings and regex | stringr, Python string methods and `re`, extraction, cleaning text fields |
| D7 Categories and time | factors and categoricals, dates, times, time zones, lubridate, pandas datetime |
| D8 Missing values and cleaning | NA semantics in both languages, imputation choices, duplicates, outliers, inconsistent labels, unit problems |
| D9 Data validation | assertions, schema checks (pointblank, pandera), testing data pipelines |
| D10 SQL for data science | SQL with DuckDB from R and Python, joins, window functions, CTEs, dbplyr, translating between SQL, dplyr and pandas |
| D11 Scale and performance | profiling, vectorization, Arrow and Parquet, DuckDB, polars, data.table, chunking |

### 4.3 Visualization
| Module | Content |
|---|---|
| V1 Grammar of graphics | ggplot2 layers, aesthetics, scales, facets, themes; plotnine and seaborn objects as Python equivalents |
| V2 matplotlib and seaborn | figure and axes anatomy, subplots, styling, seaborn statistical plots |
| V3 Choosing the chart | by question: distribution, comparison, relationship, composition, change over time, ranking, geography, uncertainty |
| V4 Perception and design | position vs color vs area, color palettes (sequential, diverging, categorical), color blindness, clutter removal, labeling |
| V5 EDA plots | histograms, densities, boxplots, violin, ECDF, scatter matrices, missingness plots, small multiples |
| V6 Explanatory figures | annotation, highlighting, titles that state the finding, publication quality export |
| V7 Honest charts | spotting and fixing misleading charts: truncated axes, dual axes, area distortion, cherry picked ranges |
| V8 Interactive and apps | plotly, Shiny (R and Python), Streamlit, Quarto dashboards (local projects) |
| V9 Maps | choropleths and point maps with sf and geopandas (local projects) |

### 4.4 Statistics and modeling
| Module | Content |
|---|---|
| S1 Distributions and simulation | descriptive statistics, common distributions, simulation, random walks (square-root spread, first passage, gambler's ruin), LLN and CLT by simulation (supports the probability course) |
| S2 Estimation | sampling, standard errors, bootstrap, confidence intervals |
| S3 Testing and experiments | hypothesis tests, p-values done right, power, multiple testing, A/B test analysis |
| S4 Regression | linear and logistic regression with `lm`/`glm` and statsmodels, interpretation, diagnostics, interactions |
| S5 ML workflow | train/validation/test, cross-validation, pipelines, preprocessing, leakage, metrics, calibration (scikit-learn, tidymodels) |
| S6 Core models | k-NN, trees, random forests, gradient boosting, k-means, hierarchical clustering, PCA |
| S7 Time series | resampling, rolling windows, seasonality, decomposition, baseline forecasting (why random walks look trending and the naive forecast is hard to beat), evaluation over time |
| S8 Text data | tokenisation, word counts, tf-idf, n-grams, simple classifiers, corpus statistics |
| S9 Networks | graphs in igraph and networkx, degree, centrality, communities (supports the networks course) |
| S10 Signals | sampling, FFT, filtering, spectrograms with NumPy and SciPy (supports the signal processing course and speech work) |

### 4.5 Thinking and professional practice
| Module | Content |
|---|---|
| T1 Framing | turning vague requests into answerable questions, defining metrics, EDA checklist |
| T2 Traps | Simpson's paradox, Anscombe and Datasaurus, survivorship and selection bias, base rates, regression to the mean, p-hacking, leakage |
| T3 Causality basics | confounding, DAG intuition, experiments vs observational data, what a model can and cannot tell you |
| T4 Business and product sense | KPIs, funnels, cohorts and retention, RFM, unit economics, demand forecasting |
| T5 Communication | Quarto reports, writing findings for non-specialists, executive summaries, presenting |
| T6 Ethics and fairness | bias in data, fairness metrics, privacy and anonymisation, GDPR basics (supports the data ethics course) |
| T7 Engineering habits | readable code, tests, code review, reproducibility, packaging small tools |
| T8 Interview prep | timed SQL and pandas problems, statistics and ML questions, case interviews, take-home practice |

### 4.6 Ecosystem: what exists and what next
One card per tool with what it is, when to use it, when not to, its closest equivalent in the other language, and a short exercise. Examples: pandas vs polars vs data.table vs DuckDB; CSV vs Parquet vs Arrow; ggplot2 vs matplotlib vs seaborn vs plotnine vs plotly; statsmodels vs scikit-learn vs tidymodels; Shiny vs Streamlit vs Quarto dashboards; renv vs uv. Entries are dated, because the ecosystem changes.

### 4.7 Mapping to the course and books
- Course *Programming with R and Python* (24 lectures, 10 exercises, 2 projects): mapped to F1 to F5, D1 to D6, V1 and V2, and the NumPy and pandas parts of F4, D3 to D5.
- *R for Data Science* (2e), all 29 chapters: mapped across F, D, V and T5.
- *Python for Data Analysis* (3e), all 13 chapters and both appendices: mapped across F, D, V2, S4, S5, S7.
- The app shows coverage per lecture and per chapter.

### 4.8 Databases, NoSQL and distributed systems track

A dedicated track for the course *Advanced Databases: SQL, NoSQL and Cloud Systems*, built into the same platform. It shares the daily plan, spaced repetition and portfolio, and SQL items connect directly to the dplyr and pandas modules ("solve it in SQL, then in R and Python").

The course objectives: explain the theory and practice of NoSQL and cloud architectures, describe how large data collections are modeled and managed on them, and develop and evaluate use-case applications on these platforms.

| Module | Content | Course source |
|---|---|---|
| DB0 Relational foundations | DBMS vs files, data models, relational model (domains, relations, schema vs extension), NULL and three-valued logic, keys, integrity constraints, referential actions, E/A to relational mapping | Chapter 0 (Intro to RDBMS) |
| DB1 Normalization | functional dependencies, Armstrong's axioms, attribute closure, candidate keys, anomalies, 1NF, 2NF, 3NF, BCNF, Heath's theorem, lossless and dependency-preserving decomposition | Chapter 0 |
| DB2 Relational algebra and calculus | selection, projection, union, intersection, difference, product, joins (theta, natural, outer), division, query trees, pushing selections down, tuple relational calculus | Chapter 0 |
| DB3 SQL | DDL with constraints, DML, SELECT, joins, GROUP BY and HAVING, logical evaluation order, NOT IN vs NOT EXISTS, division with double NOT EXISTS, subqueries, CTEs, window functions; Oracle vs PostgreSQL dialect notes | Chapter 0 |
| DB4 Transactions and the limits of RDBMS | transactions, COMMIT and ROLLBACK, ACID, OLTP vs OLAP, ETL and warehouses, scale up vs scale out, impedance mismatch, relational vs document modeling | Chapter 0 |
| DB5 NoSQL foundations | why NoSQL, the four families (+ search, time series, vector), polyglot persistence, flexible schema, CAP, PACELC, ACID vs BASE, sharding, replication (leader/follower, leaderless), quorums and R + W > N, transactions in NoSQL, bringing computation to the data, trends (NewSQL, multi-model, cloud managed, vector search) | Chapter 1 |
| DB6 Document stores (MongoDB) | JSON and BSON, self-describing documents, schema design (embed vs reference, access patterns first), CRUD in mongosh, query criteria, aggregation pipeline, indexes, write and read concerns, sharded clusters and shard key choice, transactions | Chapter 2 |
| DB7 Key-value stores (Redis) | strings and atomic counters, bitmaps, lists, sets, sorted sets, hashes, HyperLogLog, TTL, key structure as schema, persistence (RDB, AOF), replication, Redis Cluster hash slots, MULTI/EXEC and scripts, Redis vs Valkey, patterns (cache, session, leaderboard, rate limiter) | Chapter 3 |
| DB8 Column-oriented and wide-column stores (HBase) | row vs columnar storage, pages, fixed and variable-length rows, compression (dictionary and others), column-oriented processing; HBase data model (sparse, sorted, multi-dimensional map), regions, architecture, write and read paths, HFile, row-key design, index tables, HBase vs Cassandra vs RDBMS | Chapter 4 |
| DB9 Graph databases (Neo4j) | property graph model, joins vs traversals, Cypher (patterns, CREATE, MATCH, relationships, paths, shortest path), graph modeling, transactions, why sharding graphs is hard | Chapter 5 |
| DB10 Distributed graph processing (Pregel) | Bulk Synchronous Parallel, vertex states and vote to halt, supersteps, messages, combiners and aggregators, SSSP, PageRank, connected components, k-core style problems, Spark GraphX and Apache Giraph, limits of Pregel | Chapter 5-2 and the Pregel exercise |
| DB11 Distributed storage and MapReduce | GFS and HDFS (blocks, replication, NameNode and DataNodes, rack awareness), session vs transaction semantics, MapReduce (map, shuffle and sort, reduce), combiners, partitioners, local aggregation, fault tolerance, backup tasks, the Hadoop ecosystem | Course description (slides to be added) |
| DB12 Choosing and combining stores | match use cases to data models, design polyglot architectures, managed cloud databases, justify choices with CAP and access patterns | All chapters |

**Practice in the browser (sandboxes):**

| Sandbox | What you practise | How it is graded |
|---|---|---|
| SQL | Real queries on PostgreSQL running in the browser (PGlite), plus DuckDB for analytics | Result tables compared |
| Relational algebra | Write algebra expressions (σ, π, ⋈, ∪, ∩, −, ×, ÷) on small relations | A built-in evaluator compares the result relation |
| Normalization lab | Closures, candidate keys, normal forms, decompositions | Computed exactly; problems are **generated without limit** |
| MongoDB | Queries and aggregation pipelines in mongosh-like syntax on JSON collections | Result documents compared |
| Redis | Command sequences (SET, INCR, LPUSH, ZADD, HSET, EXPIRE, PFADD, and so on) | Return values and final state compared |
| Row-key designer | Design HBase row keys so a query becomes a single range scan | A sorted key-value simulator checks the scans |
| MapReduce | Write mapper, reducer, combiner and partitioner in Python | A simulator shows map, shuffle, sort and reduce step by step and checks the output |
| Pregel | Write a vertex program in Python | A BSP simulator runs supersteps, shows messages and vertex states, checks the result |
| Distributed reasoning | Quorums, CAP and PACELC choices, shard keys, hash slots, HDFS block and replica math, consistency scenarios | Generated questions, computed answers |
| Cypher | Read, predict and write Cypher on small graphs | Predict and choose items in the browser; full Cypher in local projects |

**Local projects** (Docker Compose packs): real PostgreSQL, MongoDB, Redis, Neo4j, HBase and Hadoop single-node environments, with data loaders and acceptance tests.

**Database use cases** (added to section 5): a ride-hailing backend (Redis for locations, sessions and rate limits, MongoDB for trips), an e-commerce schema moved from 3NF to documents, a flight network in Neo4j, word count and an inverted index with MapReduce on public domain books, PageRank with Pregel on a link graph, and sensor time series with HBase-style row-key design.

Your own NoSQL course project is tracked in the Portfolio. The app gives no solutions for graded course work.

---

## 5. Real use cases and data

Labs and projects use **real, openly licensed data**. Each use case has a story, questions to answer, the skills it trains, and the goal tracks it serves. Small subsets are bundled for in-browser labs; full data is downloaded by scripts in local projects.

The source list below is a starting point. Each source's current URL, license and terms must be checked before use (see `CLAUDE.md`).

| # | Use case | Candidate data source | Main skills | Tracks |
|---|---|---|---|---|
| 1 | Ride-hailing demand: when and where do people need rides? | NYC TLC trip records | time, group, joins, maps, forecasting | D, B |
| 2 | Bike sharing demand and weather | UCI Bike Sharing dataset | regression, time series, viz | B, D |
| 3 | SME online shop: who are the best customers, who is leaving? | UCI Online Retail II | cleaning, RFM, cohorts, retention, dashboards | D, B |
| 4 | Heart sound classification | PhysioNet/CinC Challenge 2016 heart sounds | signals, FFT, feature extraction, ML | C |
| 5 | Heart disease risk model | UCI Heart Disease | logistic regression, calibration, fairness | B, C |
| 6 | Air quality in Luxembourg and Europe | data.public.lu, European Environment Agency, OpenAQ | time series, missing data, maps | A, B |
| 7 | Development in West Africa (Togo, Benin, Ghana and neighbours) | World Bank World Development Indicators, Our World in Data | reshaping, joins, small multiples, storytelling | C, D |
| 8 | Housing and population in Luxembourg | STATEC, data.public.lu | import, cleaning, time series, maps | A |
| 9 | Literary text analysis | Project Gutenberg | strings, regex, tf-idf, plots | A, C |
| 10 | Corpus statistics for African languages (Ewe, Fon and others) | Masakhane datasets (for example MasakhaNER), Mozilla Common Voice metadata | text processing, Unicode, distributions, dataset documentation | C |
| 11 | Proteins and complexes | UniProt, Complex Portal, PDB | joins, reshaping, networks | A |
| 12 | Short-term rental prices | Inside Airbnb | cleaning, regression, geospatial, text | B |
| 13 | Developer survey analysis | Stack Overflow Developer Survey | survey data, multi-answer fields, weighting, viz | B |
| 14 | Eurozone inflation and interest rates | ECB Data Portal, FRED | time series, joins, communication | B |
| 15 | Lomé vs Luxembourg climate | Open-Meteo historical API, Meteostat | APIs, time series, seasonality | A |
| 16 | Football event data | StatsBomb Open Data | nested JSON, events, viz | B |
| 17 | Flight network analysis | OpenFlights | networks, centrality, maps | A |
| 18 | Website traffic anomalies | Wikipedia Pageviews API | APIs, time series, anomaly detection | B, D |
| 19 | House price prediction | Ames Housing (OpenML or the AmesHousing R package) | feature engineering, ML workflow | B |
| 20 | A/B test of a checkout change | Simulated data generated by a script | experiments, power, decision writing | D, B |
| 21 | Messy data gauntlet | Real files with injected problems (generated) | cleaning, validation | all |
| 22 | Humanitarian and geographic data for Togo | Humanitarian Data Exchange (HDX) | geospatial, joins, maps | C, D |
| 23 | Ride-hailing backend data layer | Simulated trips and driver positions (generated) | Redis data types and patterns, MongoDB documents, choosing stores | A, D |
| 24 | From 3NF to documents | UCI Online Retail II | normalization, SQL, MongoDB schema design, aggregation | A, B |
| 25 | Flight network as a graph | OpenFlights | Neo4j modeling, Cypher, shortest paths, Pregel | A |
| 26 | Word count and inverted index at scale | Project Gutenberg | MapReduce, combiners, partitioners | A |
| 27 | Ranking pages | A Wikipedia link graph subset | PageRank in Pregel, graph analysis in R and Python | A, C |
| 28 | Sensor time series storage | Air quality data (use case 6) | wide-column modeling, row-key design, columnar compression | A |

New use cases can be added as content files at any time.

---

## 6. Exercise types

| Type | What you do | How it is graded |
|---|---|---|
| **Write** | Write code that produces a value, a data frame or a plot | Checks against your objects; data frames compared to the reference solution |
| **Predict** | Read code and predict its output | Exact answer or multiple choice |
| **Fix** | Find and fix the bug | Same checks as Write |
| **Translate** | Rewrite R code in Python or the reverse | Outputs compared across languages |
| **Choose** | Pick the right function, method or chart for a scenario | Multiple choice, every option explained |
| **Parsons** | Reorder shuffled lines into a working pipeline | Order check, then the code runs |
| **Recreate the chart** | Reproduce a target chart | Structural plot checks (geoms, mappings, facets, labels) |
| **Critique the chart** | Find what is wrong or misleading in a chart, then fix it | Multiple choice, then a Fix exercise |
| **SQL** | Answer a question in SQL (DuckDB), then in dplyr and pandas | Result tables compared |
| **Interpret** | Read a model output, test result or plot and draw the right conclusion | Multiple choice with explanations |
| **Explain** | Explain a concept or result in your own words | Self graded against a model answer |
| **Card** | Recall a definition, rule or idiom | Self graded flashcard (spaced repetition) |
| **Lab** | Guided multi-step analysis of a real dataset | Code checks at each step plus interpretation questions |
| **Project** | Open, full-size project on your machine | Automated tests (pytest, testthat) plus a self review rubric |

Every exercise has progressive hints, a full solution, an explanation of **why**, the equivalent in the other language where it exists, and links to sources.

---

## 7. Features

### Today
A generated plan for the day that follows your level: it only offers exercises whose prerequisite skills you have practised, takes the day's new practice from one or two modules (named at the top of the plan) so a session reads like a lesson, and keeps a small share for consolidating skills you started. It is built from due reviews, your goal tracks, your weak spots, your starting point (modules you already know, asked on first launch), the modules you chose to focus on this week (optional), and the next lab or project milestone. Default 30 minutes; a 10 minute minimum version is always available.

### Goals and plan
- Goal tracks with milestones and target dates.
- Weekly targets (drill minutes, labs, project progress).
- Weekly review: three short questions, then the next week's focus is set.
- Semester view: course weeks, exams, project deadlines, portfolio milestones.

### Learn
Skill map by module, colored by mastery (New, Learning, Practiced, Mastered). Each skill page has a short original explanation, R and Python side by side, pitfalls, sources and exercises.

### Labs
Notebook style guided analyses of real use cases, in the browser. Each step has a task, checks, and an interpretation question. Ends with a short written conclusion.

### Projects
Project packs you download as a ready-made folder: a brief, a data download script, a Quarto report template, automated tests, and a rubric. You work in your own editor, push to GitHub, then log the project in the app.

### Portfolio
Tracks finished projects with links (repository, report, write-up), skills demonstrated, and the goal track each serves. Suggests which gaps to fill next.

### Visualization studio
Chart chooser (question type to chart type), a gallery of good and bad examples with explanations, recreate and critique exercises.

### Playground
Free R and Python editor with all bundled datasets loaded.

### Rosetta
Searchable R vs Python vs SQL idiom table, each row linked to exercises.

### Exam and interview modes
Timed mixed sets without hints. Filters: course modules only, or interview topics (SQL, pandas, statistics, ML).

### Progress
Streak, activity heatmap, mastery per module and language, weak spots, coverage of course lectures and book chapters, labs and projects completed.

### Settings and data
Session length, language balance, active goal tracks, optional focus weeks (modules to practise more in a given week, filled by hand or from a course topic). Export and import all progress as JSON. Optional AI tutor (off by default, your own API key) for hints and feedback on written answers; the app works fully without it.

---

## 8. Tech stack

| Concern | Choice |
|---|---|
| Framework | Vite, React, TypeScript |
| Styling | Tailwind CSS |
| Editor | CodeMirror 6 |
| Python in the browser | Pyodide in a Web Worker (numpy, pandas, matplotlib, scipy, scikit-learn, statsmodels, networkx, seaborn and DuckDB if available) |
| R in the browser | webR in a Web Worker (tidyverse core packages, plus others where available) |
| Database sandboxes | PGlite (PostgreSQL in WebAssembly), DuckDB, an in-app relational algebra evaluator, a MongoDB query engine in JavaScript, a Redis command emulator, and Python simulators for MapReduce, Pregel and HBase-style stores |
| Local database labs | Docker Compose (PostgreSQL, MongoDB, Redis, Neo4j, HBase, Hadoop) |
| Storage | IndexedDB via Dexie |
| Scheduling | FSRS (ts-fsrs) |
| Content | YAML and Markdown in `content/`, validated with Zod |
| Data pipeline | Python and R scripts in `scripts/data/` that download, clean, subset and document datasets |
| Project packs | Templates in `templates/projects/` (Quarto, pytest, testthat, uv, renv) |
| Tests | Vitest, Playwright, content validation |
| Offline | PWA |
| Hosting | Static hosting |

---

## 9. Getting started

Requirements: Node.js 20 or later. Everything else (Python and R in the browser, the bundled data) comes
with the app.

```bash
git clone <this repository>
cd DataDojo
npm install
npm run dev               # start the app at http://localhost:5173 (builds the project packs first)
```

To open DataDojo like a desktop app on Linux (an icon in your applications, its own window), run
`npm run desktop:install` once. The icon starts a local server on port 4173 if needed (rebuilding and
restarting it when the sources changed) and opens the app in a Chrome or Chromium app window. `npm run desktop:stop` stops
the server. The app on port 4173 keeps its own progress, separate from `npm run dev` on port 5173: to move
progress between them, export it in Settings on one and import it on the other.

Your progress stays in your browser (IndexedDB). Export it as JSON from Settings to back it up or move it
to another machine. After the first visit the app works offline.

To deploy it as a static site, run `npm run build` and serve `dist/` from any static host. The service
worker adds the cross-origin isolation headers that R and Python need when the host cannot set them.

For contributors:

```bash
npm run lint && npm run typecheck && npm test
npm run test:e2e          # Playwright, on port 5181
npm run validate:content  # runs every solution and check in R and Python (slow the first time)
npm run data:build        # re-download and prepare the bundled datasets
```

Project packs are tested with uv (Python) and Rscript with testthat (R) when those are installed.

---

## 10. Roadmap

| Phase | Deliverable |
|---|---|
| 0 | Scaffold, routing, design system, Dexie store |
| 1 | Python and R runtimes in workers, runner, plots, Playground |
| 2 | Content schema, grading engine, core exercise types, F2 to F4 content |
| 3 | FSRS, cards, Today generator, Progress |
| 4 | Databases track part 1: SQL sandbox, relational algebra evaluator, normalization generator, DB0 to DB4 content |
| 5 | Databases track part 2: MongoDB, Redis, row-key, MapReduce and Pregel sandboxes, distributed reasoning generators, DB5 to DB12 content |
| 6 | Data pipeline and first 6 bundled real datasets; D1 to D6 and V1 to V3 content; Rosetta (R, Python, SQL) |
| 7 | Labs engine and first 6 labs; visualization studio; course coverage view |
| 8 | Goals and plan, weekly review, semester view |
| 9 | Project packs (first 6, including Docker database packs), Portfolio page |
| 10 | Statistics and modeling modules (S1 to S6), D10 SQL for data science, interview mode |
| 11 | Remaining modules (S7 to S10, T1 to T8, D7 to D11, V4 to V9), Ecosystem |
| 12 | PWA, export/import, polish, optional AI tutor |

Phases 4 and 5 come early so the databases track is ready before that course's exam. If the exam dates change, reorder phases 4 to 7 to match the semester calendar.

---

## 11. Content, data and copyright

- All exercises, explanations, hints, solutions, labs and projects are **original**.
- Books, course lectures and documentation are linked, never reproduced.
- Course assignments and project solutions are never reproduced; the same skills are practised on different data.
- Every dataset is used under its license, with source, license, retrieval date and any processing recorded in `public/data/README.md`.

---

## 12. License

- Code: MIT, see `LICENSE`.
- Original learning content (exercises, cards, labs, project briefs, explanations under `content/` and
  `templates/`): CC BY 4.0, see `content/LICENSE.md`.
- Bundled datasets keep their own licences (CC0 or CC BY 4.0), listed with attribution in
  `public/data/README.md`. Project packs download larger data from the original sources under their own
  terms.
- Course names and chapter titles are used only to map modules to courses; no course material is
  reproduced.