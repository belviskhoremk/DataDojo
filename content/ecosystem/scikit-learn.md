---
id: eco-scikit-learn
tool: scikit-learn
category: machine learning
languages:
- python
reviewed: '2026-12-04'
equivalent: tidymodels, caret
url: https://scikit-learn.org/
beyond_course: true
---

The standard Python library for classical machine learning: preprocessing, models, pipelines,
cross-validation and metrics with one consistent estimator API (`fit`, `predict`, `transform`).

**Habits:** put every learned preprocessing step in a `Pipeline` or `ColumnTransformer`; set
`random_state`; evaluate with cross-validation and keep a final test set untouched.
