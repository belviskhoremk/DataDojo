# Indicator helpers. Implement every function; the tests in tests/testthat describe the expected behaviour.

#' Read the long indicator file: columns iso3 (character), year (integer), indicator, value (double).
read_wdi <- function(path) {
  stop("Implement read_wdi()")
}

#' For one indicator, the most recent non-missing value per country, from `from` onwards.
#' Returns iso3, year, value; countries with no value since `from` are absent.
latest_value <- function(wdi, indicator, from = 2018) {
  stop("Implement latest_value()")
}

#' Classify values into ordered classes with fixed breaks, closed on the left ([a, b)), the last
#' class also including its upper break. Labels read "a to b" (for example "25 to 50").
classify_breaks <- function(x, breaks) {
  stop("Implement classify_breaks()")
}

#' Compare the keys of an indicator table and a boundary attribute table before joining them.
#' Returns a list with `missing_shape` (keys in values without a shape) and `missing_value`
#' (shapes without a value), both sorted character vectors.
join_report <- function(values, shapes, value_key = "iso3", shape_key = "ISO_A3_EH") {
  stop("Implement join_report()")
}

#' Population-weighted regional average of an indicator for one year: sum(value * pop) / sum(pop),
#' over countries that have both. Returns a single number.
weighted_regional <- function(wdi, indicator, year) {
  stop("Implement weighted_regional()")
}
