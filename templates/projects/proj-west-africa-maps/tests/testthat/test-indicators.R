test_that("read_wdi types the columns", {
  w <- read_wdi(fixture("indicators_long.csv"))
  expect_type(w$year, "integer")
  expect_type(w$value, "double")
  expect_setequal(names(w), c("iso3", "year", "indicator", "value"))
})

test_that("latest_value keeps the most recent non-missing value", {
  toy <- tibble::tibble(
    iso3 = c("A", "A", "A", "B", "B", "C"), year = c(2019L, 2020L, 2021L, 2019L, 2021L, 2010L),
    indicator = "X", value = c(1, 2, NA, 5, 6, 9)
  )
  lv <- latest_value(toy, "X", from = 2015)
  expect_equal(lv$iso3, c("A", "B"))
  expect_equal(lv$year, c(2020L, 2021L))
  expect_equal(lv$value, c(2, 6))
  real <- latest_value(read_wdi(fixture("indicators_long.csv")), "EG.ELC.ACCS.ZS")
  expect_equal(real$value[real$iso3 == "NER"], 20.1)
})

test_that("classes are closed on the left and include the top break", {
  cl <- classify_breaks(c(0, 24.9, 25, 99, 100), c(0, 25, 50, 75, 100))
  expect_true(is.ordered(cl))
  expect_equal(levels(cl), c("0 to 25", "25 to 50", "50 to 75", "75 to 100"))
  expect_equal(as.character(cl), c("0 to 25", "0 to 25", "25 to 50", "75 to 100", "75 to 100"))
})

test_that("join_report finds keys on either side that will not match", {
  w <- read_wdi(fixture("indicators_long.csv"))
  shapes <- read.csv(fixture("shapes_attributes.csv"))
  r <- join_report(w, shapes)
  expect_equal(r$missing_shape, "LUX")
  expect_equal(r$missing_value, c("GIN", "GMB", "GNB", "LBR", "SLE"))
})

test_that("the population-weighted average differs from the simple mean", {
  w <- read_wdi(fixture("indicators_long.csv")) |> filter(iso3 != "LUX")
  wa <- weighted_regional(w, "EG.ELC.ACCS.ZS", 2023)
  expect_equal(wa, 59.53, tolerance = 1e-3)
  toy <- tibble::tibble(iso3 = c("A", "A", "B", "B"), year = 2020L,
                        indicator = c("X", "SP.POP.TOTL", "X", "SP.POP.TOTL"), value = c(10, 1, 40, 3))
  expect_equal(weighted_regional(toy, "X", 2020), 32.5)
})
