---
id: eco-duckdb
tool: DuckDB
category: databases
languages:
- sql
- python
- r
reviewed: '2026-12-04'
equivalent: SQLite (for analytics), dbplyr backends
url: https://duckdb.org/
beyond_course: true
---

An in-process analytical SQL database: no server, a single library, columnar and vectorised. It
queries CSV and Parquet files directly, and data frames in Python and R without copying.

**When to reach for it:** SQL analytics on local files; joining large files that do not fit pandas
comfortably; a shared SQL layer between R and Python. **In DataDojo:** SQL exercises run on DuckDB inside
Pyodide. **Caveat:** single-writer design; it is not a replacement for a transactional database serving
many users.
