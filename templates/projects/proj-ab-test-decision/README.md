# Ship it or not? An A/B test decision memo

**Use case:** A/B test of a checkout change (DataDojo use case `ab-test-checkout`).
**Tracks:** D (builder and founder), B (job-ready data scientist). **Estimated time:** 8 to 12 hours.

## Context

An online shop tested a "free shipping from 60 EUR" banner against no banner for four weeks. The product
manager must decide whether to keep the banner. Conversion may go up, but baskets may get smaller, and
early results may be inflated by novelty. You will plan the analysis, check the experiment's health,
estimate effects with intervals, look at time and segments with discipline, and write a one-page memo.

## Questions

1. Before looking at results: what is the primary metric, what effect size matters, and how many users
   would you need to detect it (power analysis)?
2. Is the experiment healthy (sample ratio, balance)?
3. What are the effects on conversion and on revenue per user, with 95% intervals?
4. Does the effect change over time (novelty) or by device? How much should you trust that?
5. What do you recommend, and what would change your mind?

## Data

The data are simulated with a fixed seed by `data/fetch_data.py`; the true effects are written at the top
of that script. Analyse first, then compare. The tests use a copy in `tests/fixtures/raw/`.

```bash
uv run python data/fetch_data.py
uv run python -m abdecision.pipeline
uv run pytest
```

## Deliverables

- `src/abdecision/` implemented as specified.
- `outputs/metrics.json` and `outputs/figures/effect_by_week.png`.
- `report.qmd` rendered as a decision memo: recommendation first, evidence after.

## What to implement

| Module | Function | Contract |
|---|---|---|
| `checks.py` | `srm_pvalue(n_control, n_treatment, expected_share=0.5)` | Chi-squared goodness-of-fit p-value for the observed split. |
| `stats.py` | `diff_proportions(x1, n1, x0, n0, level=0.95)` | Dict with `diff`, `lo`, `hi` (treatment minus control, normal approximation). |
| `stats.py` | `bootstrap_diff_means(a, b, n_boot=2000, seed=0, level=0.95)` | Dict with `diff` (mean a minus mean b), `lo`, `hi` (percentile bootstrap). |
| `power.py` | `sample_size_per_group(p0, mde, alpha=0.05, power=0.8)` | Users per group to detect an absolute lift `mde` from baseline `p0` (two-sided z-test), rounded up. |
| `pipeline.py` | `run(raw_dir, out_dir, seed=0)` | Health check, conversion and revenue effects, weekly effects, figure, metrics. |

## Milestones

1. **Analysis plan** (1 to 2 h): metric, minimum effect of interest, power analysis, written before looking.
2. **Health and main effects** (3 to 4 h): SRM, conversion and revenue per user with intervals; tests pass.
3. **Time and segments** (2 to 3 h): weekly effects and device breakdown, labelled as exploratory.
4. **Decision memo** (2 to 3 h): recommendation, evidence, risks, follow-up.

## Rubric

| Criterion | Excellent | Adequate |
|---|---|---|
| Correctness | Plan written first; intervals correct; bootstrap seeded; exploratory analyses labelled. | Correct estimates, plan written afterwards. |
| Code quality | Tested statistical functions verified on known cases. | Works, little testing. |
| Figures | Effect estimates with intervals over time; honest axes. | Bars of rates without intervals. |
| Reasoning | Separates conversion and value; discusses novelty and multiple comparisons. | Focuses on one metric. |
| Conclusion | Clear decision with conditions and a follow-up plan, in plain language. | Reports "significant" or "not significant". |
