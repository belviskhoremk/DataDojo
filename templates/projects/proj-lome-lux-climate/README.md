# Lomé versus Luxembourg: two climates in ten years of data

**Use case:** Lomé versus Luxembourg climate (DataDojo use case `lome-lux-climate`).
**Track:** A (course mastery). **Estimated time:** 8 to 12 hours.

## Context

You live between tropical Lomé and temperate Luxembourg and want to write a public blog post comparing
the two climates with ten years (2015 to 2024) of daily reanalysis data. The post should describe the
seasonal cycles, compare rain and sunshine, and say carefully whether recent years were warmer: ten
years is short, so separating a trend from year-to-year noise is part of the exercise.

## Questions

1. How do temperature, rain and sunshine vary by month in each city?
2. How large is the seasonal cycle (warmest minus coldest month) in each city?
3. How did each year compare with the city's ten-year average (anomalies)?
4. What warming trend per decade does a linear fit give, and why should you be cautious about it?

## Data

`data/fetch_data.R` downloads daily data from the Open-Meteo historical weather API (data CC BY 4.0,
based on ERA5 reanalysis by Copernicus/ECMWF; attribute Open-Meteo) and writes `data/raw/daily.csv`.
The tests use a copy in `tests/fixtures/`.

```r
source("renv-setup.R")
source("data/fetch_data.R")
source("analysis.R")
testthat::test_dir("tests/testthat")
```

## Deliverables

- `R/climate.R` implemented; `analysis.R` runs end to end.
- `outputs/climatology.csv`, `outputs/anomalies.csv`, `outputs/figures/seasonal_cycle.png`.
- `report.qmd` rendered as a blog post of about 800 words with 3 to 4 figures.

## What to implement (in `R/climate.R`)

| Function | Contract |
|---|---|
| `read_daily(path)` | Read the CSV with `date` as Date; add `year` and `month` (integers). |
| `monthly_climatology(daily)` | Per city and month: `temp_mean` (mean of daily means), `precip_mm` (mean over years of the monthly total), `sunshine_h` (mean over years of the monthly total). |
| `seasonal_amplitude(clim)` | Per city: `amplitude` = warmest minus coldest monthly `temp_mean`. |
| `annual_anomalies(daily)` | Per city and year: `temp_mean` and `anomaly` (minus the city's mean of the yearly means). |
| `trend_per_decade(anom)` | Per city: slope of `temp_mean` on `year` times 10, and its standard error times 10 (`se`). |
| `run_analysis(raw_path, out_dir)` | Write the outputs and return a list of the tables. |

## Milestones

1. **Data** (2 h): fetch, read, check completeness (days per year, missing values).
2. **Seasonal cycle** (2 to 3 h): climatology and amplitude, tests passing.
3. **Anomalies and trend** (2 to 3 h): yearly anomalies, a trend with its uncertainty, a warming stripes or bar chart.
4. **Blog post** (2 to 4 h): render the report, explain what ten years can and cannot show.

## Rubric

| Criterion | Excellent | Adequate |
|---|---|---|
| Correctness | Monthly totals computed per year before averaging; trend reported with its uncertainty. | Correct means, uncertainty missing. |
| Code quality | Small tested functions, pipeline reproducible from a clean checkout. | Works with manual steps. |
| Figures | Shared scales where comparison matters, finding titles, data source credited. | Readable defaults. |
| Reasoning | Distinguishes weather from climate and trend from noise; mentions reanalysis limits. | Describes the numbers. |
| Conclusion | Engaging, accurate post for a general audience. | Accurate but dry summary. |
