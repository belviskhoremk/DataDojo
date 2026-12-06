# Download daily weather for Lomé and Luxembourg (2015 to 2024) from the Open-Meteo archive API.
# Docs: https://open-meteo.com/en/docs/historical-weather-api
# License: data CC BY 4.0 (https://open-meteo.com/en/licence). Attribute Open-Meteo and ERA5 (Copernicus/ECMWF).

cities <- list(Lome = c(6.1375, 1.2123), Luxembourg = c(49.6116, 6.1319))
vars <- paste(
  "temperature_2m_max", "temperature_2m_min", "temperature_2m_mean", "precipitation_sum",
  "relative_humidity_2m_mean", "wind_speed_10m_max", "sunshine_duration",
  sep = ","
)

fetch_city <- function(name, latlon) {
  url <- sprintf(
    "https://archive-api.open-meteo.com/v1/archive?latitude=%s&longitude=%s&start_date=2015-01-01&end_date=2024-12-31&daily=%s&timezone=auto",
    latlon[1], latlon[2], vars
  )
  d <- jsonlite::fromJSON(url)$daily
  out <- data.frame(city = name, date = d$time)
  for (v in setdiff(names(d), c("time", "sunshine_duration"))) out[[v]] <- d[[v]]
  out$sunshine_hours <- round(d$sunshine_duration / 3600, 2)
  out
}

dir.create("data/raw", recursive = TRUE, showWarnings = FALSE)
daily <- do.call(rbind, Map(fetch_city, names(cities), cities))
write.csv(daily, "data/raw/daily.csv", row.names = FALSE, na = "")
message("Wrote ", nrow(daily), " rows to data/raw/daily.csv")
