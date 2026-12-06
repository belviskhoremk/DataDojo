# Installs the packages this project needs. For a fully pinned environment, run renv::init()
# afterwards and commit renv.lock.
pkgs <- c("dplyr", "tidyr", "readr", "ggplot2", "jsonlite", "testthat", "scales")
missing <- setdiff(pkgs, rownames(installed.packages()))
if (length(missing)) install.packages(missing, repos = "https://cloud.r-project.org")
invisible(lapply(pkgs, requireNamespace))
message("Packages ready: ", paste(pkgs, collapse = ", "))
