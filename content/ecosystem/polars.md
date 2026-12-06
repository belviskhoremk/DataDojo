---
id: eco-polars
tool: Polars
category: data frames
languages:
- python
- r
reviewed: '2026-12-04'
equivalent: dplyr, data.table, pandas
url: https://pola.rs/
beyond_course: true
---

A fast data frame library written in Rust with Python and R bindings. Its expression API and lazy
mode let it plan a whole query (filter, select, group) before running it, often several times faster than
pandas on one machine, with lower memory use.

**When to reach for it:** data from a few hundred megabytes to tens of gigabytes on a laptop; pipelines
where speed matters. **Mental model:** like dplyr verbs applied to column expressions (`pl.col("x")`).
**Caveat:** a different API from pandas (no index); many plotting and modelling libraries expect pandas or
NumPy, so convert at the boundary. In DataDojo, polars is for local projects.
