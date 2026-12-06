# Development in West Africa: a data briefing

**Use case:** development in West Africa (DataDojo use case `west-africa-development`).
**Tracks:** C (research), D (builder and founder). **Estimated time:** 10 to 14 hours.

## Context

A small NGO working in Togo and neighbouring countries prepares a briefing for donors on development since
2000: population, income, electricity, internet use and child mortality, with Luxembourg as a reference
point. The briefing must be honest about missing years and must compare countries of very different
income levels fairly. You will build a reproducible R pipeline from the World Bank API to a Quarto report.

## Questions

1. Which countries and years have data for each indicator? Where are the gaps?
2. How have access to electricity and internet use changed since 2000, country by country?
3. Where is under-5 mortality falling fastest?
4. Which charts tell this story honestly (log scales, small multiples, latest available year)?

## Data

`data/fetch_data.R` downloads eight indicators for ten countries, 2000 to 2023, from the World Bank API
(World Development Indicators, CC BY 4.0) and writes `data/raw/wdi_long.csv` with columns `iso3`, `year`,
`indicator`, `value`. Attribute: The World Bank, World Development Indicators. The tests use a copy in
`tests/fixtures/`.

```r
source("renv-setup.R")          # once: installs the packages
source("data/fetch_data.R")     # downloads the data
source("analysis.R")            # writes outputs/
testthat::test_dir("tests/testthat")
```

## Deliverables

- `R/` functions implemented as specified; `analysis.R` runs end to end.
- `outputs/coverage.csv`, `outputs/latest.csv`, `outputs/figures/electricity.png`.
- `report.qmd` rendered: a briefing of 2 to 3 pages with at most 4 figures.

## What to implement (in `R/wdi.R`)

| Function | Contract |
|---|---|
| `read_wdi(path)` | Read the CSV; return `iso3`, `year` (integer), `indicator`, `value`, rows with missing `value` removed. |
| `coverage(wdi, years = 2000:2023)` | Per indicator: `n_countries`, `first_year`, `last_year`, `share_available` (observed country-years over countries x years). |
| `latest_value(wdi, code)` | Per country: the latest year with data for that indicator and its value (`iso3`, `year`, `value`). |
| `change_between(wdi, code, from, to)` | Per country with both years: `from_value`, `to_value`, `change` (to minus from). |
| `run_analysis(raw_path, out_dir)` | Write the outputs above and return a list of the three tables. |

## Milestones

1. **Data access** (2 to 3 h): fetch script, read and check the data, document the indicators.
2. **Coverage and change** (3 to 4 h): the functions, tests passing.
3. **Figures** (3 to 4 h): small multiples of electricity access; income on a log scale; titles that state findings.
4. **Briefing** (2 to 3 h): render the report; caveats on definitions and gaps.

## Rubric

| Criterion | Excellent | Adequate |
|---|---|---|
| Correctness | Gaps quantified; latest-year comparisons labelled with their year; no silent interpolation. | Correct numbers, gaps mentioned briefly. |
| Code quality | Tidy, tested functions; the pipeline runs from a clean checkout. | Works with manual steps. |
| Figures | Small multiples or log scales where needed; finding titles; source line. | Readable default charts. |
| Reasoning | Discusses definitions, data quality and why Luxembourg is a reference, not a target. | Describes trends only. |
| Conclusion | A briefing a donor can read in five minutes, with clear caveats. | A list of results. |
