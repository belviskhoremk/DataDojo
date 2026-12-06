---
id: eco-quarto
tool: Quarto
category: reporting
languages:
- both
reviewed: '2026-12-04'
equivalent: R Markdown, Jupyter notebooks
url: https://quarto.org/
beyond_course: true
---

A publishing system for documents, reports, slides and websites that runs R, Python and Julia code
chunks. One `.qmd` source renders to HTML, PDF or Word.

**When to reach for it:** any analysis that ends in a document; every DataDojo project pack includes a
`report.qmd`. **Habit:** keep heavy computation in scripts or functions that write outputs, and let the
report read those outputs, so rendering stays fast and reproducible.
