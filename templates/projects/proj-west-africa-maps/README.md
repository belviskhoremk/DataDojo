# Mapping development in West Africa, honestly

**Use case:** development in West Africa (DataDojo use case `west-africa-development`). **Tracks:** C, D.
**Estimated time:** 10 to 14 hours.

## Context

The NGO from the West Africa briefing wants maps for its website: access to electricity and child mortality
across the 15 ECOWAS countries, plus a regional figure for donors. Maps persuade quickly and mislead just as
quickly: large, sparsely populated countries dominate, class breaks change the story, and countries that
fail to join silently become "no data". You will build the maps and the regional numbers so that every one
of those choices is deliberate and documented.

## Questions

1. Which countries have a recent value for each indicator, and from which year?
2. Which keys fail to join between the indicators and the boundaries, and why?
3. How do two classifications (fixed, meaningful breaks versus quantiles) change the map's message?
4. What is the regional average, simple and weighted by population, and which one should a donor see?
5. What does the map hide that a dot plot or table shows (Nigeria's population, small countries)?

## Data

`data/fetch_data.R` downloads Natural Earth Admin 0 countries at 1:110m (public domain) and three World
Development Indicators for the 15 ECOWAS members, 2000 to 2023, from the World Bank API (CC BY 4.0;
attribute "The World Bank, World Development Indicators"). The tests use the DataDojo WDI subset and a
small table of boundary attributes in `tests/fixtures/`.

```bash
Rscript renv-setup.R
Rscript data/fetch_data.R
Rscript -e "testthat::test_dir('tests/testthat')"
quarto render report.qmd
Rscript -e "shiny::runApp()"   # optional app
```

`sf` needs the GDAL, GEOS and PROJ system libraries. Without them, the indicator functions and their tests
still work; only the map test is skipped.

## What to implement

- `R/indicators.R`: `read_wdi`, `latest_value`, `classify_breaks`, `join_report`, `weighted_regional`.
- `R/map.R`: `map_indicator` (sf, equal-area projection, classes with a legend, credits).
- Optional (Beyond the course): finish `app.R`, a small Shiny app to choose the indicator and the year.

## Deliverables

- All tests pass.
- `report.qmd` rendered: two maps with titles that state the finding, a join report, the simple and
  weighted regional averages, a companion dot plot, and a short note on classification choices.

## Milestones

1. Data: fetch, read, latest values with their years.
2. Joins: the join report, and a decision for every unmatched key.
3. Maps: classification compared, final maps in an equal-area projection.
4. Report: regional figures, companion chart, notes for the website.

## Rubric

Correctness (join checked, latest years shown, weighting explained), code quality (tested functions, one
render), figures (honest classes, equal-area projection, credits, titles that state the finding),
reasoning (what maps hide and how the companion chart fixes it), written conclusion (what the NGO should
publish).

## Beyond the course

Turn `app.R` into a deployable Shiny app, add a small-multiples map for 2000 and 2023, or use cartogram
packages to size countries by population.
