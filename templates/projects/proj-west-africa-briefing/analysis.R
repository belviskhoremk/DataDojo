# Runs the whole pipeline: source("analysis.R")
suppressPackageStartupMessages({
  library(dplyr)
  library(tidyr)
  library(ggplot2)
})
for (f in list.files("R", pattern = "\\.R$", full.names = TRUE)) source(f)
res <- run_analysis("data/raw/wdi_long.csv", "outputs")
print(res$coverage)
