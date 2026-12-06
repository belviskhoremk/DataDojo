"""DataDojo Python harness.

Runs user and reference code in isolated namespaces, captures output, plots and
tables, serializes objects to canonical JSON, and extracts plot structure.
Loaded once into Pyodide (browser worker or Node validation).
"""

import ast
import base64
import contextlib
import datetime as _dt
import io
import json
import math
import os
import sys
import traceback
import types

os.environ.setdefault("MPLBACKEND", "Agg")

_ENVS = {}
_PLOT_SPECS = {}
MAX_TABLE_ROWS = 20


# --------------------------------------------------------------------------
# Environments
# --------------------------------------------------------------------------

def new_env(env_id):
    _ENVS[env_id] = {"__name__": "__main__", "__builtins__": __builtins__}
    _PLOT_SPECS[env_id] = []


def drop_env(env_id):
    _ENVS.pop(env_id, None)
    _PLOT_SPECS.pop(env_id, None)


def env_names(env_id):
    env = _ENVS[env_id]
    return json.dumps(sorted(k for k in env if not k.startswith("_") and not isinstance(env[k], types.ModuleType)))


# --------------------------------------------------------------------------
# Execution
# --------------------------------------------------------------------------

def _plt():
    if "matplotlib.pyplot" in sys.modules:
        return sys.modules["matplotlib.pyplot"]
    return None


def _table(obj):
    import pandas as pd

    if isinstance(obj, pd.Series):
        obj = obj.to_frame(name=obj.name if obj.name is not None else "value")
    df = obj
    head = df.head(MAX_TABLE_ROWS)
    show_index = not isinstance(df.index, pd.RangeIndex)
    if show_index:
        head = head.reset_index()
    rows = [[_cell(v) for v in row] for row in head.itertuples(index=False, name=None)]
    return {
        "columns": [str(c) for c in head.columns],
        "dtypes": [str(t) for t in head.dtypes],
        "rows": rows,
        "nrow": int(df.shape[0]),
        "ncol": int(df.shape[1]),
    }


def _cell(v):
    try:
        if v is None:
            return "None"
        if isinstance(v, float) and math.isnan(v):
            return "NaN"
        s = str(v)
        return s if len(s) <= 60 else s[:57] + "..."
    except Exception:  # noqa: BLE001
        return "?"


def _is_frame(x):
    mod = type(x).__module__
    return mod.startswith("pandas") and type(x).__name__ in ("DataFrame", "Series")


def run(env_id, code, want_images=True, display_last=True):
    """Execute code in the namespace env_id. Returns a JSON string."""
    env = _ENVS[env_id]
    out, err = io.StringIO(), io.StringIO()
    result = {"stdout": "", "stderr": "", "error": None, "images": [], "tables": [], "plot_specs": []}
    try:
        tree = ast.parse(code, filename="<user>", mode="exec")
    except SyntaxError as e:
        result["error"] = {"type": "SyntaxError", "message": f"{e.msg}", "line": e.lineno}
        return json.dumps(result)
    last_expr = None
    if display_last and tree.body and isinstance(tree.body[-1], ast.Expr):
        last_expr = ast.Expression(tree.body.pop().value)
    try:
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            exec(compile(tree, "<user>", "exec"), env)
            if last_expr is not None:
                value = eval(compile(last_expr, "<user>", "eval"), env)
                if value is not None:
                    if _is_frame(value):
                        result["tables"].append(_table(value))
                    elif not _is_figure_like(value):
                        print(repr(value))
    except BaseException as e:  # noqa: BLE001 - user code may raise anything
        tb = traceback.extract_tb(e.__traceback__)
        line = None
        for frame in tb:
            if frame.filename == "<user>":
                line = frame.lineno
        result["error"] = {"type": type(e).__name__, "message": str(e) or type(e).__name__, "line": line}
    result["stdout"] = out.getvalue()
    result["stderr"] = err.getvalue()
    plt = _plt()
    if plt is not None:
        for num in plt.get_fignums():
            fig = plt.figure(num)
            spec = figure_spec(fig)
            result["plot_specs"].append(spec)
            _PLOT_SPECS[env_id].append(spec)
            if want_images:
                buf = io.BytesIO()
                fig.savefig(buf, format="png", dpi=96, bbox_inches="tight")
                result["images"].append(base64.b64encode(buf.getvalue()).decode("ascii"))
        plt.close("all")
    return json.dumps(result)


