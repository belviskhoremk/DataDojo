---
id: eco-pytest
tool: pytest
category: testing
languages:
- python
reviewed: '2026-12-04'
equivalent: testthat
url: https://docs.pytest.org/
beyond_course: true
---

The standard Python test runner: plain `assert` statements, fixtures for shared setup, and
parametrised tests. Every DataDojo Python project pack is graded with pytest.

**Habit for data work:** test functions on tiny hand-made inputs where you know the answer, and test
invariants on real outputs (row counts, no duplicates, no leakage).
