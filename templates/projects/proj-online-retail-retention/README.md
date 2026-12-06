# Customer value and retention for an online shop

**Use case:** who are the best customers of an online shop? (DataDojo use case `online-retail`).
**Tracks:** D (builder and founder), B (job-ready data scientist). **Estimated time:** 12 to 16 hours.

## Context

The owner of a small UK online gift shop sells mostly to wholesalers. They want to know which customers
bring the revenue, how well the shop keeps new customers, and which customers to contact in a retention
campaign. You will deliver a reproducible analysis, a monthly cohort retention table, an RFM segmentation
and a short recommendation, with a plan to measure whether the campaign works.

## Questions

1. How much of the raw data is usable, and what did you remove and why?
2. How concentrated is revenue across customers?
3. What share of each monthly cohort of new customers is still buying 1, 2, 3 ... months later?
4. Who are the valuable customers at risk, and how would you test whether contacting them helps?

## Data

`data/fetch_data.py` downloads Online Retail II from the UCI Machine Learning Repository (Chen, 2019;
CC BY 4.0) and converts both Excel sheets into `data/raw/online_retail_II.csv` (about one million rows).
Customer IDs are anonymous numbers in the source. The tests use a small sample in `tests/fixtures/raw/`.

```bash
uv run python data/fetch_data.py
uv run python -m retailretention.pipeline
uv run pytest
```

## Deliverables

- `src/retailretention/` implemented as specified.
- `outputs/metrics.json`, `outputs/rfm.csv`, `outputs/retention.csv`, `outputs/figures/retention.png`.
- `report.qmd` rendered, with a recommendation and a measurement plan (holdout group).

## What to implement

| Module | Function | Contract |
|---|---|---|
| `data.py` | `load_transactions(path)` | Read the CSV with `Invoice` and `StockCode` as text, parse `InvoiceDate`, rename `Customer ID` to `customer_id` (nullable integer). |
| `clean.py` | `clean_sales(df)` | Return `(sales, removed)`: keep rows with a customer, not cancelled (`Invoice` starting with C), `Quantity > 0`, `Price > 0`; add `revenue`. `removed` counts rows dropped by each rule, applied in that order. |
| `rfm.py` | `rfm_table(sales, snapshot)` | One row per customer: `customer_id`, `recency` (days from last purchase to snapshot), `frequency` (distinct invoices), `monetary` (revenue). |
| `cohorts.py` | `cohort_retention(sales)` | Rows: cohort month (month of first purchase); columns: months since first purchase (0, 1, ...); values: share of the cohort buying in that month. |
| `pipeline.py` | `run(raw_dir, out_dir)` | Run everything, write the outputs, return the metrics. |

## Milestones

1. **Audit and cleaning** (3 to 4 h): count problems, write explicit rules, tests pass.
2. **RFM and concentration** (3 to 4 h): customer table, top 20% revenue share, segments.
3. **Cohort retention** (3 to 4 h): the retention table and a heatmap whose title states the finding.
4. **Recommendation** (2 to 4 h): who to contact, and a holdout design to measure the effect.

## Rubric

| Criterion | Excellent | Adequate |
|---|---|---|
| Correctness | Cleaning rules explicit and counted; cohorts and RFM verified on small cases. | Correct results, rules partly implicit. |
| Code quality | Tested functions; one command reproduces all outputs. | Works, with some manual steps. |
| Figures | Retention heatmap and concentration chart with finding titles, readable labels. | Correct but plain figures. |
| Reasoning | Separates description from causation; proposes a holdout to measure the campaign. | Describes segments without a measurement plan. |
| Conclusion | A specific, budget-aware recommendation for the owner. | General recommendation. |

## Beyond the brief

Predict 90-day churn with a time-based split, or estimate customer lifetime value with a simple
probabilistic model (BG/NBD).