def _is_figure_like(value):
    mod = type(value).__module__ or ""
    return mod.startswith("matplotlib") or mod.startswith("seaborn")


# --------------------------------------------------------------------------
# Canonical serialization
# --------------------------------------------------------------------------

def _num(v):
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return str(v)
    if math.isnan(f):
        return None
    if math.isinf(f):
        return "Inf" if f > 0 else "-Inf"
    return f


def _dtype_of_series(s):
    import pandas as pd
    from pandas.api import types as pt

    if isinstance(s.dtype, pd.CategoricalDtype):
        return "category"
    if pt.is_bool_dtype(s.dtype):
        return "bool"
    if pt.is_integer_dtype(s.dtype):
        return "int"
    if pt.is_float_dtype(s.dtype):
        return "float"
    if pt.is_datetime64_any_dtype(s.dtype):
        return "datetime"
    if pt.is_timedelta64_dtype(s.dtype):
        return "float"
    non_null = s.dropna()
    if len(non_null) and all(isinstance(v, _dt.date) and not isinstance(v, _dt.datetime) for v in non_null):
        return "date"
    if len(non_null) and all(isinstance(v, (bool,)) for v in non_null):
        return "bool"
    if len(non_null) and all(isinstance(v, (int,)) and not isinstance(v, bool) for v in non_null):
        return "int"
    if len(non_null) and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in non_null):
        return "float"
    return "str"


def _values(s, dtype):
    import pandas as pd

    out = []
    for v in s.tolist():
        if v is None or (isinstance(v, float) and math.isnan(v)) or v is pd.NA or v is pd.NaT:
            out.append(None)
        elif dtype in ("int", "float"):
            out.append(_num(v))
        elif dtype == "bool":
            out.append(bool(v))
        elif dtype == "datetime":
            ts = pd.Timestamp(v)
            if ts.tzinfo is not None:
                ts = ts.tz_convert("UTC").tz_localize(None)
            out.append(ts.strftime("%Y-%m-%dT%H:%M:%S") if (ts.hour or ts.minute or ts.second) else ts.strftime("%Y-%m-%d"))
        elif dtype == "date":
            out.append(v.isoformat())
        elif dtype == "category":
            out.append(str(v))
        else:
            try:
                if pd.isna(v):
                    out.append(None)
                    continue
            except (TypeError, ValueError):
                pass
            out.append(str(v))
    return out


def _frame(df):
    import pandas as pd

    index_cols = []
    # An unnamed single index is only row labels: dropped. Named indexes (from groupby, set_index) become columns.
    if any(n is not None for n in df.index.names):
        index_cols = [str(n) if n is not None else f"level_{i}" for i, n in enumerate(df.index.names)]
        df = df.reset_index()
        df.columns = [_colname(c) for c in df.columns]
    cols = []
    for name in df.columns:
        s = df[name]
        if isinstance(s, pd.DataFrame):  # duplicated column names
            s = s.iloc[:, 0]
        dtype = _dtype_of_series(s)
        cols.append({"name": _colname(name), "dtype": dtype, "values": _values(s, dtype)})
    return {"type": "dataframe", "nrow": int(df.shape[0]), "columns": cols, "index_cols": index_cols}


def _colname(name):
    if isinstance(name, tuple):
        return "_".join(str(p) for p in name if str(p) != "")
    return str(name)


