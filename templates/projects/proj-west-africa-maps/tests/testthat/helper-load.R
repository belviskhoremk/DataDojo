suppressPackageStartupMessages({
  library(dplyr)
  library(ggplot2)
})
root <- normalizePath(file.path("..", ".."))
for (f in list.files(file.path(root, "R"), pattern = "\\.R$", full.names = TRUE)) source(f)
fixture <- function(name) file.path(root, "tests", "fixtures", name)
