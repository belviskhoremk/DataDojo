---
id: eco-uv
tool: uv
category: environments
languages:
- python
reviewed: '2026-12-04'
equivalent: renv; pip, venv, pip-tools, poetry
url: https://docs.astral.sh/uv/
beyond_course: true
---

A fast Python package and project manager. It creates virtual environments, resolves and locks
dependencies (`uv.lock`), installs Python versions and runs scripts with inline dependencies.

**Workflow:** `uv init`, `uv add pandas`, `uv run pytest`. DataDojo's data scripts and Python project packs
use it. **Caveat:** commit `uv.lock` for applications and analyses so others get the same versions.
