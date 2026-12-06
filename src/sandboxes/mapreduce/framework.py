"""A small MapReduce simulator for teaching (DataDojo).

The learner defines mapper(key, value) and reducer(key, values), and optionally combiner(key, values) and
partitioner(key, num_reducers). Each yields (key, value) pairs (or returns a list of them).
The simulator splits the input, runs map tasks, combines, partitions, shuffles and sorts, runs reduce tasks,
and records every stage so the UI can show it. Keys and values must be JSON-serializable.
"""

import json
import traceback
import zlib

_MAX_SAMPLE = 40


class JobError(Exception):
    pass


def _pairs(fn_name, result, where):
    if result is None:
        return []
    try:
        items = list(result)
    except TypeError:
        raise JobError(f"{fn_name} must yield (key, value) pairs or return a list of them; it returned {type(result).__name__} in {where}.")
    out = []
    for item in items:
        if not isinstance(item, (tuple, list)) or len(item) != 2:
            raise JobError(f"{fn_name} must yield (key, value) pairs; it produced {item!r} in {where}.")
        k, v = item
        if isinstance(k, list):
            k = tuple(k)
        out.append((k, v))
    return out


def _jsonable(x):
    if isinstance(x, tuple):
        return [_jsonable(i) for i in x]
    if isinstance(x, list):
        return [_jsonable(i) for i in x]
    if isinstance(x, dict):
        return {str(k): _jsonable(v) for k, v in x.items()}
    if isinstance(x, float) and x != x:
        return None
    return x


def default_partitioner(key, num_reducers):
    """Like Hadoop's HashPartitioner, but with a hash that is the same in every run (CRC32 of the key's JSON)."""
    return zlib.crc32(json.dumps(_jsonable(key), sort_keys=True).encode()) % num_reducers


def _size(k, v):
    return len(json.dumps([_jsonable(k), _jsonable(v)], default=str))


def _user_frames(tb):
    frames = [f for f in traceback.extract_tb(tb) if f.filename == "<your code>"]
    return f" (line {frames[-1].lineno} of your code)" if frames else ""


