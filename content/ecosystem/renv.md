---
id: eco-renv
tool: renv
category: environments
languages:
- r
reviewed: '2026-12-04'
equivalent: uv / pip lock files
url: https://rstudio.github.io/renv/
beyond_course: true
---

Project-local R package libraries with a lockfile (`renv.lock`) that records exact versions, so a
project runs the same way on another machine or in a year.

**Workflow:** `renv::init()` once, `renv::snapshot()` after adding packages, `renv::restore()` on a new
machine. **Caveat:** pins R packages, not R itself or system libraries.
