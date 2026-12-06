"""A small Pregel (bulk synchronous parallel) simulator for teaching (DataDojo).

The learner defines compute(vertex, messages, superstep), and optionally combiner(a, b) and
AGGREGATORS = {"name": "sum" | "min" | "max" | "or" | "and"}.

In superstep 0 every vertex is active. A vertex that votes to halt sleeps until a message arrives.
Messages sent in superstep s are delivered in superstep s + 1. The run ends when every vertex has halted and
no message is in flight, or after max_supersteps. Vertices are spread over workers by id; messages between
workers count as network messages, and a combiner merges messages per (worker, target) before sending.
"""

import json
import math
import traceback
import zlib

_AGG = {
    "sum": (lambda a, b: a + b, 0),
    "min": (min, math.inf),
    "max": (max, -math.inf),
    "or": (lambda a, b: bool(a or b), False),
    "and": (lambda a, b: bool(a and b), True),
}


class PregelError(Exception):
    pass


def _user_line(tb):
    frames = [f for f in traceback.extract_tb(tb) if f.filename == "<your code>"]
    return f" (line {frames[-1].lineno} of your code)" if frames else ""


def _clean(x):
    if isinstance(x, float):
        if x != x:
            return None
        if math.isinf(x):
            return "inf" if x > 0 else "-inf"
        return round(x, 12)
    if isinstance(x, (list, tuple)):
        return [_clean(i) for i in x]
    if isinstance(x, (set, frozenset)):
        return sorted(_clean(i) for i in x)
    if isinstance(x, dict):
        return {str(k): _clean(v) for k, v in x.items()}
    return x


class Vertex:
    """What compute() sees. Edges are (target, weight) pairs; value is free to read and write."""

    __slots__ = ("id", "value", "edges", "_job", "_halted")

    def __init__(self, vid, value, edges, job):
        self.id = vid
        self.value = value
        self.edges = edges
        self._job = job
        self._halted = False

    @property
    def out_degree(self):
        return len(self.edges)

    @property
    def num_vertices(self):
        return len(self._job.vertices)

    def send_message(self, target, message):
        if target not in self._job.vertices:
            raise PregelError(f"vertex {self.id!r} sent a message to {target!r}, which is not a vertex.")
        self._job.outbox.append((self.id, target, message))

    def send_to_neighbors(self, message):
        for t, _w in self.edges:
            self.send_message(t, message)

    def vote_to_halt(self):
        self._halted = True

    def aggregate(self, name, value):
        if name not in self._job.aggregators:
            raise PregelError(f"aggregator {name!r} is not declared; add it to AGGREGATORS.")
        op, _ = _AGG[self._job.aggregators[name]]
        cur = self._job.agg_next.get(name)
        self._job.agg_next[name] = value if cur is None else op(cur, value)

    def get_aggregate(self, name):
        """The value aggregated in the previous superstep (None in superstep 0)."""
        return self._job.agg_prev.get(name)

    def __repr__(self):
        return f"Vertex({self.id!r}, value={self.value!r})"