def canon(x, depth=0):
    import numpy as np
    import pandas as pd

    if depth > 4:
        return {"type": "other", "class": type(x).__name__, "repr": repr(x)[:200]}
    if isinstance(x, pd.DataFrame):
        return _frame(x)
    if isinstance(x, pd.Series):
        if all(n is None for n in x.index.names):
            dtype = _dtype_of_series(x)
            return {"type": "vector", "dtype": dtype, "values": _values(x, dtype), "names": None}
        name = x.name if x.name is not None else "value"
        return _frame(x.to_frame(name=name))
    if isinstance(x, (pd.Index,)):
        return canon(pd.Series(x), depth + 1)
    if isinstance(x, np.ndarray):
        if x.ndim == 0:
            return canon(x.item(), depth + 1)
        if x.ndim == 1:
            s = pd.Series(x)
            dtype = _dtype_of_series(s)
            return {"type": "vector", "dtype": dtype, "values": _values(s, dtype), "names": None}
        if x.ndim == 2:
            s = pd.Series(x.ravel())
            dtype = _dtype_of_series(s)
            vals = _values(s, dtype)
            ncol = x.shape[1]
            return {"type": "matrix", "dtype": dtype, "nrow": int(x.shape[0]), "ncol": int(ncol),
                    "values": [vals[i * ncol:(i + 1) * ncol] for i in range(x.shape[0])]}
        return {"type": "other", "class": "ndarray", "repr": f"array of shape {x.shape}"}
    if x is None:
        return {"type": "scalar", "dtype": "null", "value": None}
    if isinstance(x, (bool, np.bool_)):
        return {"type": "scalar", "dtype": "bool", "value": bool(x)}
    if isinstance(x, (int, np.integer)):
        return {"type": "scalar", "dtype": "int", "value": _num(x)}
    if isinstance(x, (float, np.floating)):
        return {"type": "scalar", "dtype": "float", "value": _num(x)}
    if isinstance(x, str):
        return {"type": "scalar", "dtype": "str", "value": x}
    if isinstance(x, (_dt.datetime, pd.Timestamp)):
        return {"type": "scalar", "dtype": "datetime", "value": pd.Timestamp(x).isoformat()}
    if isinstance(x, _dt.date):
        return {"type": "scalar", "dtype": "date", "value": x.isoformat()}
    if isinstance(x, (list, tuple, set, frozenset)):
        seq = sorted(x, key=repr) if isinstance(x, (set, frozenset)) else list(x)
        if all(isinstance(v, (bool, int, float, str, np.generic)) or v is None for v in seq):
            s = pd.Series(seq, dtype=object)
            dtype = _dtype_of_series(s)
            vals = _values(s, dtype)
            return {"type": "vector", "dtype": dtype, "values": vals, "names": None,
                    "container": type(x).__name__}
        return {"type": "list", "names": None, "items": [canon(v, depth + 1) for v in seq],
                "container": type(x).__name__}
    if isinstance(x, dict):
        keys = list(x.keys())
        return {"type": "list", "names": [str(k) for k in keys], "items": [canon(x[k], depth + 1) for k in keys],
                "container": "dict"}
    return {"type": "other", "class": type(x).__name__, "repr": repr(x)[:300]}


def serialize(env_id, names_json):
    env = _ENVS[env_id]
    out = {}
    for name in json.loads(names_json):
        if name not in env:
            out[name] = {"type": "missing"}
            continue
        obj = env[name]
        try:
            c = canon(obj)
        except Exception as e:  # noqa: BLE001
            c = {"type": "other", "class": type(obj).__name__, "repr": f"could not serialize: {e}"}
        c["class"] = c.get("class") or type(obj).__name__
        c["classes"] = [cls.__name__ for cls in type(obj).__mro__]
        out[name] = c
    return json.dumps(out)


# --------------------------------------------------------------------------
# Plot structure
# --------------------------------------------------------------------------

