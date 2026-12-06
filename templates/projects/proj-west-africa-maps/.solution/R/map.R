map_indicator <- function(shapes, values, breaks, title) {
  d <- dplyr::left_join(shapes, values, by = c("ISO_A3_EH" = "iso3"))
  d$class <- classify_breaks(d$value, breaks)
  ggplot2::ggplot(d) +
    ggplot2::geom_sf(ggplot2::aes(fill = class), colour = "white", linewidth = 0.3) +
    ggplot2::scale_fill_brewer(palette = "YlGnBu", na.value = "grey85", drop = FALSE) +
    ggplot2::coord_sf(crs = "ESRI:102022") +
    ggplot2::labs(title = title, fill = NULL,
                  caption = "Data: World Bank WDI (CC BY 4.0). Boundaries: Natural Earth.") +
    ggplot2::theme_void()
}
