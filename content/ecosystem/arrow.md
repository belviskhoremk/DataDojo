---
id: eco-arrow
tool: Apache Arrow
category: data formats
languages:
- both
reviewed: '2026-12-04'
equivalent: Parquet files, feather
url: https://arrow.apache.org/
beyond_course: true
---

A columnar in-memory format and a set of libraries (`pyarrow`, the R `arrow` package) to read and write
Parquet, query datasets bigger than memory, and move data between tools without conversion.

**When to reach for it:** partitioned Parquet datasets, larger-than-memory dplyr queries
(`open_dataset()`), fast interchange between R, Python and DuckDB. **Caveat:** not available in webR, so it
appears only in local projects here.
