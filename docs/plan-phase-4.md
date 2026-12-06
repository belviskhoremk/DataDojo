# Phase 4: databases track, part 1

Goal: SQL, relational algebra and normalization sandboxes, and DB0 to DB4 content, before the Advanced
Databases exam.

## Content model

- New item type `db` with a `sandbox` field (`sql`, `relalg`, `normalization` now; the others in phase 5).
  Database items live in `content/db/<module>/<id>.yaml`; fixtures in `content/db/fixtures/` (SQL scripts,
  JSON relations). Fixtures are small and are bundled with the content.
- Concept questions (CAP, ACID, Cypher predictions) reuse the existing `choose`, `predict` and `explain`
  types with `module: DBn`.
- Curriculum: modules DB0 to DB12 in a new `databases` group, with skills and the lecturer's chapters.
- Check kinds for `db` items: `sql_result` (last statement or a verification query), `sql_error` and
  `sql_ok` (statements that must fail or succeed after the learner's script, for constraints),
  `relalg_result`. Normalization items are generated and graded by the sandbox.

## Sandboxes (`src/sandboxes/<name>/`, interface load, run, state, grade)

1. `normalization`: closure, implication, minimal cover, candidate keys, normal forms, 3NF synthesis, BCNF
   decomposition, chase, dependency preservation; seeded generator with 6 presets. Tests compare every
   answer with brute force over 1,000 seeds.
2. `relalg`: parser (Unicode and ASCII), evaluator with set semantics, query tree with intermediate results.
3. `sql`: PGlite. The fixture is loaded once and cloned for every run. Results become canonical tables and
   are compared with the existing `compareCanonical`.

## UI

- Exercise view renders `db` items: SQL editor with the schema and results grid; algebra editor with a symbol
  palette and the query tree; normalization practice with a form per question and "new problem" button.
- A Databases page listing the sandboxes, with free-play modes (SQL console on a fixture, algebra console,
  normalization generator).

## Validation

- `validate:content` runs every `db` solution in its sandbox, checks starters fail, and checks each
  generator preset over 1,000 seeds against brute force.

## Content targets

DB0 to DB4: 80 SQL items, 30 relational algebra items, normalization generator with 6 presets, 60 cards.

## Status (done)

- Sandboxes: `sql` (PGlite worker), `relalg`, `normalization`, behind the common `load/run/state/grade` interface, with unit tests and READMEs.
- UI: database items in the exercise view (schema panel, results, symbol palette, query tree, normalization forms with "new problem"); a Databases page with SQL and algebra consoles, a normalization trainer with the 6 presets, and the course map. The planner's SQL slot includes SQL sandbox items; Progress shows coverage of the databases course; Settings can fill a calendar week from a lecture.
- Content: 85 SQL items, 30 relational algebra items, 8 normalization generator items (6 presets plus 2 custom), 33 concept items, 60 cards. DB0 to DB4 are marked complete (every skill has at least 3 items).
- Validation: every SQL and algebra solution passes in its sandbox and every starter fails; every generator agrees with brute force on 1,000 seeds; the six presets are self-checked too.
- E2E: a SQL item and an algebra item are solved in the browser.
