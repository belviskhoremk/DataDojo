# Installs the packages this project needs. For a fully pinned environment, run renv::init()
# afterwards and commit renv.lock. sf (maps) and shiny (the optional app) are optional: the tests that
# need them are skipped when they are not installed. sf needs the GDAL, GEOS and PROJ system libraries.
pkgs <- c("dplyr", "readr", "tidyr", "ggplot2", "jsonlite", "testthat")
optional <- c("sf", "shiny")
missing <- setdiff(pkgs, rownames(installed.packages()))
if (length(missing)) install.packages(missing, repos = "https://cloud.r-project.org")
for (p in setdiff(optional, rownames(installed.packages()))) {
  tryCatch(install.packages(p, repos = "https://cloud.r-project.org"),
           error = function(e) message("Optional package ", p, " could not be installed: ", conditionMessage(e)))
}
invisible(lapply(pkgs, requireNamespace))
message("Packages ready: ", paste(pkgs, collapse = ", "))
