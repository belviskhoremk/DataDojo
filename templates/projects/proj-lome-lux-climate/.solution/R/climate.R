read_daily <- function(path) {
  readr::read_csv(path, show_col_types = FALSE) |>
    dplyr::mutate(date = as.Date(date),
                  year = as.integer(format(date, "%Y")),
                  month = as.integer(format(date, "%m")))
}

monthly_climatology <- function(daily) {
  daily |>
    dplyr::summarise(temp = mean(temperature_2m_mean, na.rm = TRUE),
                     precip = sum(precipitation_sum, na.rm = TRUE),
                     sun = sum(sunshine_hours, na.rm = TRUE),
                     days = dplyr::n(),
                     .by = c(city, year, month)) |>
    dplyr::summarise(temp_mean = weighted.mean(temp, days), precip_mm = mean(precip), sunshine_h = mean(sun),
                     .by = c(city, month)) |>
    dplyr::arrange(city, month)
}

seasonal_amplitude <- function(clim) {
  clim |> dplyr::summarise(amplitude = max(temp_mean) - min(temp_mean), .by = city)
}

annual_anomalies <- function(daily) {
  daily |>
    dplyr::summarise(temp_mean = mean(temperature_2m_mean, na.rm = TRUE), .by = c(city, year)) |>
    dplyr::mutate(anomaly = temp_mean - mean(temp_mean), .by = city) |>
    dplyr::arrange(city, year)
}

trend_per_decade <- function(anom) {
  anom |>
    dplyr::summarise(
      per_decade = 10 * coef(lm(temp_mean ~ year))[["year"]],
      se = 10 * summary(lm(temp_mean ~ year))$coefficients["year", "Std. Error"],
      .by = city
    )
}

run_analysis <- function(raw_path = "data/raw/daily.csv", out_dir = "outputs") {
  dir.create(file.path(out_dir, "figures"), recursive = TRUE, showWarnings = FALSE)
  daily <- read_daily(raw_path)
  clim <- monthly_climatology(daily)
  amp <- seasonal_amplitude(clim)
  anom <- annual_anomalies(daily)
  tr <- trend_per_decade(anom)
  readr::write_csv(clim, file.path(out_dir, "climatology.csv"))
  readr::write_csv(anom, file.path(out_dir, "anomalies.csv"))
  p <- ggplot2::ggplot(clim, ggplot2::aes(month, temp_mean, colour = city)) +
    ggplot2::geom_line(linewidth = 1) +
    ggplot2::geom_point() +
    ggplot2::scale_x_continuous(breaks = 1:12, labels = month.abb) +
    ggplot2::labs(
      title = sprintf("Luxembourg's seasons span %.0f °C, Lomé's only %.0f °C",
                      amp$amplitude[amp$city == "Luxembourg"], amp$amplitude[amp$city == "Lome"]),
      x = NULL, y = "Mean temperature (°C)", colour = NULL,
      caption = "Data: Open-Meteo.com (CC BY 4.0), ERA5 reanalysis, 2015 to 2024"
    ) +
    ggplot2::theme_minimal()
  ggplot2::ggsave(file.path(out_dir, "figures", "seasonal_cycle.png"), p, width = 7, height = 4, dpi = 110)
  list(climatology = clim, amplitude = amp, anomalies = anom, trend = tr)
}
