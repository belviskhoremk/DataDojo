"""Shared helpers for dataset scripts. Each script writes public/data/<name>/ and a meta.json
that scripts/data-build.ts merges into public/data/manifest.json and public/data/README.md."""
from __future__ import annotations

import datetime as dt
import io
import json
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "public" / "data"
CACHE = ROOT / ".cache" / "data"
MAX_FILE = 5 * 1024 * 1024
MAX_DATASET = 20 * 1024 * 1024
UA = {"User-Agent": "datadojo-data-pipeline/0.1"}


def fetch(url: str, name: str) -> bytes:
    """Download once into .cache/data so reruns are offline and reproducible."""
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / name
    if not path.exists():
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=120) as r:
            path.write_bytes(r.read())
    return path.read_bytes()


def fetch_json(url: str, name: str):
    return json.loads(fetch(url, name).decode("utf-8"))


def _type(s: pd.Series) -> str:
    if pd.api.types.is_bool_dtype(s):
        return "logical"
    if pd.api.types.is_integer_dtype(s):
        return "integer"
    if pd.api.types.is_float_dtype(s):
        return "double"
    if pd.api.types.is_datetime64_any_dtype(s):
        return "datetime"
    return "character"


def write_dataset(name: str, tables: dict[str, pd.DataFrame], meta: dict) -> None:
    out = DATA / name
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.csv"):
        old.unlink()
    files = []
    for fname, df in tables.items():
        path = out / fname
        df.to_csv(path, index=False, lineterminator="\n")
        size = path.stat().st_size
        if size > MAX_FILE:
            raise SystemExit(f"{name}/{fname} is {size/1e6:.1f} MB, over the 5 MB target")
        files.append({
            "path": fname,
            "rows": int(len(df)),
            "columns": [{"name": str(c), "type": _type(df[c])} for c in df.columns],
            "bytes": int(size),
        })
    total = sum(f["bytes"] for f in files)
    if total > MAX_DATASET:
        raise SystemExit(f"{name} is {total/1e6:.1f} MB, over 20 MB")
    entry = {
        "name": name,
        "retrieved": meta.pop("retrieved", dt.date.today().isoformat()),
        "synthetic": False,
        "bundled": True,
        "full_local_only": False,
        **meta,
        "files": files,
    }
    (out / "meta.json").write_text(json.dumps(entry, indent=2, ensure_ascii=False) + "\n")
    print(f"{name}: {len(files)} files, {total/1e6:.2f} MB")
