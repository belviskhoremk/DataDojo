from __future__ import annotations

from pathlib import Path


def run(raw_path: str | Path, out_dir: str | Path, client: str = "MT_001", n_folds: int = 14) -> dict:
    """Read one client, convert to hourly kWh, build features, and backtest over `n_folds` days:
    a Pipeline (one-hot hour and dow, plus the lags, then Ridge) refitted at each origin, against the
    seasonal naive forecast `lag_168`. Write out_dir/metrics.json with `client`, `n_folds`, `mae_model`,
    `mae_snaive` and out_dir/backtest.csv (time, y, model, snaive). Return the metrics dict."""
    raise NotImplementedError("Implement run")
