# Phase 10: statistics, SQL, interview mode

- SQL module (D10) on DuckDB in Pyodide.
- S1 to S6: 42 exercises in R and Python (descriptive statistics, simulation, bootstrap, intervals, tests,
  power, multiple testing, regression, logistic regression, ML workflow and leakage, clustering, PCA, trees),
  plus the A/B test, bike regression and heart disease labs.
- Exam / interview mode: timed sets without hints; items flagged `interview: true` (23 so far).
- Remaining: more S items toward the 200 target, D10 and T8 content, and interview items toward 120.

## Plan (second half of the phase)

Starting point: 52 items in S1 to S6 and D10, none in T8, 39 interview items across the app, and three
statistics labs (A/B test, bike regression, heart disease).

1. **Exercises, about 150 new, in batches by module, each batch validated before the next:**
   - S1 and S2: 32.
   - S3 and S4: 36.
   - S5 and S6: 36.
   - D10: 22 SQL items, each also checked against an R or Python solution.
   - T8: 24 timed interview items (SQL, pandas, statistics, ML and case questions).
   - Both languages wherever the idea exists in both. R trees and forests stay conceptual, because rpart and ranger are not in the package matrix.
2. **Interview items:** flag about 85 of the new items, reaching 120 or more. These are recall-under-pressure and judgement questions, not the long write items.
3. **Labs:** three new labs bring the phase to six:
   - an SQL lab on the online retail data (cohorts and retention in DuckDB);
   - an estimation and inference lab on the weather data (is Lomé getting warmer, with bootstrap and regression);
   - an unsupervised lab on penguins (scaling, PCA, k-means against species).
4. **Cards:** about 8 per module for S1 to S6, D10 and T8.
5. **Simulated values:** every numeric check range comes from running the solution in Pyodide or webR first.

## Status (complete)

- **Exercises:** 204 items across S1 to S6, D10 and T8 (target 200), all validated in their runtimes; starters fail at least one check.
- **Interview items:** 148 flagged across the app (target 120).
- **Labs:** six statistics and ML labs (A/B test, bike regression, heart disease, retail cohorts in SQL, Lomé warming in R, penguin clustering), all running end to end.
- **Cards:** 8 per module for S1 to S6 and T8, 9 for D10.
- **Modules:** S1 to S6, D10 and T8 are marked complete; every skill has at least 3 items.
