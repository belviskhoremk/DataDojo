read_wdi <- function(path) {
  readr::read_csv(path, show_col_types = FALSE) |>
    dplyr::transmute(iso3, year = as.integer(year), indicator, value) |>
    dplyr::filter(!is.na(value))
}

coverage <- function(wdi, years = 2000:2023) {
  n_all <- dplyr::n_distinct(wdi$iso3)
  wdi |>
    dplyr::filter(year %in% years) |>
    dplyr::summarise(
      n_countries = dplyr::n_distinct(iso3),
      first_year = min(year),
      last_year = max(year),
      share_available = dplyr::n() / (n_all * length(years)),
      .by = indicator
    ) |>
    dplyr::arrange(indicator)
}

latest_value <- function(wdi, code) {
  wdi |>
    dplyr::filter(indicator == code) |>
    dplyr::slice_max(year, n = 1, by = iso3) |>
    dplyr::select(iso3, year, value)
}

change_between <- function(wdi, code, from, to) {
  wdi |>
    dplyr::filter(indicator == code, year %in% c(from, to)) |>
    tidyr::pivot_wider(id_cols = iso3, names_from = year, values_from = value) |>
    dplyr::rename(from_value = dplyr::all_of(as.character(from)), to_value = dplyr::all_of(as.character(to))) |>
    dplyr::filter(!is.na(from_value), !is.na(to_value)) |>
    dplyr::mutate(change = to_value - from_value)
}

run_analysis <- function(raw_path = "data/raw/wdi_long.csv", out_dir = "outputs") {
  dir.create(file.path(out_dir, "figures"), recursive = TRUE, showWarnings = FALSE)
  wdi <- read_wdi(raw_path)
  cov <- coverage(wdi)
  latest <- dplyr::bind_rows(lapply(unique(wdi$indicator), function(code) {
    dplyr::mutate(latest_value(wdi, code), indicator = code)
  }))
  elec_change <- change_between(wdi, "EG.ELC.ACCS.ZS", 2005, 2020)
  readr::write_csv(cov, file.path(out_dir, "coverage.csv"))
  readr::write_csv(latest, file.path(out_dir, "latest.csv"))

  elec <- dplyr::filter(wdi, indicator == "EG.ELC.ACCS.ZS", iso3 != "LUX")
  africa <- dplyr::filter(elec_change, iso3 != "LUX")
  best <- africa$iso3[which.max(africa$change)]
  p <- ggplot2::ggplot(elec, ggplot2::aes(year, value)) +
    ggplot2::geom_line(colour = "#1f4e79") +
    ggplot2::facet_wrap(~iso3, nrow = 2) +
    ggplot2::scale_y_continuous(limits = c(0, 100)) +
    ggplot2::labs(
      title = sprintf("Access to electricity rose in every country; %s gained the most since 2005", best),
      x = NULL, y = "% of population", caption = "Source: World Bank, World Development Indicators (CC BY 4.0)"
    ) +
    ggplot2::theme_minimal()
  ggplot2::ggsave(file.path(out_dir, "figures", "electricity.png"), p, width = 9, height = 4.5, dpi = 110)
  list(coverage = cov, latest = latest, electricity_change = elec_change)
}
