# Day-ahead bike demand forecast

**Use case:** bike sharing demand and the weather (DataDojo use case `bike-sharing-weather`).
**Tracks:** B (job-ready data scientist), D (builder and founder). **Estimated time:** 10 to 14 hours.

## Context

The operations manager of a bike-sharing system decides every evening how many bikes the night shift
should redistribute for the next day. Today they use "same as yesterday". Your job is to build a day-ahead
forecast of total daily rentals that is honestly evaluated, beats simple baselines, and comes with a
short report the manager can act on.

## Questions

1. How do rentals vary with season, weekday, weather and the growth of the system?
2. How good are naive forecasts ("same as yesterday", "same as a week ago")?
3. Can a model using only information available the evening before do better, and by how much?
4. How large are the errors, when do they happen, and what should the manager do with that?

## Data

`data/fetch_data.py` downloads the UCI Bike Sharing dataset (Fanaee-T and Gama, 2013, CC BY 4.0) into
`data/raw/`. Run it once:

```bash
uv run python data/fetch_data.py
```

The tests use a copy of `day.csv` in `tests/fixtures/raw/` so they run offline.

## Deliverables

- `src/bikecast/`: the functions described below, implemented and documented.
- `outputs/metrics.json`, `outputs/predictions.csv` and `outputs/figures/forecast.png`, produced by
  `uv run python -m bikecast.pipeline`.
- `report.qmd` rendered to HTML: findings, method, evaluation, limits, recommendation.
- All tests passing: `uv run pytest`.

## What to implement

| Module | Function | Contract |
|---|---|---|
| `data.py` | `load_daily(path)` | Read `day.csv`, parse `dteday` as datetime, add `temp_c = temp * 41`, sort by date. |
| `features.py` | `make_features(df)` | Add `lag1`, `lag7` (rentals 1 and 7 days before) and `roll7` (mean of the 7 previous days, excluding the current day). Drop rows where these are missing. Never use same-day `casual`, `registered` or `cnt` as a feature. |
| `split.py` | `time_split(df, test_start)` | Train on dates before `test_start`, test on the rest. No shuffling. |
| `models.py` | `FEATURES`, `fit_model(train)`, `naive_forecast(test, lag)` | A scikit-learn Pipeline (scaling inside), and the naive baseline that predicts `lag1` or `lag7`. |
| `pipeline.py` | `run(raw_dir, out_dir, test_start="2012-07-01")` | Load, featurise, split, fit, evaluate MAE for the model and both baselines, write the outputs. |

## Milestones

1. **Data and baselines** (2 to 3 h): fetch, load, explore, compute both naive baselines on the test period.
2. **Features without leakage** (2 to 3 h): lags and rolling means computed from the past only; tests pass.
3. **Model and evaluation** (3 to 4 h): pipeline, time-based split, MAE versus baselines, error analysis by month and weather.
4. **Report** (2 to 4 h): render `report.qmd`; a title that states the finding on each figure; a recommendation.

## Rubric

| Criterion | Excellent | Adequate |
|---|---|---|
| Correctness | Time-based evaluation, no leakage, metrics reproducible from a clean checkout. | Evaluation is sound but some steps are manual. |
| Code quality | Small tested functions, clear names, pipeline runs end to end with one command. | Works, but logic lives in the report or a notebook. |
| Figures | Few, honest figures whose titles state the finding; forecast versus actual with error bands. | Readable figures with descriptive titles. |
| Reasoning | Explains why the model beats the baselines, where it fails, and what drives errors. | Reports metrics with little interpretation. |
| Conclusion | Clear recommendation for the manager in plain language, with the expected error range. | Summarises results without a recommendation. |

## Beyond the brief

Hourly forecasts from `hour.csv`, prediction intervals (quantile regression or conformal), or a comparison
with gradient boosting.
