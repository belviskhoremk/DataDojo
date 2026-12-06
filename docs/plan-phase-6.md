# Phase 6: data and core wrangling content

- One script per dataset in `scripts/data/`, licenses verified, manifest and data README generated.
- 6+ real datasets bundled (penguins, flights, bike sharing, online retail, heart disease, WDI West Africa, Lomé and Luxembourg weather) plus seeded synthetic ones.
- D1 to D6 and V1 to V3 exercises, cards, Rosetta table (100+ rows).

## Status (complete)

| Target | Result |
|---|---|
| 6 real datasets bundled | 7 real (penguins, flights, bike sharing, online retail, heart disease, WDI West Africa, Lomé and Luxembourg weather) plus 3 seeded synthetic ones |
| D1 to D6, V1 to V3: 200 exercises | 203, every one executed by `validate:content` |
| 120 cards | 121 |
| Rosetta 100 rows (R, Python, SQL) | 109 rows; 94 have DuckDB SQL, each tested. The other 15 are plotting, tests and model fitting, which have no SQL form |

- All nine modules are marked `complete` in `curriculum.yaml`, so the validator enforces at least 3 items per skill.
- V items use structural plot checks, plus custom checks for things the plot spec does not cover: `position = "fill"`, legend position, alpha, marker styles and factor reordering.
- Every chart title in the V solutions states a finding checked against the bundled data (for example, rentals rose about 65% from 2011 to 2012; Gentoo penguins are about 1.3 kg heavier).
- Visual redesign of the app: see "Visual design (Phase 6 pass)" in `DECISIONS.md`.
