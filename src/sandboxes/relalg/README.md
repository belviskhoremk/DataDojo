# Relational algebra sandbox

An in-house parser (`parse.ts`) and evaluator (`eval.ts`) with **set semantics**.

Operators, in Unicode or ASCII: `σ[cond](R)` / `select`, `π[a, b](R)` / `project`, `ρ[S](R)`, `ρ[S(a, b)](R)`,
`ρ[a -> x](R)` / `rename`, `∪` `union`, `∩` `intersect`, `−` `-` `minus`, `×` `cross`, `⋈` `join` (natural),
`⋈[cond]` `join[cond]` (theta), `⟕ ⟖ ⟗` `ljoin rjoin fjoin` (outer, natural or with a condition), `÷` `div`.
Assignments `T := expr;` (or `←`) name intermediate results; the last expression is the result.

Conditions: `= <> != ≠ < <= ≤ > >= ≥`, `and or not` (`∧ ∨ ¬`), parentheses, arithmetic in operands,
`'strings'`, numbers. Comparisons with null are unknown (three-valued logic), as in SQL.

Attributes are qualified by the relation they come from (`Student.sid`); an unqualified name that is ambiguous
is an error that suggests a rename. Every node of the query tree keeps its intermediate result for display.

Not supported: aggregation (γ), extended projection with computed attributes, semi-join and anti-join symbols,
bag semantics. Binary operators have equal precedence and associate to the left.
