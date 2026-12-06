# Distributed systems trainer

Seeded problem generators with computed answers (`generators.ts`), in seven families: quorum consistency (N, R,
W), Redis Cluster hash slots and hash tags, consistent hashing with preference lists, HDFS block counts and raw
storage with rack-aware placement, write concern and failover outcomes, CAP and PACELC classification, and shard
key quality (cardinality, frequency, monotonic growth).

Every answer is recomputed by an independent brute force (`brute.ts`) that works from the problem as displayed:
enumerating quorum subsets, a table-driven CRC16, walking the ring one position at a time, simulating HDFS block by
block, trying every election candidate, and simulating inserts for shard keys. `distSelfCheck` runs 1,000 seeds
per preset in the unit tests and in `npm run validate:content`.

Answers are graded leniently (`index.ts`): numbers may carry units, yes and no are accepted for booleans, lists
are compared as sets unless their order matters.

Not modelled: network timing, clocks, gossip, anti-entropy and read repair, vector clocks, consensus protocols
step by step.
