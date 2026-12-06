---
id: eco-statsmodels
tool: statsmodels
category: statistics
languages:
- python
reviewed: '2026-12-04'
equivalent: base R lm/glm, broom
url: https://www.statsmodels.org/
beyond_course: true
---

Statistical models with inference in Python: linear and generalised linear models, time series
(ARIMA, state space), and tests, with R-style formulas (`smf.ols("y ~ x", data=df)`).

**When to reach for it:** when you need standard errors, confidence intervals and diagnostics, not only
predictions. scikit-learn optimises for prediction; statsmodels for inference.
