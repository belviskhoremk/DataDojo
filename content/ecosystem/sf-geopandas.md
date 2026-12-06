---
id: eco-sf-geopandas
tool: sf and GeoPandas
category: geospatial
languages:
- both
reviewed: '2026-12-04'
equivalent: PostGIS, QGIS
url: https://r-spatial.github.io/sf/
beyond_course: true
---

Simple-features data frames with a geometry column: read shapefiles and GeoJSON, reproject, join by
location and draw maps (`geom_sf()` in ggplot2; `GeoDataFrame.plot()` in Python, see
https://geopandas.org/).

**Caveat:** always check the coordinate reference system before measuring distances or areas. Both are
used in local projects only in DataDojo.
