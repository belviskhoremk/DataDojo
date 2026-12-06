# Day-ahead electricity load forecast

**Use case:** electricity load (DataDojo use case `electricity-load`). **Tracks:** A, B, D.
**Estimated time:** 10 to 14 hours.

## Context

A Portuguese electricity supplier buys energy a day ahead. Every evening, the trading desk needs an hourly
forecast of tomorrow's consumption for each large client. Over-forecasting means buying energy that is
sold back at a loss; under-forecasting means buying at expensive spot prices. You will build a forecast
that is evaluated the way it will be used: made at midnight, for the next 24 hours, on days it has never
seen, and compared with a seasonal naive baseline.

## Questions

1. What do the daily and weekly cycles look like for a few clients? How different are clients?
2. What information is really available at forecast time? (Hint: not yesterday's 23:00 value.)
3. Does a simple calendar-and-lags model beat "same hour last week" over a rolling-origin backtest?
4. On which hours and days is the forecast worst, and what would the desk need to know about that?

## Data

`data/fetch_data.py` downloads ElectricityLoadDiagrams20112014 (UCI Machine Learning Repository,
CC BY 4.0; Trindade, 2015, https://doi.org/10.24432/C58C86): 370 clients, one reading every 15 minutes
in kW, from 2011 to 2014, about 680 MB unzipped. Separator `;`, decimal comma. Each timestamp marks the
END of its 15-minute interval. The tests use a small simulated file in the same format
(`tests/fixtures/LD_sample.txt`).

```bash
uv sync
uv run python data/fetch_data.py
uv run pytest
uv run python -m loadcast.pipeline    # writes outputs/
quarto render report.qmd
```

## What to implement

- `src/loadcast/data.py`: `read_load`, `to_hourly_kwh` (mind the interval-end timestamps and kW versus kWh).
- `src/loadcast/features.py`: `make_features` with lags available at midnight only (48 and 168 hours).
- `src/loadcast/evaluate.py`: `rolling_origin_days`, `mae`.
- `src/loadcast/pipeline.py`: `run`, refitting at each origin and comparing with the seasonal naive.

## Deliverables

- All tests pass; `outputs/metrics.json` and `outputs/backtest.csv` from one command.
- `report.qmd` rendered: forecast error by hour of day, a comparison with the baseline, and a
  recommendation for the trading desk.

## Milestones

1. Data: read, convert to hourly kWh, explore three clients.
2. Features: calendar and lags, with a test that no future value leaks in.
3. Backtest: rolling origin over at least 4 weeks, against the seasonal naive.
4. Report: errors by hour and weekday, holidays, recommendation.

## Rubric

Correctness (no leakage: lags available at forecast time, refit per origin), code quality (tests, one
command), figures (errors by hour with a finding as title), reasoning (where and why the forecast fails),
written conclusion (what the desk can rely on).

## Beyond the course

Add Portuguese public holidays and temperature (from a weather API in a separate fetch script), try
gradient boosting, or produce prediction intervals from the backtest residuals by hour.
