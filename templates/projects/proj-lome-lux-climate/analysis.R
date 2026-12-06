# Runs the whole pipeline: source("analysis.R")
suppressPackageStartupMessages({
  library(dplyr)
  library(ggplot2)
})
for (f in list.files("R", pattern = "\\.R$", full.names = TRUE)) source(f)
res <- run_analysis("data/raw/daily.csv", "outputs")
print(res$amplitude)
print(res$trend)
