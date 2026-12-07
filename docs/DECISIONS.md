# Decisions

Short records of non-obvious technical choices. Newest at the bottom.

## Runtimes

- **Runtimes from their CDNs, cached by the service worker.** Pyodide (jsDelivr) and webR (webr.r-wasm.org, repo.r-wasm.org) are not bundled: they are hundreds of MB. The PWA service worker caches them with CacheFirst after the first load, so the app works offline from then on.
- **Pyodide runs in a Web Worker; webR runs from a main-thread client.** webR already runs R in its own worker, so `r-client.ts` wraps the `WebR` object directly instead of nesting a worker inside a worker. Both clients implement the same `EngineAPI`, and the Node validator uses the same engine classes (`scripts/lib/node-engines.ts`), so browser and validation share one grading path.
- **Cross-origin isolation.** Vite dev and preview set COOP and COEP headers. For static hosts that cannot set headers, the PWA service worker imports `public/coi-sw-headers.js`, which adds the headers to navigations (the coi-serviceworker approach). webR falls back to its PostMessage channel when `SharedArrayBuffer` is missing, so it still works without isolation (input is slower, interrupts unavailable).
- **seaborn through micropip.** It is not in the Pyodide distribution; it is installed from PyPI the first time an item declares it, after its dependencies are loaded from the distribution.
- **arrow is unavailable in webR.** Parquet exercises are Python only (pyarrow in Pyodide); R Parquet appears only in local projects.
- **Timeouts restart the worker.** A run over its limit (15 s exercises, 60 s labs) terminates the worker and recreates it; the user is told the environment was reset.

## Grading

- **One comparison implementation.** Both runtimes serialize objects to the same canonical JSON (`dojo_checks.py`, `dojo_checks.R`) and comparison happens in TypeScript (`canonical.ts`). Same-language and cross-language grading share messages.
- **R numeric serialization fast path.** Numeric columns are serialized as whole vectors, not per-element lists; per-element conversion took minutes on 30,000 rows.
- **Custom checks** get two namespaces: Python `user.x` and `sol.x`; R `user$x` and `sol$x`. They set `passed` and `message`.
- **SQL view names come from file stems.** `/data/flights-sample/flights.csv` becomes the view `flights`. Solutions in R and Python are compared to the SQL result, ignoring row order unless the query has ORDER BY.
- **Lab starters are not required to fail.** Lab steps often start with a working skeleton the learner extends, so the validator only checks that solutions pass, the lab runs end to end, and each step is idempotent (graded twice in the same session).
- **Validator cache.** `validate:content` caches results in `.cache/validate.json`, keyed by a hash of the item, the data manifest and the grading code, so only changed items rerun; `--force` ignores it.
- **Figures for choose, interpret and critique items are rendered at view time** from the item's own code rather than committed as images, so they never go stale.
- **geom_hex avoided.** It needs hexbin, which is not in the package matrix; items use `geom_bin_2d()`.

## Content and data

- **Course sources are cited by lecture topic.** Exact slide titles were not available, so `sources.course` names the topic approximately. No course text is reproduced.
- **Data scripts run with uv** (`uv run --with ... scripts/data/<name>.py`), so Python dependencies of the pipeline do not leak into the app.
- **Synthetic sources.** Generated datasets (A/B test, messy gauntlet, seasonal demand) are created by seeded scripts; the manifest's source URL points to the script path.
- **Online retail is sampled by customer**, not by row, so customer-level analyses (RFM, retention) stay valid in the subset.
- **Project packs are tested on fixtures.** Pack tests run on small committed fixtures in `tests/fixtures`, so they pass offline; the full data come from `fetch_data` scripts the user runs. The reference solution in `.solution/` is laid over the template during validation and excluded from the zip.
- **testthat installed locally** for R pack validation (`Rscript` must be available to run `validate:content` with packs; `--no-packs` skips them).
- **Ecosystem entries are dated** (`reviewed:`) and tagged "Beyond the course".

## Planner

- **Thinking and bilingual items are reserved only if they fit.** The session generator reserves one thinking item and one translate or SQL item only when they fit in the time left, so short sessions do not overshoot their length.
- **Today's plan is stored per day** so it does not reshuffle while the learner works; regenerating is explicit.

## Testing

- **e2e seeds today's plan in IndexedDB** to get a known R and Python item instead of a random plan. The e2e suite needs network access on the first run (runtime CDNs).

