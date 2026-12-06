read_wdi <- function(path) {
  readr::read_csv(path, col_types = readr::cols(iso3 = "c", year = "i", indicator = "c", value = "d"))
}

latest_value <- function(wdi, indicator, from = 2018) {
  ind <- indicator
  wdi |>
    dplyr::filter(.data$indicator == ind, .data$year >= from, !is.na(.data$value)) |>
    dplyr::slice_max(.data$year, n = 1, by = "iso3") |>
    dplyr::select("iso3", "year", "value") |>
    dplyr::arrange(.data$iso3)
}

classify_breaks <- function(x, breaks) {
  labels <- paste(utils::head(breaks, -1), "to", breaks[-1])
  cut(x, breaks = breaks, labels = labels, right = FALSE, include.lowest = TRUE, ordered_result = TRUE)
}

join_report <- function(values, shapes, value_key = "iso3", shape_key = "ISO_A3_EH") {
  v <- unique(values[[value_key]])
  s <- unique(shapes[[shape_key]])
  list(missing_shape = sort(setdiff(v, s)), missing_value = sort(setdiff(s, v)))
}

weighted_regional <- function(wdi, indicator, year) {
  ind <- indicator; yr <- year
  d <- wdi |>
    dplyr::filter(.data$year == yr, .data$indicator %in% c(ind, "SP.POP.TOTL")) |>
    tidyr::pivot_wider(id_cols = "iso3", names_from = "indicator", values_from = "value") |>
    dplyr::filter(!is.na(.data[[ind]]), !is.na(.data$SP.POP.TOTL))
  sum(d[[ind]] * d$SP.POP.TOTL) / sum(d$SP.POP.TOTL)
}
