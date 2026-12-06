# Download World Development Indicators from the World Bank API v2 into data/raw/wdi_long.csv.
# Source: https://data.worldbank.org/ (API docs: https://datahelpdesk.worldbank.org/knowledgebase/topics/125589)
# License: CC BY 4.0. Attribute: The World Bank, World Development Indicators.

countries <- c("TGO", "BEN", "GHA", "BFA", "NGA", "CIV", "SEN", "NER", "MLI", "LUX")
indicators <- c(
  "SP.POP.TOTL", "NY.GDP.PCAP.KD", "SP.DYN.LE00.IN", "SP.URB.TOTL.IN.ZS",
  "EG.ELC.ACCS.ZS", "IT.NET.USER.ZS", "SE.PRM.CMPT.ZS", "SH.DYN.MORT"
)

fetch_indicator <- function(code) {
  url <- sprintf(
    "https://api.worldbank.org/v2/country/%s/indicator/%s?format=json&date=2000:2023&per_page=2000",
    paste(countries, collapse = ";"), code
  )
  payload <- jsonlite::fromJSON(url, simplifyVector = TRUE)
  rows <- payload[[2]]
  data.frame(
    iso3 = rows$countryiso3code,
    year = as.integer(rows$date),
    indicator = code,
    value = rows$value
  )
}

dir.create("data/raw", recursive = TRUE, showWarnings = FALSE)
wdi <- do.call(rbind, lapply(indicators, function(code) {
  Sys.sleep(0.5)  # be polite to the API
  fetch_indicator(code)
}))
wdi <- wdi[order(wdi$iso3, wdi$indicator, wdi$year), ]
write.csv(wdi, "data/raw/wdi_long.csv", row.names = FALSE, na = "")
message("Wrote ", nrow(wdi), " rows to data/raw/wdi_long.csv")
