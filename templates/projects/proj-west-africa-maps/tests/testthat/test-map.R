test_that("map_indicator builds an honest choropleth", {
  skip_if_not_installed("sf")
  shapes <- sf::st_sf(
    ISO_A3_EH = c("TGO", "BEN"),
    geometry = sf::st_sfc(
      sf::st_polygon(list(rbind(c(0, 6), c(1.5, 6), c(1.5, 11), c(0, 11), c(0, 6)))),
      sf::st_polygon(list(rbind(c(1.5, 6), c(3.5, 6), c(3.5, 12), c(1.5, 12), c(1.5, 6)))),
      crs = 4326
    )
  )
  values <- tibble::tibble(iso3 = c("TGO", "BEN"), value = c(59.2, 57))
  p <- map_indicator(shapes, values, c(0, 25, 50, 75, 100), "Most people in Togo and Benin now have electricity")
  expect_s3_class(p, "ggplot")
  expect_true(any(vapply(p$layers, function(l) inherits(l$geom, "GeomSf"), logical(1))))
  expect_match(p$labels$caption, "World Bank")
  expect_false(sf::st_is_longlat(sf::st_crs(p$coordinates$crs)))
})

test_that("the optional app parses", {
  expect_silent(parse(file.path(root, "app.R")))
})