class Job:
    def __init__(self, ns, graph, workers=2, max_supersteps=60):
        self.compute = ns.get("compute")
        if not callable(self.compute):
            raise PregelError("Define a function compute(vertex, messages, superstep).")
        self.combiner = ns.get("combiner") if callable(ns.get("combiner")) else None
        self.aggregators = dict(ns.get("AGGREGATORS") or {})
        for name, kind in self.aggregators.items():
            if kind not in _AGG:
                raise PregelError(f"aggregator {name!r} has unknown kind {kind!r}; use one of {', '.join(_AGG)}.")
        self.workers = workers
        self.max_supersteps = max_supersteps
        directed = graph.get("directed", True)
        values = graph.get("values", {})
        ids = list(graph["vertices"])
        edges = {v: [] for v in ids}
        for e in graph["edges"]:
            s, t = e[0], e[1]
            w = e[2] if len(e) > 2 else 1
            edges[s].append((t, w))
            if not directed:
                edges[t].append((s, w))
        # JSON object keys are strings, so look up integer ids by their text too.
        self.vertices = {v: Vertex(v, values.get(v, values.get(str(v))), edges[v], self) for v in ids}
        self.outbox = []
        self.agg_prev = {}
        self.agg_next = {}

    def worker_of(self, vid):
        return zlib.crc32(str(vid).encode()) % self.workers

    def run(self):
        inbox = {v: [] for v in self.vertices}
        steps = []
        totals = {"messages_sent": 0, "messages_delivered": 0, "network_messages": 0, "compute_calls": 0}
        superstep = 0
        while True:
            active = [v for v in self.vertices.values() if not v._halted or inbox[v.id]]
            if not active:
                break
            if superstep >= self.max_supersteps:
                raise PregelError(
                    f"no convergence after {self.max_supersteps} supersteps: {len(active)} vertices still active. "
                    "Does every vertex vote_to_halt() once it has nothing new to say?"
                )
            self.outbox = []
            self.agg_next = {}
            for v in active:
                v._halted = False
                msgs = inbox[v.id]
                try:
                    self.compute(v, list(msgs), superstep)
                except PregelError:
                    raise
                except Exception as e:  # noqa: BLE001 - shown to the learner
                    raise PregelError(f"compute raised {type(e).__name__}: {e}{_user_line(e.__traceback__)} at vertex {v.id!r}, superstep {superstep}.") from None
            totals["compute_calls"] += len(active)
            sent = len(self.outbox)
            # Group by (source worker, target); the combiner merges each group before it leaves the worker.
            groups = {}
            for src, tgt, msg in self.outbox:
                groups.setdefault((self.worker_of(src), tgt), []).append(msg)
            nxt = {v: [] for v in self.vertices}
            network = 0
            for (w, tgt), msgs in groups.items():
                if self.combiner:
                    acc = msgs[0]
                    for m in msgs[1:]:
                        try:
                            acc = self.combiner(acc, m)
                        except Exception as e:  # noqa: BLE001
                            raise PregelError(f"combiner raised {type(e).__name__}: {e}{_user_line(e.__traceback__)}.") from None
                    msgs = [acc]
                nxt[tgt].extend(msgs)
                if w != self.worker_of(tgt):
                    network += len(msgs)
            delivered = sum(len(m) for m in nxt.values())
            totals["messages_sent"] += sent
            totals["messages_delivered"] += delivered
            totals["network_messages"] += network
            for name, kind in self.aggregators.items():
                if name not in self.agg_next:
                    self.agg_next[name] = None
            self.agg_prev = dict(self.agg_next)
            steps.append(
                {
                    "superstep": superstep,
                    "active": len(active),
                    "sent": sent,
                    "delivered": delivered,
                    "network": network,
                    "halted": sum(1 for v in self.vertices.values() if v._halted),
                    "values": {str(k): _clean(v.value) for k, v in self.vertices.items()} if len(self.vertices) <= 40 else None,
                    "aggregates": {k: _clean(v) for k, v in self.agg_prev.items()},
                }
            )
            inbox = nxt
            superstep += 1
        return {
            "values": {str(k): _clean(v.value) for k, v in self.vertices.items()},
            "supersteps": superstep,
            "steps": steps,
            "totals": totals,
            "workers": {str(k): self.worker_of(k) for k in self.vertices},
        }


def main(user_code, graph):
    ns = {"__name__": "__dojo_pregel__", "math": math, "inf": math.inf}
    try:
        exec(compile(user_code, "<your code>", "exec"), ns)
        job = Job(ns, graph, graph.get("workers", 2), graph.get("max_supersteps", 60))
        result = {"ok": True, **job.run()}
    except PregelError as e:
        result = {"ok": False, "error": str(e)}
    except SyntaxError as e:
        result = {"ok": False, "error": f"SyntaxError: {e.msg} (line {e.lineno} of your code)"}
    except Exception as e:  # noqa: BLE001
        result = {"ok": False, "error": f"{type(e).__name__}: {e}{_user_line(e.__traceback__)}"}
    print("\n__DOJO_RESULT__" + json.dumps(result, default=str))
