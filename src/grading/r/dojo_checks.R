# DataDojo R harness.
#
# Runs user and reference code in isolated environments, captures output,
# tables and plots, serializes objects to canonical JSON, and extracts
# ggplot2 structure. Loaded once into webR (browser or Node validation).

.dojo <- new.env()
.dojo$envs <- new.env()
.dojo$plots <- new.env()
.dojo$max_rows <- 20L
.dojo$print_plots <- TRUE

.dojo_new_env <- function(id) {
  assign(id, new.env(parent = globalenv()), envir = .dojo$envs)
  assign(id, list(), envir = .dojo$plots)
  invisible(TRUE)
}

.dojo_drop_env <- function(id) {
  if (exists(id, envir = .dojo$envs, inherits = FALSE)) rm(list = id, envir = .dojo$envs)
  if (exists(id, envir = .dojo$plots, inherits = FALSE)) rm(list = id, envir = .dojo$plots)
  invisible(TRUE)
}

.dojo_get_env <- function(id) get(id, envir = .dojo$envs, inherits = FALSE)

.dojo_json <- function(x) {
  as.character(jsonlite::toJSON(x, auto_unbox = TRUE, null = "null", na = "null", digits = NA, force = TRUE))
}

.dojo_cell <- function(v) {
  s <- format(v)
  ifelse(nchar(s) > 60, paste0(substr(s, 1, 57), "..."), s)
}

.dojo_table <- function(df) {
  head_df <- utils::head(as.data.frame(df), .dojo$max_rows)
  rows <- lapply(seq_len(nrow(head_df)), function(i) {
    I(vapply(head_df, function(col) {
      v <- col[[i]]
      if (length(v) == 1 && is.na(v)) "NA" else .dojo_cell(v)
    }, character(1)))
  })
  list(
    columns = I(names(df)),
    dtypes = I(vapply(df, function(col) class(col)[1], character(1))),
    rows = rows,
    nrow = nrow(df),
    ncol = ncol(df)
  )
}

# Evaluates code expression by expression so errors carry a line number.
.dojo_run <- function(code, id) {
  env <- .dojo_get_env(id)
  res <- list(error = NULL, tables = list())
  exprs <- tryCatch(parse(text = code, keep.source = TRUE), error = function(e) e)
  if (inherits(exprs, "error")) {
    msg <- conditionMessage(exprs)
    line <- suppressWarnings(as.integer(sub("^<text>:([0-9]+):.*", "\\1", strsplit(msg, "\n")[[1]][1])))
    res$error <- list(type = "ParseError", message = msg, line = if (is.na(line)) NULL else line)
    return(.dojo_json(res))
  }
  if (requireNamespace("ggplot2", quietly = TRUE) && "ggplot2" %in% loadedNamespaces()) {
    try(ggplot2::set_last_plot(NULL), silent = TRUE)
  }
  srcrefs <- attr(exprs, "srcref")
  for (i in seq_along(exprs)) {
    line <- if (!is.null(srcrefs)) srcrefs[[i]][1] else NA
    ok <- tryCatch({
      vis <- withCallingHandlers(
        withVisible(eval(exprs[[i]], envir = env)),
        packageStartupMessage = function(m) invokeRestart("muffleMessage")
      )
      if (vis$visible && !is.null(vis$value)) {
        v <- vis$value
        if (is.data.frame(v)) {
          res$tables[[length(res$tables) + 1]] <- .dojo_table(v)
        } else if (inherits(v, "ggplot") || inherits(v, "ggplot2::ggplot")) {
          .dojo_record_plot(id, v)
          if (isTRUE(.dojo$print_plots)) print(v)
        } else {
          print(v)
        }
      }
      TRUE
    }, error = function(e) {
      call <- conditionCall(e)
      msg <- conditionMessage(e)
      type <- if (class(e)[1] %in% c("simpleError", "rlang_error")) "Error" else class(e)[1]
      res$error <<- list(type = type, message = msg, line = line)
      FALSE
    })
    if (!ok) break
  }
  # Plots built but never printed still count for plot checks.
  if ("ggplot2" %in% loadedNamespaces()) {
    lp <- tryCatch(ggplot2::last_plot(), error = function(e) NULL)
    if (!is.null(lp)) .dojo_record_plot(id, lp, only_if_new = TRUE)
  }
  .dojo_json(res)
}

.dojo_record_plot <- function(id, p, only_if_new = FALSE) {
  plots <- get(id, envir = .dojo$plots, inherits = FALSE)
  if (only_if_new && length(plots) > 0 && identical(attr(plots[[length(plots)]], "obj"), p)) return(invisible())
  spec <- tryCatch(.dojo_plot_spec(p), error = function(e) list(library = "ggplot2", error = conditionMessage(e)))
  attr(spec, "obj") <- p
  plots[[length(plots) + 1]] <- spec
  assign(id, plots, envir = .dojo$plots)
  invisible()
}

# ---------------------------------------------------------------------------
# Canonical serialization
# ---------------------------------------------------------------------------

