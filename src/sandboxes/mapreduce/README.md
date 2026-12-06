# MapReduce sandbox

A MapReduce simulator in Python (`framework.py`), run in Pyodide in the browser and in Node for validation. The
learner defines `mapper(key, value)` and `reducer(key, values)`, and optionally `combiner(key, values)` and
`partitioner(key, num_reducers)`; each yields `(key, value)` pairs (or returns a list of them).

The simulator splits the input into map tasks, runs the mapper, groups and runs the combiner per task, partitions
(default: CRC32 of the key's JSON modulo the number of reducers, stable across runs), shuffles and sorts by key,
and runs one reduce task per partition. It records samples of every stage and Hadoop-like counters (map input and
output records, combine input and output, shuffled records and bytes, reduce groups and records, task attempts).
A fixture can make a map task fail once (it is re-run and the outputs are compared, to catch non-deterministic
mappers) or run slowly (a backup task is launched).

Grading: `mr_output` (final output, order ignored), `mr_shuffle_max` (records crossing the network) and
`mr_total_order` (concatenated reducer outputs are sorted).

Not modelled: real parallelism and timing, HDFS, input formats other than lines or (key, value) records,
secondary sort, counters defined by the learner, memory limits and spills.