## Databases track (Phase 4)

- **PGlite for the SQL sandbox.** PostgreSQL compiled to WebAssembly (PGlite 0.6, Apache-2.0; the build reports PostgreSQL 19) gives real DDL, constraints, transactions and `EXPLAIN` offline. It runs in its own Web Worker (`src/sandboxes/sql/sql.worker.ts`) and is excluded from Vite's dependency pre-bundling. Its `.wasm` and `.data` files are too large to precache, so the service worker caches them on first use (`dojo-wasm`).
- **One clone per run.** Each fixture script is loaded once into a base database, and every run works on `db.clone()` (about 270 ms, against about 1.5 s for a fresh database). Learners can drop tables or leave a transaction open without affecting the next run. Check statements (`sql_ok`, `sql_error`, verification queries) run after the learner's script on the same clone, each after a `ROLLBACK`.
- **Scripts are one implicit transaction.** PGlite's `exec` sends the script with the simple query protocol. Without an explicit `BEGIN`, the whole script is one transaction and the first error stops it. Transaction items therefore use explicit `BEGIN`, `SAVEPOINT` and `ROLLBACK`. Concurrency anomalies (lost update, write skew) are taught with concept items, because PGlite is single-session.
- **PostgreSQL first, Oracle as notes.** Items use standard SQL as PostgreSQL runs it, and carry a `dialect_note` where Oracle differs (MINUS, FETCH FIRST, no FILTER, function-based indexes).
- **Row order.** SQL results are compared as sets, unless the solution's outermost query has `ORDER BY` (detected at the top level only, ignoring subqueries and string literals).
- **One grading path.** The sandboxes implement `load`, `run`, `state` and `grade` (`src/sandboxes/types.ts`). The browser view, the Databases page and the validator all grade through these classes, so validation exercises the exact code learners hit.
- **Relational algebra uses set semantics, with an in-house evaluator.** Attributes are qualified by their source relation, so ambiguity errors can suggest a rename. Comparisons with null are unknown. Binary operators have equal precedence and associate to the left, which is simpler to explain than a precedence table; the editor hint says to use parentheses.
- **Normalization is generated, not authored.** Problems come from a seeded generator, and the seed also picks the target normal form, so every level appears. Grading accepts any correct minimal cover, BCNF decomposition or 3NF synthesis. The validator checks 1,000 seeds per preset and per item against brute-force implementations written directly from the definitions (`brute.ts`).
- **Course material is not reused.** Fixtures (bike-parts shop, football league, staff and projects, makerspace workshops, campus, cinema) are original. No lecture example, running schema or exercise is reproduced, and items cite the chapter in `sources.course`.
- **Concept items for the skills sandboxes cannot reach.** Isolation, ACID, OLTP and OLAP, scaling limits, anomalies and relational calculus are `choose` items with explanations per option.
- **Node crash workaround.** Node 24's V8 can abort rarely inside WebAssembly code GC while PGlite instances are freed (seen once in about 20 runs). The validator saves its cache every 10 jobs, so a rerun only redoes the remainder.

## Databases track (Phase 5)

