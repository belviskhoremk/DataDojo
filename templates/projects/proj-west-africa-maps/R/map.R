# The choropleth. Needs sf (optional): the test is skipped when sf is not installed.

#' Join `values` (iso3, value) onto the sf boundaries `shapes` (key ISO_A3_EH), classify `value` with
#' `breaks`, and return a ggplot choropleth with a title stating the finding, a caption crediting the
#' World Bank and Natural Earth, and coord_sf() in an equal-area projection (for example "ESRI:102022",
#' Africa Albers Equal Area Conic).
map_indicator <- function(shapes, values, breaks, title) {
  stop("Implement map_indicator()")
}
