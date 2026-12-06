# Phase 8: goals and planning

- Goal tracks and milestones (editable), weekly planner, weekly review that adjusts weights, semester calendar in Settings.

## Plan

Goal tracks, milestones, target dates, weekly targets, the weekly planner, a review form and a semester list already exist. Missing against the spec ("the weekly review adjusts the weights"; "semester view: course weeks, exams, project deadlines, portfolio milestones"):

1. `src/planner/review.ts`, a pure tested function that reads last week's attempts, target attainment, course calendar, exams and milestone dates, and proposes next week's focus modules (with reasons), adjusted track weights (pressure from milestones behind schedule, otherwise a slow drift back to the defaults) and a drill target the learner can meet. The review form shows the proposals; the learner chooses what to apply, and the review records what was applied.
2. Exams can name their modules. In the 14 days before an exam, the session generator weights those modules up and says so in the reason; Today shows the countdown.
3. The semester view becomes a week-by-week timeline: course modules, exams and deadlines, milestone target dates from the goal tracks, and project milestones, with the current week marked.
4. Unit tests for the review function and the exam weighting; e2e: save a weekly review and see the focus applied.

## Status (complete)

- **Weekly review:**
  - It shows a summary of the last seven days, the three questions, then suggested focus modules, track weights and a drill target, each with a reason.
  - You tick what to apply, and past reviews list what was applied.
- **Exams:**
  - An exam can list the modules it covers.
  - In the 14 days before it, sessions reserve 30% to 60% of new-practice minutes for those modules, and the SQL and judgement slots prefer them.
  - Today shows a countdown line.
- **Semester view:** now a week-by-week timeline with course weeks, exams, deadlines, milestone target dates and open projects.
- **Fix:** SQL sandbox items in the SQL slot were labelled "Bilingual: translate between R and Python"; they now read "SQL practice".
- **Tests:**
  - `tests/unit/review.test.ts`: 9 tests.
  - Exam weighting and exam share tests in `tests/unit/session.test.ts`.
  - E2E "an exam shapes the weekly review and the daily plan".