- **MongoDB: mingo plus an in-house shell.** mingo (MIT) evaluates query and update operators and the aggregation stages the content uses; a relaxed JavaScript literal parser and a method-chain parser make it feel like mongosh. ObjectIds are kept as hex strings, so comparisons stay simple and results print cleanly. Unique indexes are enforced (E11000, with rollback); other indexes are metadata only, so index items are graded on `getIndexes()`, not on plans.
- **Redis: an in-house emulator.** No browser-ready emulator covered bitmaps, HyperLogLog, geo and MULTI together. Values are byte strings so bit commands and lengths match Redis. A simulated clock (`CLOCK.ADVANCE`, not a Redis command) makes expiry observable and grading deterministic. `PFCOUNT` is exact and set, `KEYS` and `SCAN` replies are sorted, so answers are reproducible. `scripts/redis-diff.ts` compares 258 commands with Redis 7.4; the only differences are these intended ones.
- **Row keys: a planner model, not an HBase.** The rowkey sandbox computes, for each target query, how many scans and how many rows a template forces, from the fixed key prefix, salt buckets and one order-preserving range component. This is the reasoning the course asks for; byte encodings, column families and block caches would add code without changing any answer.
- **MapReduce and Pregel run in Pyodide.** The frameworks (`framework.py`) are Python because learners write Python mappers and vertex programs. They run through the ordinary Python runtime in a fresh environment per run (Node Pyodide for validation). The default partitioner is CRC32 of the key's JSON, stable across runs and machines, so shuffle counts in checks are reproducible.
- **Distributed reasoning is generated with brute-force cross-checks.** Each family (quorums, hash slots, rings, HDFS, failover, CAP, shard keys) computes answers one way and `brute.ts` recomputes them from the displayed problem another way; 1,000 seeds per preset are compared in the unit tests and the validator.
- **Concept items use the `sql` language key.** Mastery is per skill and language; all database items, including choose and predict items about NoSQL, use `sql` so the databases track has one mastery lane instead of splitting across invented languages.
- **Cypher without an interpreter.** There is no reliable in-browser Neo4j, and a partial Cypher subset risked teaching wrong semantics. Cypher is taught with predict and choose items over a `PropertyGraph` drawn in the item, plus modelling items; real Cypher writing is in the Neo4j Docker pack.
- **Docker packs and validation.** Database packs ship a `docker-compose.yml` bound to 127.0.0.1 on non-default ports (MongoDB 27018, Redis 6380, Neo4j 7688), so they do not clash with local installs. Tests use separate namespaces (Mongo database `rides_test`, Redis database 1, a second `neo4j-test` container) and never touch the learner's data. `npm run validate:content` reuses a running stack or starts a throwaway one (`-p dojo-validate-<id>`, removed with its volumes), and sets `DOJO_REQUIRE_DB=1` so the tests fail instead of skipping. Without Docker it warns and lists the packs whose database tests it skipped.
- **OpenFlights is not bundled.** Airports and routes are ODbL 1.0 (contents DbCL 1.0), require attribution and share-alike, and need a separate licence for commercial use; routes stopped updating in June 2014. The flights pack downloads them through `data/fetch_data.py`, which the learner runs, and its tests use a small invented network.
- **NoSQL fixtures are synthetic.** Ride-hailing trips, shop orders, sensor readings and graphs come from a seeded script (`scripts/data/generate_nosql_fixtures.py`) or are written by hand; text inputs for MapReduce are public-domain excerpts. None reuse course examples.

## Visual design (Phase 6 pass)

- **"Training ledger" design language.** The interface is ink on cool stone and stays monochrome; colour is reserved for meaning (R, Python and SQL, mastery levels, pass and fail). The old indigo accent was the generic "AI purple" and sat close to the R blue, so the primary action is now ink (near-black in light mode, off-white in dark mode). Tokens live in `src/index.css`; no component hard-codes a colour.
- **Self-hosted fonts.** Instrument Sans (interface), Bricolage Grotesque (page titles and figures only) and JetBrains Mono (code), all OFL-1.1 from `@fontsource-variable`, bundled so the app works offline. Before this, Inter was named but never loaded, so every screen fell back to the system font.
- **Shape and labels.** Containers 10px, controls 7px, chips 5px. Section labels are sentence case instead of tracked capitals. Figures use tabular numerals; the Today and Progress stats are one ledger strip divided by rules instead of a row of identical cards.
- **Motion.** Pressed feedback on buttons and one short page entrance, both disabled under `prefers-reduced-motion`. Nothing loops.
- **Parquet in Pyodide.** `DataFrame.to_parquet` fails in Pyodide's pyarrow build ("No type extension with name arrow.py_extension_type"), while `pyarrow.parquet.write_table` and `pd.read_parquet` work. Item setups write Parquet with pyarrow directly; learners only read.
- **pandas 3 string semantics.** With pandas 3's default `str` dtype, `.str` predicates return `False` for missing values instead of propagating NA, so `t[t.col.str.contains(...)]` no longer raises. Content does not teach `na=False` as a required fix; it mentions it only as a way to state intent.

## Labs and visualization (Phase 7)