.dojo_dtype <- function(x) {
  if (is.factor(x)) return("category")
  if (inherits(x, "Date")) return("date")
  if (inherits(x, "POSIXt")) return("datetime")
  if (inherits(x, "difftime")) return("float")
  if (is.logical(x)) return("bool")
  if (is.integer(x)) return("int")
  if (is.numeric(x)) return("float")
  if (is.character(x)) return("str")
  "other"
}

.dojo_values <- function(x, dtype) {
  if (dtype == "category") return(I(as.character(x)))
  if (dtype == "date") return(I(ifelse(is.na(x), NA_character_, format(x, "%Y-%m-%d"))))
  if (dtype == "datetime") {
    utc <- as.POSIXct(x, tz = "UTC")
    s <- ifelse(format(utc, "%H:%M:%S", tz = "UTC") == "00:00:00",
                format(utc, "%Y-%m-%d", tz = "UTC"), format(utc, "%Y-%m-%dT%H:%M:%S", tz = "UTC"))
    return(I(ifelse(is.na(x), NA_character_, s)))
  }
  if (dtype %in% c("int", "float")) {
    v <- as.numeric(x)
    # Fast path: a plain numeric vector, NA and NaN become null. Lists are only needed for infinities.
    if (!any(is.infinite(v))) {
      v[is.nan(v)] <- NA
      return(I(v))
    }
    out <- as.list(v)
    out[is.nan(v) | is.na(v)] <- list(NULL)
    out[is.infinite(v) & v > 0] <- list("Inf")
    out[is.infinite(v) & v < 0] <- list("-Inf")
    return(out)
  }
  if (dtype == "other") return(I(vapply(x, function(e) paste(format(e), collapse = " "), character(1))))
  I(x)
}

.dojo_canon <- function(x, depth = 0) {
  if (depth > 4) return(list(type = "other", class = class(x)[1], repr = "nested too deep"))
  if (is.data.frame(x)) {
    cols <- lapply(names(x), function(n) {
      col <- x[[n]]
      if (is.list(col) && !is.data.frame(col)) {
        return(list(name = n, dtype = "other", values = I(vapply(col, function(e) paste(format(e), collapse = " "), character(1)))))
      }
      dt <- .dojo_dtype(col)
      list(name = n, dtype = dt, values = .dojo_values(col, dt))
    })
    groups <- if (inherits(x, "grouped_df")) I(dplyr::group_vars(x)) else I(character(0))
    return(list(type = "dataframe", nrow = nrow(x), columns = cols, index_cols = I(character(0)), groups = groups))
  }
  if (is.matrix(x) && is.atomic(x)) {
    dt <- .dojo_dtype(as.vector(x))
    rows <- lapply(seq_len(nrow(x)), function(i) .dojo_values(x[i, ], dt))
    return(list(type = "matrix", dtype = dt, nrow = nrow(x), ncol = ncol(x), values = rows))
  }
  if (is.null(x)) return(list(type = "scalar", dtype = "null", value = NULL))
  if (is.atomic(x) || is.factor(x)) {
    dt <- .dojo_dtype(x)
    if (length(x) == 1 && is.null(names(x)) && !is.factor(x)) {
      v <- .dojo_values(x, dt)
      return(list(type = "scalar", dtype = dt, value = if (is.list(v)) v[[1]] else unclass(v)[1]))
    }
    return(list(type = "vector", dtype = dt, values = .dojo_values(x, dt), names = if (is.null(names(x))) NULL else I(names(x))))
  }
  if (is.list(x) && !is.object(x)) {
    return(list(type = "list", names = if (is.null(names(x))) NULL else I(names(x)),
                items = lapply(unname(x), .dojo_canon, depth = depth + 1)))
  }
  if (inherits(x, "ggplot") || inherits(x, "gg")) return(list(type = "other", class = "ggplot", repr = "<ggplot object>"))
  if (is.function(x)) return(list(type = "other", class = "function", repr = paste(deparse(x), collapse = "\n")))
  list(type = "other", class = class(x)[1], repr = paste(utils::head(utils::capture.output(print(x)), 15), collapse = "\n"))
}

.dojo_serialize <- function(id, names_json) {
  env <- .dojo_get_env(id)
  nms <- jsonlite::fromJSON(names_json)
  out <- list()
  for (n in nms) {
    if (!exists(n, envir = env, inherits = FALSE)) {
      out[[n]] <- list(type = "missing")
      next
    }
    obj <- get(n, envir = env, inherits = FALSE)
    c <- tryCatch(.dojo_canon(obj), error = function(e) list(type = "other", class = class(obj)[1], repr = conditionMessage(e)))
    c$class <- class(obj)[1]
    c$classes <- I(class(obj))
    out[[n]] <- c
  }
  if (length(out) == 0) return("{}")
  .dojo_json(out)
}

# ---------------------------------------------------------------------------
# ggplot2 structure
# ---------------------------------------------------------------------------

