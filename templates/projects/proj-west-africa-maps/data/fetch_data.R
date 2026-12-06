# Download the data for the West Africa maps project into data/raw/.
#
# 1. Country boundaries: Natural Earth, Admin 0 countries at 1:110 million (public domain).
#    https://www.naturalearthdata.com/downloads/110m-cultural-vectors/
# 2. Indicators: World Bank World Development Indicators API (CC BY 4.0).
#    Attribute: The World Bank, World Development Indicators. https://data.worldbank.org/
#    Access to electricity (EG.ELC.ACCS.ZS), population (SP.POP.TOTL), under-5 mortality (SH.DYN.MORT)
#    for the 15 ECOWAS members, 2000 to 2023.

dir.create("data/raw", recursive = TRUE, showWarnings = FALSE)

ne_zip <- "data/raw/ne_110m_admin_0_countries.zip"
if (!file.exists(ne_zip)) {
  download.file("https://naciscdn.org/naturalearth/110m/cultural/ne_110m_admin_0_countries.zip", ne_zip, mode = "wb")
  unzip(ne_zip, exdir = "data/raw/ne_110m_admin_0_countries")
}

ecowas <- c("BEN", "BFA", "CIV", "CPV", "GHA", "GIN", "GMB", "GNB", "LBR", "MLI", "NER", "NGA", "SEN", "SLE", "TGO")
indicators <- c("EG.ELC.ACCS.ZS", "SP.POP.TOTL", "SH.DYN.MORT")

fetch_indicator <- function(ind) {
  url <- sprintf("https://api.worldbank.org/v2/country/%s/indicator/%s?format=json&per_page=20000&date=2000:2023",
                 paste(ecowas, collapse = ";"), ind)
  d <- jsonlite::fromJSON(url)[[2]]
  data.frame(iso3 = d$countryiso3code, year = as.integer(d$date), indicator = ind, value = d$value)
}

wdi <- do.call(rbind, lapply(indicators, fetch_indicator))
write.csv(wdi, "data/raw/indicators_long.csv", row.names = FALSE, na = "")
message("Wrote ", nrow(wdi), " rows to data/raw/indicators_long.csv")
