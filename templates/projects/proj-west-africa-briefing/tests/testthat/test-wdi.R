test_that("read_wdi drops missing values and types the year", {
  wdi <- read_wdi(fixture)
  expect_named(wdi, c("iso3", "year", "indicator", "value"), ignore.order = TRUE)
  expect_type(wdi$year, "integer")
  expect_false(anyNA(wdi$value))
  expect_setequal(unique(wdi$iso3), c("TGO", "BEN", "GHA", "BFA", "NGA", "CIV", "SEN", "NER", "MLI", "LUX"))
})

test_that("coverage counts observed country-years", {
  wdi <- read_wdi(fixture)
  cov <- coverage(wdi)
  expect_equal(nrow(cov), 8)
  pop <- cov[cov$indicator == "SP.POP.TOTL", ]
  expect_equal(pop$n_countries, 10)
  expect_equal(pop$share_available, 1)
  expect_true(all(cov$share_available > 0 & cov$share_available <= 1))
  toy <- tibble::tibble(iso3 = c("A", "A", "B"), year = c(2000L, 2001L, 2000L), indicator = "X", value = 1)
  expect_equal(coverage(toy, years = 2000:2001)$share_available, 0.75)
})

test_that("latest_value picks the latest non-missing year per country", {
  toy <- tibble::tibble(iso3 = c("A", "A", "B"), year = c(2010L, 2015L, 2012L), indicator = "X", value = c(1, 2, 3))
  out <- latest_value(toy, "X") |> arrange(iso3)
  expect_equal(out$year, c(2015L, 2012L))
  expect_equal(out$value, c(2, 3))
})

test_that("change_between keeps countries with both years", {
  wdi <- read_wdi(fixture)
  ch <- change_between(wdi, "EG.ELC.ACCS.ZS", 2005, 2020)
  expect_true(all(c("iso3", "from_value", "to_value", "change") %in% names(ch)))
  expect_equal(ch$change, ch$to_value - ch$from_value)
  expect_gt(ch$change[ch$iso3 == "TGO"], 0)
})

test_that("run_analysis writes the outputs", {
  out <- tempfile("wdi-out")
  res <- run_analysis(fixture, out)
  expect_true(file.exists(file.path(out, "coverage.csv")))
  expect_true(file.exists(file.path(out, "latest.csv")))
  expect_gt(file.size(file.path(out, "figures", "electricity.png")), 5000)
  expect_equal(nrow(res$coverage), 8)
})