def run_job(ns, records, splits=3, reducers=2, fail_task=None, slow_task=None):
    mapper = ns.get("mapper")
    reducer = ns.get("reducer")
    combiner = ns.get("combiner")
    partitioner = ns.get("partitioner") or default_partitioner
    if not callable(mapper):
        raise JobError("Define a function mapper(key, value).")
    if not callable(reducer):
        raise JobError("Define a function reducer(key, values).")
    splits = max(1, min(splits, len(records) or 1))
    trace = {"splits": [], "partitions": [], "log": [], "counters": {}}
    counters = {
        "map_input_records": 0,
        "map_output_records": 0,
        "combine_input_records": 0,
        "combine_output_records": 0,
        "shuffled_records": 0,
        "shuffled_bytes": 0,
        "reduce_input_groups": 0,
        "reduce_input_records": 0,
        "reduce_output_records": 0,
        "task_attempts": 0,
    }

    def call(fn_name, fn, *args, where):
        try:
            return _pairs(fn_name, fn(*args), where)
        except JobError:
            raise
        except Exception as e:  # noqa: BLE001 - shown to the learner
            raise JobError(f"{fn_name} raised {type(e).__name__}: {e}{_user_frames(e.__traceback__)} in {where}.") from None

    # ---- map phase ----
    per = -(-len(records) // splits)
    buckets = [[] for _ in range(reducers)]
    for s in range(splits):
        chunk = records[s * per : (s + 1) * per]
        task = f"map-{s}"
        attempts = 1
        if fail_task == task:
            trace["log"].append(f"{task}: attempt 1 failed on node-{s} (simulated crash); the scheduler reruns the task on another node from the same input split.")
            attempts = 2
        if slow_task == task:
            trace["log"].append(f"{task}: running slowly on node-{s}; a backup copy starts on another node, the first to finish wins and the other is killed. Its output is used once.")
            attempts = 2
        counters["task_attempts"] += attempts
        out = []
        for k, v in chunk:
            counters["map_input_records"] += 1
            out.extend(call("mapper", mapper, k, v, where=f"{task}, input record {k!r}"))
        counters["map_output_records"] += len(out)
        if fail_task == task:
            # The rerun must produce the same output: map tasks must be deterministic.
            again = []
            for k, v in chunk:
                again.extend(call("mapper", mapper, k, v, where=f"{task} (rerun)"))
            if [(_jsonable(a), _jsonable(b)) for a, b in again] != [(_jsonable(a), _jsonable(b)) for a, b in out]:
                trace["log"].append(f"{task}: the rerun produced different output; a mapper must give the same output for the same input.")
        combined = out
        if callable(combiner):
            groups = {}
            for k, v in out:
                groups.setdefault(json.dumps(_jsonable(k), sort_keys=True), (k, []))[1].append(v)
            combined = []
            counters["combine_input_records"] += len(out)
            for _, (k, vs) in sorted(groups.items()):
                combined.extend(call("combiner", combiner, k, iter(vs), where=f"{task}, key {k!r}"))
            counters["combine_output_records"] += len(combined)
        parts = [0] * reducers
        for k, v in combined:
            try:
                p = partitioner(k, reducers)
            except Exception as e:  # noqa: BLE001
                raise JobError(f"partitioner raised {type(e).__name__}: {e}{_user_frames(e.__traceback__)} for key {k!r}.") from None
            if not isinstance(p, int) or not 0 <= p < reducers:
                raise JobError(f"partitioner must return an int from 0 to {reducers - 1}; it returned {p!r} for key {k!r}.")
            buckets[p].append((k, v))
            parts[p] += 1
            counters["shuffled_records"] += 1
            counters["shuffled_bytes"] += _size(k, v)
        trace["splits"].append(
            {
                "task": task,
                "input": len(chunk),
                "input_sample": [[_jsonable(k), _jsonable(v)] for k, v in chunk[:_MAX_SAMPLE]],
                "map_output": len(out),
                "map_sample": [[_jsonable(k), _jsonable(v)] for k, v in out[:_MAX_SAMPLE]],
                "combine_output": len(combined) if callable(combiner) else None,
                "combine_sample": [[_jsonable(k), _jsonable(v)] for k, v in combined[:_MAX_SAMPLE]] if callable(combiner) else None,
                "to_partition": parts,
            }
        )

    # ---- shuffle, sort, reduce ----
    output = []
    for p, items in enumerate(buckets):
        groups = {}
        for k, v in items:
            groups.setdefault(json.dumps(_jsonable(k), sort_keys=True), (k, []))[1].append(v)
        try:
            ordered = sorted(groups.values(), key=lambda kv: kv[0])
        except TypeError:
            raise JobError(f"Keys in partition {p} cannot be compared with each other for sorting (for example a str and an int). Use keys of one type.") from None
        counters["reduce_input_groups"] += len(ordered)
        counters["reduce_input_records"] += len(items)
        part_out = []
        for k, vs in ordered:
            part_out.extend(call("reducer", reducer, k, iter(vs), where=f"reduce-{p}, key {k!r}"))
        counters["reduce_output_records"] += len(part_out)
        output.append([[_jsonable(k), _jsonable(v)] for k, v in part_out])
        trace["partitions"].append(
            {
                "task": f"reduce-{p}",
                "records": len(items),
                "groups": len(ordered),
                "group_sample": [[_jsonable(k), [_jsonable(v) for v in vs][:10], len(vs)] for k, vs in ordered[:_MAX_SAMPLE]],
                "output": len(part_out),
            }
        )
    trace["counters"] = counters
    trace["output"] = output
    return trace


def main(user_code, fixture):
    ns = {"__name__": "__dojo_job__"}
    result = {"ok": False}
    try:
        exec(compile(user_code, "<your code>", "exec"), ns)
        # Text input: (line number, line) like TextInputFormat's (offset, line). Or explicit (key, value) records.
        if "records" in fixture:
            records = [(tuple(k) if isinstance(k, list) else k, v) for k, v in fixture["records"]]
        else:
            records = list(enumerate(fixture["lines"]))
        result = {"ok": True, **run_job(ns, records, fixture.get("splits", 3), fixture.get("reducers", 2), fixture.get("fail_task"), fixture.get("slow_task"))}
    except JobError as e:
        result = {"ok": False, "error": str(e)}
    except SyntaxError as e:
        result = {"ok": False, "error": f"SyntaxError: {e.msg} (line {e.lineno} of your code)"}
    except Exception as e:  # noqa: BLE001
        result = {"ok": False, "error": f"{type(e).__name__}: {e}{_user_frames(e.__traceback__)}"}
    print("\n__DOJO_RESULT__" + json.dumps(result, default=str))
