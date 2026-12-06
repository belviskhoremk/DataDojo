# A validated retail data pipeline

**Use case:** online retail (DataDojo use case `online-retail`). **Tracks:** B, D.
**Estimated time:** 10 to 14 hours.

## Context

The online gift shop's analyst rebuilds monthly KPIs by hand from a one-million-row Excel export, and the
numbers never match finance's. The shop owner asks for a pipeline that turns the raw export into clean,
typed, validated data and the same KPIs every time, in seconds. You will build it with Parquet, polars
(lazy) and DuckDB, with validation that stops the pipeline when the data are wrong.

## Questions

1. Which types must be fixed on ingestion (invoice codes like `C489449`, stock codes like `85123A`)?
2. What exactly is a "sale"? Which rows are cancellations, fees, postage or duplicates?
3. Which invariants must hold after cleaning, and how does the pipeline react when they fail?
4. How do monthly revenue, orders, customers and average order value evolve, and how fast is the
   pipeline compared with the Excel route?

## Data

`data/fetch_data.py` downloads Online Retail II (UCI Machine Learning Repository, CC BY 4.0; Chen, 2012,
https://doi.org/10.24432/C5CG6D) and writes both yearly sheets to `data/raw/online_retail_ii.csv`. The tests
use a sample of about 8,000 rows in `tests/fixtures/`.

```bash
uv sync
uv run python data/fetch_data.py
uv run pytest
uv run python -m retailpipe.pipeline   # writes data/parquet/
quarto render report.qmd
```

## What to implement

- `src/retailpipe/ingest.py`: `csv_to_parquet` with an explicit schema.
- `src/retailpipe/clean.py`: `clean_sales` as a lazy polars query.
- `src/retailpipe/validate.py`: `check_sales`, returning readable problems.
- `src/retailpipe/kpis.py`: `monthly_kpis`, one DuckDB SQL query on Parquet.
- `src/retailpipe/pipeline.py`: `run`, which fails loudly when validation fails.

## Deliverables

- All tests pass; `data/parquet/clean.parquet` and `monthly_kpis.csv` from one command.
- `report.qmd` rendered: a data-quality section (rows removed at each rule, with counts), the KPI trend
  with a finding as title, and timings of the pipeline.

## Milestones

1. Ingest: typed Parquet, file sizes and read times compared with CSV.
2. Clean: rules, with a count of rows removed by each.
3. Validate: checks and a deliberately broken input that makes the pipeline fail.
4. KPIs and report.

## Rubric

Correctness (definitions stated and reconciled with a hand computation), code quality (tests, lazy queries,
one command), figures (KPI trend with a finding as title), reasoning (why each rule exists), written conclusion
(what the owner can now trust).

## Beyond the course

Partition the Parquet output by month, add a data contract with pandera, or schedule the pipeline and alert
on validation failures.