.dojo_geom_name <- function(layer) {
  g <- tolower(sub("^Geom", "", class(layer$geom)[1]))
  s <- tolower(sub("^Stat", "", class(layer$stat)[1]))
  map <- c(col = "bar", path = "line", step = "line", boxplot = "box", ribbon = "area", density = "area",
           raster = "tile", rect = "tile", label = "text", hline = "refline", vline = "refline",
           abline = "refline", pointrange = "errorbar", linerange = "errorbar", crossbar = "errorbar",
           jitter = "point", count = "point", sf = "map", polygon = "map")
  geom <- if (g %in% names(map)) unname(map[g]) else g
  aliases <- c(g)
  if (s == "bin") aliases <- c(aliases, "histogram")
  if (g == "smooth" || s == "smooth") aliases <- c(aliases, "line")
  if (g == "density") aliases <- c(aliases, "density")
  if (g == "col") aliases <- c(aliases, "col")
  if (inherits(layer$position, "PositionJitter")) aliases <- c(aliases, "jitter")
  list(geom = geom, aliases = I(unique(aliases)))
}

.dojo_aes <- function(mapping) {
  if (is.null(mapping) || length(mapping) == 0) return(structure(list(), names = character(0)))
  out <- lapply(mapping, function(q) rlang::as_label(q))
  names(out) <- sub("^color$", "colour", names(mapping))
  out
}

.dojo_plot_spec <- function(p) {
  base_aes <- .dojo_aes(p$mapping)
  layers <- lapply(unname(p$layers), function(l) {
    gn <- .dojo_geom_name(l)
    aes <- base_aes
    if (isTRUE(l$inherit.aes) || is.null(l$inherit.aes)) aes <- base_aes else aes <- list()
    la <- .dojo_aes(l$mapping)
    for (n in names(la)) aes[[n]] <- la[[n]]
    list(geom = gn$geom, aliases = gn$aliases, aes = if (length(aes)) aes else structure(list(), names = character(0)), count = 1, axis = 0)
  })
  facet_cls <- class(p$facet)[1]
  facets <- character(0)
  if (facet_cls %in% c("FacetWrap", "FacetGrid")) {
    pr <- p$facet$params
    facets <- c(names(pr$facets), names(pr$rows), names(pr$cols))
  }
  labs <- p$labels
  if (is.null(labs)) labs <- list()
  lab_names <- intersect(names(labs), c("title", "subtitle", "x", "y", "caption", "colour", "color", "fill"))
  labels <- list()
  for (n in lab_names) {
    v <- labs[[n]]
    if (!is.null(v) && !inherits(v, "waiver") && is.character(v) && nzchar(v)) labels[[sub("^color$", "colour", n)]] <- v
  }
  scales <- list()
  for (s in p$scales$scales) {
    tr <- s$trans
    if (is.null(tr)) tr <- tryCatch(s$transformation, error = function(e) NULL)
    nm <- if (!is.null(tr) && !is.null(tr$name)) tr$name else class(s)[1]
    nm <- sub("^log-10$", "log10", nm)
    for (a in s$aesthetics) if (a %in% c("x", "y", "colour", "fill", "size")) scales[[a]] <- nm
  }
  list(
    library = "ggplot2",
    axes = 1,
    layers = layers,
    facets = I(facets),
    labels = if (length(labels)) labels else structure(list(), names = character(0)),
    scales = if (length(scales)) scales else structure(list(), names = character(0)),
    coord_flip = inherits(p$coordinates, "CoordFlip")
  )
}

.dojo_plot_specs <- function(id, object = "") {
  if (nzchar(object)) {
    env <- .dojo_get_env(id)
    if (!exists(object, envir = env, inherits = FALSE)) return("[]")
    p <- get(object, envir = env, inherits = FALSE)
    if (!(inherits(p, "ggplot") || inherits(p, "ggplot2::ggplot"))) return("[]")
    return(.dojo_json(list(.dojo_plot_spec(p))))
  }
  plots <- get(id, envir = .dojo$plots, inherits = FALSE)
  if (length(plots) == 0) return("[]")
  .dojo_json(lapply(plots, function(s) { attr(s, "obj") <- NULL; s }))
}

# ---------------------------------------------------------------------------
# Custom checks
# ---------------------------------------------------------------------------

.dojo_custom <- function(user_id, sol_id, code, user_code) {
  ns <- new.env(parent = globalenv())
  ns$user <- .dojo_get_env(user_id)
  ns$sol <- if (exists(sol_id, envir = .dojo$envs, inherits = FALSE)) .dojo_get_env(sol_id) else new.env()
  ns$user_code <- user_code
  ns$passed <- FALSE
  ns$message <- ""
  r <- tryCatch({
    utils::capture.output(eval(parse(text = code), envir = ns))
    list(passed = isTRUE(ns$passed), message = as.character(ns$message)[1])
  }, error = function(e) list(passed = FALSE, message = paste("Check could not run:", conditionMessage(e))))
  .dojo_json(r)
}
