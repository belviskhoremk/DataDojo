# Database sandboxes

Every sandbox implements the interface in `types.ts`:

| method | meaning |
|---|---|
| `load(fixture)` | load the data: a SQL script, JSON relations, collections or a graph, a Redis command script, or a generator setting plus seed |
| `run(input)` | run one input without grading (results, plans, query trees) |
| `state()` | what the learner can inspect: tables, relations, the generated problem |
| `grade(item, input)` | grade against the item's reference solution and checks; returns `{ name, passed, message }[]` |

The browser (`components/db/DbExerciseView.tsx`, `app/Databases.tsx`) and the content validator
(`scripts/lib/db-validate.ts`) grade through the same classes, so an item that validates grades the same way
in the app.

| folder | status |
|---|---|
| `sql/` | PostgreSQL (PGlite) in a Web Worker; Node engine for validation |
| `relalg/` | relational algebra parser and evaluator |
| `normalization/` | FD algorithms, seeded problem generator, brute-force cross-check |
| `mongo/` | mongosh-like shell over mingo: CRUD, aggregation, unique indexes |
| `redis/` | Redis emulator with a simulated clock, checked against Redis 7.4 |
| `rowkey/` | HBase-style row-key designer: scans per query, rows read, region load |
| `mapreduce/` | MapReduce simulator in Pyodide: combiners, partitioners, failures, counters |
| `pregel/` | Pregel (BSP) simulator in Pyodide: halting, combiners, aggregators, per-superstep trace |
| `distributed/` | seeded generators for quorums, hash slots, rings, HDFS, failover, CAP, shard keys, with brute-force checks |

Python sandboxes (`mapreduce`, `pregel`) run `framework.py` plus the learner's code through the Python runtime
(`python-sandbox.ts`), in a fresh environment per run.