- **Pre-rendered figures.** Gallery charts, recreate targets and figures in critique, choose and interpret items are rendered once by `npm run figures:build` into `public/figures/<key>.png`. The key is a 53-bit hash of the language and the exact code (`src/lib/figure-key.ts`), so an edited figure can never show a stale image, and the script deletes images no figure uses. The app shows the image and runs the code only when no image exists; in the gallery that live render waits for a click. `validate:content` fails when a figure has no image. Figures are cached by the service worker on first view, not precached.
- **R figures in Node use ragg.** webR in Node has no canvas, so the script prints the last ggplot the code produced to a `ragg::agg_png` device at the browser canvas size (672 by 432 px). Python figures go through the normal engine (matplotlib Agg).
- **No ligatures in code.** JetBrains Mono's contextual alternates draw `<-` as an arrow and `!=` as a single glyph. Learners must see the characters they type, so ligatures are off for code, `pre`, `kbd` and the editor.
- **Local time is not a join key.** The flights lab now checks the weather key before joining: two JFK rows share 3 November 2013, 1 am (the autumn clock change). dplyr's `relationship = "many-to-one"` only fails when a row actually matches twice, so the old step passed on this sample by luck, while pandas' `validate="many_to_one"` checks the whole table and failed. The lab keeps the first reading and says why.

## Goals and planning (Phase 8)

- **The weekly review proposes, the learner decides.** `src/planner/review.ts` (pure, unit tested) reads the last seven days and what is coming, and proposes focus modules, track weights and a drill target, each with a reason in plain words. Nothing changes until the learner ticks it and saves; the review stores what was applied.
- **Focus order: exams, then class, then weak spots.** Modules of an exam in the next 21 days come first (weakest first, skipping those already above 75% mastery), then the course calendar for the planned week, then modules where at least 40% of last week's attempts (at least 3) needed help or failed. At most three, so focus means something.
- **Track weights follow milestone pressure.** For each active track, the pressure is the remaining progress per week left before a milestone's target date, relative to an even pace of 10% per week. Above 1 the weight rises (at most x1.5 per review, within 0.3 to 2.5); otherwise it drifts 30% of the way back to its default, so one hard month does not distort the plan forever. Overdue milestones are flagged, not weighted: the fix is a new date, not more pressure.
- **Drill targets you can meet.** Below half the target, the review suggests about 1.25 times what was done (at least 60 minutes); at 120% or more, it suggests +15%. An empty week suggests nothing: it is a pause, and the review says a 10 minute day is enough to restart.
- **The review plans the coming week.** From Friday on it plans next week; earlier in the week, the current one.
- **Exams get a guaranteed share of practice.** Weighting exam modules alone was diluted by the hundreds of other items (one exam item in a 30 minute session nine days out). In the 14 days before an exam that lists its modules, the session reserves 30% of new-practice minutes for them, rising to 60% on the day, and the SQL and judgement slots prefer them. Revision also covers skills already practised, so their off-frontier penalty is milder. Items say "Exam in N days (module)".
- **Semester timeline.** One row per week, from the first course week (at most eight weeks back) to the last dated thing, capped at 40 rows: course modules, exams with countdowns, deadlines, milestone target dates of active tracks with progress, and open projects on the current week.

## Projects and portfolio (Phase 9)

- **Eight packs, not six.** The six-pack target was already exceeded (Phases 3 to 5 produced eight, two with Docker databases). This phase improves the app around them rather than adding packs.
- **Projects declare `requires`.** Each project lists the tools it needs (python, uv, r, renv, quarto, docker). The validator checks the list against the pack's files in both directions (pyproject.toml means python and uv, renv-setup.R or renv.lock means renv, report.qmd means Quarto, docker-compose.yml means Docker), so the "What you need" list cannot drift from the pack.
- **Hours are a dated log.** A single total could not say when the work happened, so "project hours this week" was approximated from start dates. Each session is now logged with a date, and the weekly target and the review count hours by date. Hours entered before the log existed stay in the total, shown as "Before the log".
- **Project edits read the stored record.** Saves run in a Dexie transaction that reads the current record and applies a function of it. Spreading the last rendered copy lost quick successive changes, such as ticking several milestones in a row. Milestone toggles flip the stored value, not the checkbox's DOM state.
- **Portfolio links must be http(s) URLs.** A project cannot be finished without a valid repository URL. Invalid links are flagged inline and left out of the Portfolio and its export, which also keeps `javascript:` links out of rendered anchors.
- **Markdown export, no generated site.** The Portfolio exports `portfolio.md`, which can be pasted into a GitHub profile README, a personal site or an application form. A generated HTML site would need hosting and adds little over the Quarto reports the projects already publish.

## Statistics, ML, SQL and interviews (Phase 10)

