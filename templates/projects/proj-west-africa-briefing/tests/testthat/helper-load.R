suppressPackageStartupMessages({
  library(dplyr)
  library(tidyr)
  library(ggplot2)
})
root <- normalizePath(file.path("..", ".."))
for (f in list.files(file.path(root, "R"), pattern = "\\.R$", full.names = TRUE)) source(f)
fixture <- file.path(root, "tests", "fixtures", "wdi_long.csv")
