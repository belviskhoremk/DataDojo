# Fairness audit of an income classifier

**Use case:** auditing a model for fairness (DataDojo use case `income-model-audit`). **Tracks:** B, C.
**Estimated time:** 10 to 12 hours.

## Context

A bank's marketing team wants to target credit card offers using a model that predicts whether a person
earns more than 50,000 dollars a year. Before it is used, the bank's ethics board asks for an independent
audit: does the model treat women and men, and racial groups, differently, and if so, how, how certain is
that, and what are the options? You will train the model as the team would (without sex or race as
features), then audit its errors and selection rates by group.

## Questions

1. Who is in the data, and what are the base rates of the outcome by sex and race?
2. Does leaving sex and race out of the features prevent group differences? Which features act as proxies?
3. How do selection rates, true and false positive rates and precision differ by group? With what uncertainty?
4. Which fairness criterion fits this use, and what would it cost in accuracy to satisfy it?

## Data

`data/fetch_data.py` downloads the Adult (Census Income) dataset (UCI Machine Learning Repository,
CC BY 4.0; Becker and Kohavi, 1996, https://doi.org/10.24432/C5XW20), extracted from the 1994 US Census and
anonymised by the source. The tests use small simulated files in the same format in `tests/fixtures/`.
The data are old and the categories for sex and race are those of the 1994 census; say so in your report.

```bash
uv sync
uv run python data/fetch_data.py
uv run pytest
uv run python -m audit.pipeline      # writes outputs/
quarto render report.qmd
```

## What to implement

- `src/audit/data.py`: `load_adult` (two slightly different file formats).
- `src/audit/model.py`: `build_model` (no protected attributes as features).
- `src/audit/metrics.py`: `group_metrics`, `impact_ratio`, `bootstrap_gap`.
- `src/audit/pipeline.py`: `run`.

## Deliverables

- All tests pass; `outputs/summary.json` and the group metric tables from one command.
- `report.qmd` rendered as an audit note for the ethics board: findings with intervals, one figure of error
  rates by group, the fairness criterion you recommend and why, and the options (thresholds, features, not
  using the model).

## Milestones

1. Data and base rates by group.
2. Model and overall performance.
3. Group metrics with bootstrap intervals; proxy analysis.
4. Audit note with a recommendation.

## Rubric

Correctness (metrics by hand on a toy example, intervals), code quality (tests, one command), figures (error
rates by group with intervals and a finding as title), reasoning (choice of criterion, trade-offs, limits of
1994 data), written conclusion (a clear, balanced recommendation).

## Beyond the course

Try group-specific thresholds to equalise true positive rates and measure the accuracy cost; use
`fairlearn` locally; or check calibration by group.