- **Every number comes from a probe.** Check ranges and the figures quoted in explanations were computed by running the solution in Pyodide or webR before writing the item, never estimated. The system Python is not used for this because its pandas differs from Pyodide's.
- **SQL items carry an R or Python twin.** The validator compares the SQL result with `solution_r` or `solution_python`, which catches dialect surprises (NULLs in running totals, integer division, timestamp versus date). Where the twins differ for a real reason, the item explains it rather than hiding it.
- **`dialect_note` stays on database items.** D10 items mention Oracle and PostgreSQL differences in the explanation instead of adding the field to the general item schema.
- **Interview items are a flag, not a module.** `interview: true` marks recall-under-pressure and judgement items across modules; T8 holds the case, SQL, pandas, statistics and ML questions that only make sense as interview practice. Explain items are self-graded against key points.
- **R trees and forests stay conceptual.** rpart and ranger are not in the package matrix, so tree and ensemble items in R are choose items; the coding versions are in Python.
- **Labs report honest null results.** The Lomé lab ends with "ten years cannot show the trend", because that is what the data say. The teaching point is the autocorrelated daily data and the right unit of analysis (the year), not a headline number.
- **Translate items for SQL thinking.** The grader translates between R and Python only, so `sql.translate` is practised with R and Python translations of SQL window patterns (rank per group, running totals) whose prompts name the SQL equivalent.

## Remaining modules (Phase 11)

- **tzdata in Pyodide.** Time-zone aware pandas code needs the `tzdata` package in Pyodide (zoneinfo has no system database there). It is in the package matrix and declared by every item that localises or converts time zones.
- **No `DataFrame.to_parquet` in the browser.** pandas' Parquet writer fails in Pyodide (pyarrow's extension type registration); items write through `pq.write_table(pa.Table.from_pandas(df, preserve_index=False), path)` and read with `pd.read_parquet`. In R, arrow is unavailable, so Parquet goes through DuckDB (`COPY ... TO ... (FORMAT parquet)`, `read_parquet()`).
- **polars without threads.** Pyodide cannot spawn threads, and polars' CSV reader (on files beyond a few hundred rows) and its lazy engine need a thread pool; after the first failure polars is poisoned for the session. Browser items load data with pandas and convert with `pl.from_pandas`, use only in-memory eager operations, and teach `scan_csv` and lazy plans through choose items and explanations. Prompts tell learners to reset the Python runtime if they hit a thread error.
- **webR is 32-bit.** Pointers are 4 bytes in webR, so memory comparisons that hold on a 64-bit desktop (a factor half the size of a character vector) do not hold in the browser. Memory items measure, rather than predict, sizes.
- **Shiny in webR tests.** `shiny::testServer()` runs in webR, but dplyr verbs inside a reactive overflow the WebAssembly stack there ("evaluation nested too deeply"). Shiny server items use base R subsetting inside reactives and say why in the prompt.
- **Phone numbers masked in the bundled SMS data.** Some ham messages contain personal phone numbers. `scripts/data/sms_spam.py` replaces every run of 5 or more digits with `<NUM>` in both classes, so no contact details are redistributed and "contains a long number" stays a fair feature. The SMS pack's test fixture is a sample of the masked file; the pack's `fetch_data.py` downloads the original from UCI on the learner's machine.
- **A product network instead of Les Misérables.** The plan used the character graph shipped in networkx, but the lab schema requires a bundled dataset, and a co-purchase network of the online shop's 60 best sellers answers a real business question (collections and "customers also bought"). It also lets the lab teach lift, which separates affinity from popularity.
- **The station log shift is a fixed 5 hours.** The messy gauntlet's station log mixes UTC rows (marked Z) with local rows from a station that does not observe daylight saving, so the conversion is a constant offset. Real logs need a time zone database; the lab says so.
- **Six new packs, data fetched by the learner.** SMS Spam Collection (UCI 228), ElectricityLoadDiagrams20112014 (UCI 321), Online Retail II (UCI 502) and Adult (UCI 2) are CC BY 4.0; OpenFlights is ODbL 1.0 (attribution, share-alike for derived databases); Natural Earth is public domain; WDI is CC BY 4.0. Sources and licences were checked on the official pages. Packs download the full data with `fetch_data`; their tests run on small fixtures: samples of bundled CC BY data, or simulated files in the source format (electricity, Adult) where a real sample would add size without teaching more.
- **sf and Shiny are optional in the R maps pack.** sf needs GDAL, GEOS and PROJ system libraries. The indicator functions are plain dplyr and always tested; the map test uses `skip_if_not_installed("sf")`, and the Shiny app is only parsed. The build machine has no GDAL, so the map test was skipped in validation; it runs on learner machines with sf.

