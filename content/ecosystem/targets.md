---
id: eco-targets
tool: targets
category: pipelines
languages:
- r
reviewed: '2026-12-04'
equivalent: make, Snakemake, DVC
url: https://docs.ropensci.org/targets/
beyond_course: true
---

A make-like pipeline tool for R: you declare steps as targets, and it reruns only what is out of
date when code or data change, caching results.

**When to reach for it:** analyses with slow steps (downloads, model fits) that you rerun often. It also
documents the dependency graph of the analysis.
