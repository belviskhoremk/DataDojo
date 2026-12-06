# Optional Shiny app (Beyond the course): choose an indicator and a year, see the map and a table.
# Run with shiny::runApp() after data/fetch_data.R. Needs the shiny and sf packages.
library(shiny)
library(dplyr)
for (f in list.files("R", pattern = "\\.R$", full.names = TRUE)) source(f)

wdi <- read_wdi("data/raw/indicators_long.csv")
shapes <- sf::st_read("data/raw/ne_110m_admin_0_countries", quiet = TRUE) |>
  dplyr::filter(.data$ISO_A3_EH %in% unique(wdi$iso3))

ui <- fluidPage(
  titlePanel("West Africa indicators"),
  sidebarLayout(
    sidebarPanel(
      selectInput("indicator", "Indicator", c("Access to electricity (%)" = "EG.ELC.ACCS.ZS",
                                              "Under-5 mortality (per 1,000)" = "SH.DYN.MORT")),
      sliderInput("from", "Latest value since", min = 2000, max = 2023, value = 2018, sep = "")
    ),
    mainPanel(plotOutput("map", height = 500), tableOutput("table"))
  )
)

server <- function(input, output) {
  values <- reactive(latest_value(wdi, input$indicator, input$from))
  output$map <- renderPlot({
    br <- if (input$indicator == "EG.ELC.ACCS.ZS") c(0, 25, 50, 75, 100) else c(0, 50, 100, 150, 250)
    map_indicator(shapes, values(), br, "Latest value by country")
  })
  output$table <- renderTable(values())
}

shinyApp(ui, server)