## PWA and completion (Phase 12)

- **F1 Workflow is taught with judgement items.** Git, environments and Quarto run on the learner's machine, not in the browser, so F1 uses choose and explain items, plus small runnable items where the idea fits in a runtime (`pathlib` paths, finding defaults with `formals()` and `inspect.signature()`, a debugging fix). The real practice happens in the project packs.
- **Offline is verified on a static server.** The service worker's isolation headers were checked against a server that sends none, because Vite's preview sets them itself and would hide a broken fallback.

## Memory and publishing

- **New cards enter the daily plan.** Previously only the Cards page started new cards, so learners who used Today alone never began most of the deck. The plan now starts `newCardsPerDay` new cards (default 5, in Settings): own cards first, then cards on skills already started, then curriculum order, only on active tracks.
- **Reviews use a different exercise on the same skill.** When a due exercise was solved last time, the review uses another exercise with the same language, kind of work and main skill, not attempted in 14 days, so the review tests the skill and not the memory of one answer. When it failed last time, the same exercise comes back. The stand-in's result moves the schedule of the exercise that was due; the stand-in gets no schedule of its own, so the review load does not grow.
- **Own cards.** Learners write cards from exercise feedback (prefilled with the failed check or the key idea, to be rewritten), from projects ("What you learned"), or from scratch. Finishing a lab adds its judgement questions and the learner's conclusion next to the model one. Own cards are reviewed like the deck but do not count toward mastery: they are self-written and self-rated.
- **Unfinished practice is carried over; reviews catch up on request.** Practice items from the last plan (up to three days old) that were neither done nor attempted come back first the next day. Reviews stay capped at 40% of a session so new learning continues, but when due reviews exceed twice that room, Today offers a catch-up session that gives the whole session to reviews, most overdue first.
- **Publishing.** Code is MIT, original content CC BY 4.0, data under its own licences. Personal details were removed from the tutor prompt and CLAUDE.md; course names and chapter titles stay as module mappings. `predev` and `prebuild` build the project packs, so a fresh clone works with `npm install && npm run dev`. The e2e server passes `--bypass-lock` so it can run on its own port next to a developer's dev server.

## Focus weeks instead of a course calendar

- The "course calendar" is renamed "Focus weeks" in the UI and docs, and described as optional. The app is for independent learners too: by default the planner follows goals, reviews and progress only. A learner who follows a course can still fill a week from a course topic (the MADS lectures stay as optional presets in `content/curriculum.yaml`, which forkers can replace). The stored setting keeps its internal name `courseCalendar` so existing progress and backups load unchanged.

## Desktop launcher

- `npm run desktop:install` adds a freedesktop entry that runs `scripts/desktop/launch.sh`: it serves the production build with `vite preview` on port 4173 (rebuilding when sources are newer) and opens a Chromium `--app` window. It uses its own port so learning progress (IndexedDB is per origin) is not mixed with development on 5173, and so the production service worker never controls the dev server's origin. Desktop launchers do not read shell profiles, so the script loads nvm when node is not on the PATH. Linux only for now; on macOS and Windows, install the app from the browser (PWA install) while `npm run preview` runs.

## Plans that follow the learner's level

- Measured on the real content, a new learner's plan had 25 of 25 entries outside their reach: only 8 of 300 skills have no prerequisites, so the off-frontier weight (0.15 per item) still won by sheer number (about 1,100 items). The planner now plans only items whose skills are all on the frontier or already started (exam and focus modules excepted, as explicit choices), including new cards, the warm-up and the SQL and judgement slots.
- New practice comes from at most two day modules: frontier modules with skills not yet practiced, ranked by goal-track weight, explicit choices and curriculum order. The best one is taken deterministically so the learner continues it from day to day; the second is drawn by weight for variety. About a fifth of new-practice minutes consolidates started skills from other modules.
- A starting point (modules the learner already knows, asked on first launch and in Settings) counts those skills as Practiced for planning only; any attempt overrides it, so a failure on a "known" skill brings it back. Progress and mastery views still show only what attempts prove.
- The desktop launcher now rebuilds and restarts its server when sources changed: the preview server lists files once at start, so a rebuild alone would leave it serving stale assets.
