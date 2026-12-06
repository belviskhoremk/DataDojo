# Phase 7: labs and visualization

- Lab engine: one environment per lab, steps unlock in order, interpret questions, written conclusion.
- 6 labs, 3 in both languages, each starting with a stakeholder and a decision.
- Viz studio and gallery (30 good and bad examples); course coverage view.

## Status (complete)

Most of Phase 7 was built earlier (the lab engine, 6 labs, the studio with 30 gallery examples, the coverage view in Progress). This phase audited it against the README arc (question, load, inspect, clean, transform, visualise, analyse, interpret, conclude) and filled the gaps.

| Target | Result |
|---|---|
| Lab engine: one environment per lab, ordered steps, interpret questions, conclusion | Done; after a reload, passed steps are replayed so later steps find their objects |
| 6 labs, at least 3 in both languages | 6 labs, 4 in both languages (the flights lab gained a Python version) |
| Gallery with 30 good and bad examples | 30, now shown as pre-rendered images, with the improved version beside each bad example that has one |
| Course coverage view | In Progress (course lectures, other courses, R4DS and PDA chapters) |

- **Flights lab:** now bilingual, with a new step that checks the weather table's key before joining (the autumn clock change duplicates JFK's 1 am reading).
- **A/B test lab:** gains the missing visualise step: per-device lift with 95% intervals around a zero line.
- **Labs list:** shows a step ledger for labs in progress.
- **Figures:** `npm run figures:build` pre-renders all 40 figures; validation and a unit test require an image for each.
- **Code display:** ligatures are off in code, so `<-` shows as typed.
- **Small fixes:** the runtime status no longer overflows the sidebar, and chart chooser headings use sentence case.