def figure_spec(fig):
    from matplotlib.collections import LineCollection, PathCollection, PolyCollection, QuadMesh
    from matplotlib.container import BarContainer, ErrorbarContainer
    from matplotlib.patches import PathPatch, Polygon, Rectangle, Wedge

    axes = [ax for ax in fig.axes if ax.get_label() != "<colorbar>"]
    layers = []
    labels = {"title": fig._suptitle.get_text() if getattr(fig, "_suptitle", None) else ""}
    scales = {}
    for i, ax in enumerate(axes):
        in_containers = set()
        for c in ax.containers:
            if isinstance(c, BarContainer):
                layers.append({"geom": "bar", "aliases": ["col", "histogram"], "aes": {}, "axis": i})
                in_containers.update(id(p) for p in c.patches)
            elif isinstance(c, ErrorbarContainer):
                layers.append({"geom": "errorbar", "aliases": [], "aes": {}, "axis": i})
        for _line in ax.get_lines():
            layers.append({"geom": "line", "aliases": ["path", "smooth"], "aes": {}, "axis": i})
        for coll in ax.collections:
            if isinstance(coll, PathCollection):
                layers.append({"geom": "point", "aliases": ["scatter"], "aes": {}, "axis": i})
            elif isinstance(coll, QuadMesh):
                layers.append({"geom": "tile", "aliases": ["raster", "heatmap"], "aes": {}, "axis": i})
            elif isinstance(coll, LineCollection):
                layers.append({"geom": "segment", "aliases": ["refline"], "aes": {}, "axis": i})
            elif isinstance(coll, PolyCollection):
                layers.append({"geom": "area", "aliases": ["ribbon", "density", "violin"], "aes": {}, "axis": i})
        for p in ax.patches:
            if id(p) in in_containers:
                continue
            if isinstance(p, Wedge):
                layers.append({"geom": "pie", "aliases": [], "aes": {}, "axis": i})
            elif isinstance(p, PathPatch):
                layers.append({"geom": "box", "aliases": ["boxplot"], "aes": {}, "axis": i})
            elif isinstance(p, Rectangle):
                layers.append({"geom": "bar", "aliases": ["col", "histogram"], "aes": {}, "axis": i})
            elif isinstance(p, Polygon):
                layers.append({"geom": "area", "aliases": ["histogram"], "aes": {}, "axis": i})
        if ax.images:
            layers.append({"geom": "tile", "aliases": ["raster", "heatmap"], "aes": {}, "axis": i})
        if ax.texts:
            layers.append({"geom": "text", "aliases": ["label", "annotate"], "aes": {}, "axis": i})
        if i == 0 or not labels.get("title"):
            if ax.get_title():
                labels["title"] = labels.get("title") or ax.get_title()
        if i == 0:
            labels["x"] = ax.get_xlabel()
            labels["y"] = ax.get_ylabel()
            leg = ax.get_legend()
            if leg is not None and leg.get_title().get_text():
                labels["colour"] = leg.get_title().get_text()
            scales["x"] = "log10" if ax.get_xscale() == "log" else ax.get_xscale()
            scales["y"] = "log10" if ax.get_yscale() == "log" else ax.get_yscale()
    # dedupe layers per axis, keep counts
    merged = {}
    for layer in layers:
        key = (layer["geom"], layer["axis"])
        if key in merged:
            merged[key]["count"] += 1
        else:
            merged[key] = dict(layer, count=1)
    return {
        "library": "matplotlib",
        "axes": len(axes),
        "layers": list(merged.values()),
        "facets": [],
        "labels": {k: v for k, v in labels.items() if v},
        "scales": scales,
        "coord_flip": False,
    }


def plot_specs(env_id):
    return json.dumps(_PLOT_SPECS.get(env_id, []))


# --------------------------------------------------------------------------
# Custom checks and SQL
# --------------------------------------------------------------------------

def custom(user_env_id, sol_env_id, code, user_code):
    ns = {
        "user": types.SimpleNamespace(**{k: v for k, v in _ENVS[user_env_id].items() if not k.startswith("__")}),
        "sol": types.SimpleNamespace(**{k: v for k, v in _ENVS.get(sol_env_id, {}).items() if not k.startswith("__")}),
        "user_env": _ENVS[user_env_id],
        "user_code": user_code,
        "passed": False,
        "message": "",
    }
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            exec(compile(code, "<check>", "exec"), ns)
        return json.dumps({"passed": bool(ns.get("passed")), "message": str(ns.get("message") or "")})
    except Exception as e:  # noqa: BLE001
        return json.dumps({"passed": False, "message": f"Check could not run: {type(e).__name__}: {e}"})


def sql(env_id, query, tables_json):
    """Run SQL with DuckDB. Tables maps view name to CSV path. Stores the result as `result`."""
    import duckdb

    env = _ENVS[env_id]
    con = env.get("__duckdb__")
    if con is None:
        con = duckdb.connect()
        for name, path in json.loads(tables_json).items():
            con.execute(f"CREATE OR REPLACE VIEW {name} AS SELECT * FROM read_csv_auto('{path}', header=true)")
        env["__duckdb__"] = con
    try:
        df = con.execute(query).df()
    except Exception as e:  # noqa: BLE001
        msg = str(e)
        return json.dumps({"stdout": "", "stderr": "", "error": {"type": type(e).__name__, "message": msg, "line": None},
                           "images": [], "tables": [], "plot_specs": []})
    env["result"] = df
    return json.dumps({"stdout": "", "stderr": "", "error": None, "images": [], "tables": [_table(df)], "plot_specs": []})


def preview(path):
    """Data preview: head, column types and missing counts of a CSV file."""
    import pandas as pd

    df = pd.read_csv(path)
    info = [{"name": str(c), "dtype": str(df[c].dtype), "missing": int(df[c].isna().sum())} for c in df.columns]
    return json.dumps({"table": _table(df), "columns": info})
