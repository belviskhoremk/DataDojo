---
id: eco-tidymodels
tool: tidymodels
category: machine learning
languages:
- r
reviewed: '2026-12-04'
equivalent: scikit-learn
url: https://www.tidymodels.org/
beyond_course: true
---

A collection of R packages for modelling with tidy principles: `rsample` for splits and resampling,
`recipes` for preprocessing, `parsnip` for a unified model interface, `workflows` to bundle them, `tune`
for tuning and `yardstick` for metrics.

**Mental model:** a workflow is R's equivalent of a scikit-learn Pipeline: preprocessing is learned inside
each resample, which prevents leakage.
