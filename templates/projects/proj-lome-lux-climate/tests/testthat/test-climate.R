test_that("read_daily types the date and adds year and month", {
  d <- read_daily(fixture)
  expect_s3_class(d$date, "Date")
  expect_type(d$year, "integer")
  expect_equal(sort(unique(d$month)), 1:12)
  expect_equal(nrow(d), 2 * 3653)
})

test_that("monthly climatology averages yearly totals", {
  toy <- tibble::tibble(
    city = "X", date = as.Date(c("2020-01-01", "2020-01-02", "2021-01-01")),
    temperature_2m_mean = c(1, 3, 5), precipitation_sum = c(2, 4, 10), sunshine_hours = c(1, 1, 4)
  ) |> mutate(year = as.integer(format(date, "%Y")), month = as.integer(format(date, "%m")))
  clim <- monthly_climatology(toy)
  expect_equal(clim$temp_mean, 3)
  expect_equal(clim$precip_mm, 8)   # mean of 6 (2020) and 10 (2021)
  expect_equal(clim$sunshine_h, 3)  # mean of 2 and 4
})

test_that("the seasonal cycle is much larger in Luxembourg", {
  amp <- seasonal_amplitude(monthly_climatology(read_daily(fixture)))
  lux <- amp$amplitude[amp$city == "Luxembourg"]
  lome <- amp$amplitude[amp$city == "Lome"]
  expect_gt(lux, 15)
  expect_lt(lome, 5)
})

test_that("anomalies average to zero and trends have uncertainty", {
  anom <- annual_anomalies(read_daily(fixture))
  expect_equal(nrow(anom), 20)
  sums <- anom |> summarise(s = sum(anomaly), .by = city)
  expect_true(all(abs(sums$s) < 1e-9))
  tr <- trend_per_decade(anom)
  expect_named(tr, c("city", "per_decade", "se"), ignore.order = TRUE)
  expect_true(all(tr$se > 0))
})

test_that("run_analysis writes the outputs", {
  out <- tempfile("clim-out")
  res <- run_analysis(fixture, out)
  expect_true(file.exists(file.path(out, "climatology.csv")))
  expect_true(file.exists(file.path(out, "anomalies.csv")))
  expect_gt(file.size(file.path(out, "figures", "seasonal_cycle.png")), 5000)
  expect_equal(nrow(res$climatology), 24)
})
