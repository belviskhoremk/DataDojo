# Functions for the West Africa briefing. Replace each stop() with an implementation.

read_wdi <- function(path) {
  stop("Implement read_wdi()")
}

coverage <- function(wdi, years = 2000:2023) {
  stop("Implement coverage()")
}

latest_value <- function(wdi, code) {
  stop("Implement latest_value()")
}

change_between <- function(wdi, code, from, to) {
  stop("Implement change_between()")
}

run_analysis <- function(raw_path = "data/raw/wdi_long.csv", out_dir = "outputs") {
  stop("Implement run_analysis()")
}
