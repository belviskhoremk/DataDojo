# Phase 9: project packs

- 6 packs covering tracks A to D (Python with uv and pytest, R with renv and testthat).
- Each pack: brief, fetch_data, report.qmd, module layout, tests on fixtures, reference solution in `.solution/`.
- `packs:build` zips packs into `public/packs`; Portfolio page logs milestones and links.

## Plan

Eight packs already exist (all four tracks, two with Docker databases) and `validate:content` builds each one and runs its tests against the reference solution. The gaps are in the app:

1. **Time log.** Projects record hours as a single total, so "project hours this week" on Today is approximate (it counts the totals of projects started this week). Projects get a dated log (date, hours, what you did). The weekly target and the review count logged hours in the week, and the total is the sum.
2. **What you need before you download.** Projects declare `requires` (python, uv, r, renv, quarto, docker). The validator checks the declaration against the pack (pyproject.toml means uv, renv-setup.R means renv, report.qmd means Quarto, docker-compose.yml means Docker). The project page shows it with links to the official install pages.
3. **Portfolio.** Progress toward the six-project target, open projects with their next milestone, finished projects with links, skills, hours and the self-review, gaps to fill, and a Markdown export for a CV or a GitHub profile. Links must be http(s) URLs.
4. **Tests.** Unit tests for the hours and Markdown helpers; e2e: finish a project and see it in the Portfolio and in its export.

## Status (complete)

- **Requirements:** projects declare `requires`, and the validator checks it against each pack in both directions. The project page lists the tools with links to their official install pages.
- **Time log:** projects log dated work sessions. Today's "Project hours" and the weekly review count logged hours in the week.
- **Robust saves:** quick successive edits on a project page no longer overwrite each other.
- **Links:** they must be http(s) URLs, with inline errors. Finishing a project needs a valid repository link.
- **Portfolio page:**
  - Figures: finished out of 6, in progress, hours logged, tracks covered.
  - A six-segment progress bar.
  - Open projects with their next milestone.
  - Finished projects with links, skills, hours and the self-review.
  - Suggestions that add uncovered tracks.
  - A Markdown export (copy or download).
- **Tests:**
  - `tests/unit/projects.test.ts`: 5 tests.
  - E2E "log time, finish a project and see it in the Portfolio and its export".
