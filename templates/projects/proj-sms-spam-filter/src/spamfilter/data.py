from __future__ import annotations

from pathlib import Path

import pandas as pd


def load_messages(path: str | Path) -> pd.DataFrame:
    """Read the tab-separated collection (label, text) into columns `label`, `text` and `y` (1 = spam).

    The file has no header, and messages may contain quotes: read it with `quoting=csv.QUOTE_NONE`.
    """
    raise NotImplementedError("Implement load_messages")


def deduplicate(df: pd.DataFrame) -> pd.DataFrame:
    """Keep the first copy of each distinct text, with a fresh index."""
    raise NotImplementedError("Implement deduplicate")
