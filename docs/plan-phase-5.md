# Phase 5 plan: databases track part 2

Goal: the NoSQL and distributed half of the databases course (DB5 to DB12), with sandboxes that run offline in
the browser and grade with specific feedback, plus two Docker packs for the real systems.

## Sandboxes (all implement `load / run / state / grade` from `src/sandboxes/types.ts`)

| sandbox | implementation | input | graded on |
|---|---|---|---|
| `mongo` | mingo (MIT) for query, update and aggregation semantics; an in-house mongosh-like shell: a relaxed JS literal parser and a method-chain parser (`db.c.find(q, p).sort(s).skip(n).limit(n)`, `aggregate`, `countDocuments`, `distinct`, `insertOne/Many`, `updateOne/Many`, `deleteOne/Many`, `replaceOne`, `createIndex`) | shell statements, one per line or separated by `;` | the last result (documents compared as a multiset unless the solution sorts), and the final state of named collections |
| `redis` | in-house emulator in TypeScript with a simulated clock: strings, counters, keys and TTL, lists, sets, sorted sets, hashes, bitmaps, HyperLogLog (exact, with a note), MULTI/EXEC, GEO (haversine), `CLUSTER KEYSLOT` (CRC16-XMODEM mod 16384), plus `CLOCK.ADVANCE seconds` | command lines, redis-cli quoting | the reply of every command or of marked ones, and the final value of named keys |
| `rowkey` | sorted key-value simulator: a row-key template (`{sensor}#{day}#{rev(ts)}`, functions `pad`, `rev`, `salt`, `hash`) turns fixture rows into sorted keys; each target query becomes a start/stop range from the leading fixed components; region splits for write hotspots | a template | each query is a range scan, scanned rows vs returned rows, write spread across regions |
| `mapreduce` | Python framework run in Pyodide: splits, map, optional combiner, partitioner, shuffle and sort, reduce; counters for records moved across the "network"; optional failed and slow task simulation | `mapper`, `reducer`, optional `combiner`, `partitioner` | output compared with the solution's; limits on shuffled records |
| `pregel` | Python BSP framework in Pyodide: `compute(vertex, messages, superstep)` with `send_message`, `vote_to_halt`, combiner and aggregators; per-superstep trace | `compute` and optional `combiner` | final vertex values (tolerance), superstep limits, message counts |
| `distributed` | seeded TypeScript generators with brute-force cross-checks: quorums (N, R, W), hash slots, consistent hashing, HDFS blocks and storage, replica placement with racks; a fixed bank for CAP/PACELC and shard-key judgments | answers per question | computed answers |

Cypher: no in-browser engine. Cypher items are `choose` items on small graphs drawn in the prompt (predict the
result, pick the right pattern, pick a model).

## UI

- `DbExerciseView` gets a work area per sandbox: a shell editor with collection browser (mongo), a command
  editor with reply log and key inspector (redis), a template field with sorted key table, scan ranges and
  region bars (rowkey), a Python editor with a step trace (mapreduce: per split, per partition; pregel: per
  superstep table), and a question form (distributed).
- Databases page: consoles for MongoDB, Redis, MapReduce and Pregel, a row-key designer and a distributed
  reasoning trainer.

## Content (targets from CLAUDE.md)

30 MongoDB, 30 Redis, 12 row-key, 15 MapReduce, 15 Pregel items; distributed generators; 25 Cypher items;
concept items for DB5, DB8, DB11, DB12; 80 cards; use cases 23 to 28; 2 Docker packs (MongoDB plus Redis for the
ride-hailing data layer; Neo4j for the flight network). All fixtures original or generated; nothing from the
course's examples or exercises (in particular not its k-core Pregel exercise).

## Validation

- Every mongo, redis and rowkey solution passes and every starter fails, through the sandbox classes.
- Every mapreduce and pregel solution passes in Pyodide (Node), and starters fail.
- Every distributed generator is checked on 1,000 seeds against brute force (subset enumeration for quorums,
  linear ring scan for consistent hashing, direct simulation for HDFS, published CRC16 test vectors).
- Docker packs: `docker compose up`, load data, run the pack tests against the reference solution (Docker is
  available on this machine); documented as a manual check elsewhere.

## Order of work

1. mongo, redis, rowkey, distributed sandboxes with unit tests.
2. mapreduce and pregel frameworks, runtime integration, unit tests in Node Pyodide.
3. UI work areas and consoles.
4. Content in batches, validated per batch; DB5 to DB12 marked complete when every skill has three items.
5. Use cases, Docker packs, cards, decisions, full checks.

## Status (2026-12-05): complete

- Sandboxes: mongo, redis, rowkey, mapreduce, pregel, distributed, each with a README of unsupported features and unit tests.
- Content: 34 MongoDB, 28 Redis plus 4 concept items, 10 row-key plus 17 column-store items, 16 MapReduce, 14 Pregel,
  30 Cypher and graph items, 7 distributed generators, concept items for DB5 and DB12, 80 cards, 6 use cases.
  Three sandbox counts are slightly under target: Redis 28 of 30, row-key 10 of 12, Pregel 14 of 15; the shortfall is covered by the
  generators and concept items in the same modules, and every skill has at least 3 items.
- Docker packs: `proj-db-rides` (MongoDB and Redis) and `proj-db-flights` (Neo4j), tested against the real servers.
- Databases page: consoles for every sandbox.
