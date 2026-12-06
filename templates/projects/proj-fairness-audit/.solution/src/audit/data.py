from __future__ import annotations

from pathlib import Path

import pandas as pd

COLUMNS = ["age", "workclass", "fnlwgt", "education", "education_num", "marital_status", "occupation",
           "relationship", "race", "sex", "capital_gain", "capital_loss", "hours_per_week", "native_country",
           "income"]


def load_adult(path: str | Path) -> pd.DataFrame:
    df = pd.read_csv(path, header=None, names=COLUMNS, skipinitialspace=True, na_values="?", comment="|")
    df = df.dropna(subset=["income"])
    df["income"] = df["income"].str.rstrip(".")
    df["y"] = (df["income"] == ">50K").astype(int)
    return df.reset_index(drop=True)
