# Phase 11: remaining modules, labs, packs and ecosystem

Starting point: 21 modules still open (D7, D8, D9, D11, V4 to V9, S7 to S10, T1 to T7) with 83 skills and
almost no items; 9 labs, 8 project packs and 20 dated ecosystem entries.

Target: 250 exercises, 8 labs, 6 project packs, 20 ecosystem entries (already met; refresh dates and add
entries where the new modules need them).

## Plan

1. **Exercises, in batches by module group, each batch validated before the next.** Every skill gets at
   least 3 items so each module can be marked complete. About 12 items per module, both languages wherever
   the idea exists in both.
   - D7 and D8 (categories, dates and time zones, missing values, duplicates, outliers, units): flights,
     weather and the messy data gauntlet.
   - D9 and D11 (assertions, schemas, tests; profiling, Parquet, DuckDB, polars, chunking).
   - S7 and S10 (resampling, rolling windows, seasonality, baselines, backtesting; sampling, FFT, filters,
     spectrograms): bike sharing hourly data, the weather data and the seasonal demand series.
   - S8 and S9 (tokens, counts, TF-IDF, n-grams, a text classifier; graphs, degree, centrality,
     communities). Text uses a new bundled dataset (below); networks use the classic graphs shipped
     inside networkx and igraph, so no new data are needed.
   - V4 to V7 (encoding, colour, clutter; EDA plots; annotation, highlighting, export; honest axes, dual
     axes, area): write, critique and recreate items with plot checks.
   - V8 and V9: plotly is not in the Pyodide matrix and apps cannot run inside an exercise, so V8 is taught
     with choose, explain and Shiny UI-structure items; V9 uses `sf` in webR on airport coordinates
     (distances, projections, a point map) plus choropleth judgement items.
   - T1 to T7 (framing, traps, causality, business sense, communication, ethics, engineering habits):
     mostly choose, interpret and explain items, with code where it helps (funnels, cohorts and unit
     economics on the retail data, Simpson's paradox on flights, fairness metrics on heart disease, tests).
2. **New dataset:** the SMS Spam Collection (UCI, CC BY 4.0), after checking the source page and licence.
3. **Labs (8):** bike demand rhythms (S7, S10, Python), seasonal demand forecast backtest (S7, R),
   SMS spam filter (S8, Python), product co-purchase network (S9, Python; replaces Les Misérables, see DECISIONS), flight times and time
   zones (D7, R), cleaning and validating the bike station log (D8, D9, Python), carriers compared fairly
   (T2, T3, R), and an explanatory figure for a West Africa brief (V4 to V7, R).
4. **Project packs (6),** each tested on committed fixtures with a reference solution:
   SMS spam filter (Python), electricity load forecast (Python), air route network (Python, OpenFlights),
   retail data pipeline with validation and Parquet (Python, DuckDB/polars), West Africa maps with an
   optional Shiny explorer (R, sf), and a fairness audit of a credit-style classifier (Python).
5. **Cards:** about 6 per module.
6. **Curriculum:** mark each module complete once its skills have 3 items and validation passes.

## Status (complete)

- **Exercises:** 250 new items across D7 to D9, D11, S7 to S10, T1 to T7 and V4 to V9 (1,067 in total), all validated in their runtimes; starters fail at least one check. Every skill of these modules has at least 3 items.
- **Labs:** eight (bike rhythms, station log cleaning, SMS spam and product network in Python; seasonal backtest, flight clocks, carriers compared fairly and the West Africa figure in R), all running end to end and idempotent.
- **Packs:** six (SMS spam filter, electricity load forecast, air route network, retail pipeline, fairness audit in Python; West Africa maps in R). Each has fixtures, stubs that fail the tests and a reference solution that passes them.
- **Use cases:** three new (`sms-spam`, `electricity-load`, `income-model-audit`) plus `delivery-demand`; existing ones link the new labs and packs.
- **Cards:** 126 across the Phase 11 modules. **Ecosystem:** 20 entries.
- **Modules:** D7, D8, D9, D11, S7 to S10, T1 to T7 and V4 to V9 are marked complete.
