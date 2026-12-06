# An honest heart disease risk model

**Use case:** heart disease risk model (DataDojo use case `heart-disease-risk`).
**Tracks:** B (job-ready data scientist), C (research). **Estimated time:** 10 to 14 hours.

## Context

A cardiology research group asks whether a transparent model built from routine measurements ranks
patients by their risk of angiographic heart disease well enough to deserve a prospective study. They value
honesty over a high score: a leak-free workflow, a performance estimate with its uncertainty, a calibration
check, and a frank list of limits.

## Questions

1. How do patients with and without disease differ on each measurement?
2. How well does a regularised logistic regression rank patients under cross-validation, and how variable
   is that estimate?
3. Are the predicted probabilities calibrated? What does a decision threshold trade off?
4. Which variables drive the predictions, and what can this dataset not tell us?

## Data

`data/fetch_data.py` downloads the UCI Heart Disease data (Janosi, Steinbrunn, Pfisterer and Detrano,
1988; CC BY 4.0) and saves `processed.cleveland.data` in `data/raw/`. The data are de-identified by the
source. The tests use a copy in `tests/fixtures/raw/`.

```bash
uv run python data/fetch_data.py
uv run python -m heartrisk.pipeline
uv run pytest
```

## Deliverables

- `src/heartrisk/` implemented as specified below.
- `outputs/metrics.json`, `outputs/coefficients.csv`, `outputs/figures/roc.png`,
  `outputs/figures/calibration.png`.
- `report.qmd` rendered: a model card style report (intended use, data, performance, calibration, limits).

## What to implement

| Module | Function | Contract |
|---|---|---|
| `data.py` | `load_cleveland(path)` | Name the 14 columns, read `?` as missing, add `disease = num > 0` (int), drop `num`. |
| `model.py` | `CATEGORICAL`, `NUMERIC`, `build_model(C=1.0)` | A Pipeline: ColumnTransformer (impute, one-hot categorical; impute, scale numeric) then `LogisticRegression`. |
| `evaluate.py` | `cv_auc(model, X, y, seed)`, `calibration_table(y, p, bins=5)` | Stratified 5-fold ROC AUC scores; quantile bins with mean predicted and observed rate. |
| `pipeline.py` | `run(raw_dir, out_dir, seed=42)` | Split 75/25 stratified, cross-validate on train, fit, evaluate once on test, write outputs. |

## Milestones

1. **Data and exploration** (2 to 3 h): load, document variables, compare groups, missing values.
2. **Leak-free pipeline** (2 to 3 h): ColumnTransformer and model in one Pipeline; tests pass.
3. **Evaluation** (3 to 4 h): cross-validated AUC with spread, one test evaluation, ROC and calibration plots, thresholds.
4. **Report** (2 to 4 h): model card, limits, recommendation.

## Rubric

| Criterion | Excellent | Adequate |
|---|---|---|
| Correctness | No leakage; preprocessing inside the pipeline; test set used once; seeds fixed. | Sound evaluation with minor reproducibility gaps. |
| Code quality | Small tested functions; one command reproduces all outputs. | Works, with some logic in the report. |
| Figures | ROC and calibration plots with honest titles; uncertainty shown. | Correct but plain figures. |
| Reasoning | Explains AUC versus accuracy, calibration, threshold trade-offs and transportability. | Reports metrics with brief interpretation. |
| Conclusion | Clear, cautious recommendation with stated limits for a clinical audience. | Summary without explicit limits. |

## Beyond the brief

Bootstrap confidence interval for the test AUC; compare with a gradient boosting model; check performance
by sex (fairness); validate on the Hungarian or Swiss subsets from the same archive.
