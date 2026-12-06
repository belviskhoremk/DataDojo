# Pregel sandbox

A bulk synchronous parallel simulator in Python (`framework.py`), run in Pyodide in the browser and in Node for
validation. The learner defines `compute(vertex, messages, superstep)` and optionally `combiner(a, b)` and
`AGGREGATORS = {"name": "sum" | "min" | "max" | "or" | "and"}`.

A vertex has `id`, `value`, `edges` ((target, weight) pairs), `out_degree`, `num_vertices`, and the methods
`send_message`, `send_to_neighbors`, `vote_to_halt`, `aggregate` and `get_aggregate`. Every vertex runs in
superstep 0; a halted vertex wakes when a message arrives; messages sent in superstep s are delivered in s + 1.
The job ends when every vertex has halted and no message is in flight, or fails after `max_supersteps` (default 60)
with a hint about halting. Vertices are spread over workers by a hash of their id; the combiner merges messages per
(source worker, target), and messages between workers are counted as network traffic. Each superstep records the
active, sent, delivered and network message counts, the halted vertices, the values (up to 40 vertices) and the
aggregates.

Graph fixtures are JSON: `directed`, `vertices`, `edges` (`[source, target, weight?]`), optional `values`,
`workers`, `max_supersteps`, `description` and layout `positions`.

Grading: `pregel_result` (final values), `pregel_supersteps_max`, `pregel_messages_max` (delivered messages).

Not modelled: graph mutation (adding or removing vertices and edges), checkpoints and failure recovery, master
compute, real parallelism.
