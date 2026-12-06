# The world air route network

**Use case:** a flight network as a graph (DataDojo use case `flight-network-graph`). **Tracks:** A, C.
**Estimated time:** 8 to 12 hours.

## Context

A travel start-up based in Luxembourg wants to show customers how well connected their home airport is,
and which hubs matter for trips between Europe and West Africa. You will build the world's non-stop route
network from OpenFlights, find the hubs and the bridges, measure how much of the world is reachable from
Lomé and Luxembourg with one or two flights, and explain what the network can and cannot tell a traveller.

## Questions

1. Which airports have the most non-stop destinations? Which ones lie on the most shortest paths?
2. How many airports can you reach from Lomé (LFW) and from Luxembourg (LUX) with one flight? With two?
3. What is the route with the fewest flights between LUX and a West African capital, and through which hubs?
4. What does the route list miss (frequencies, seats, prices, routes added after 2014)?

## Data

`data/fetch_data.py` downloads `airports.dat` and `routes.dat` from OpenFlights (https://openflights.org,
Open Database License ODbL 1.0, attribution: OpenFlights.org). The files have no header and use `\N` for
missing values; the route data date from 2014. The tests use tiny files in the same format in
`tests/fixtures/`.

```bash
uv sync
uv run python data/fetch_data.py
uv run pytest
uv run python -m airnet.pipeline      # writes outputs/
quarto render report.qmd
```

## What to implement

- `src/airnet/data.py`: `read_airports`, `read_routes`, `route_edges` (non-stop routes between known airports,
  one row per directed pair).
- `src/airnet/graph.py`: `build_graph`, `hubs`, `reachable`, `fewest_flights`.
- `src/airnet/pipeline.py`: `run`.

## Deliverables

- All tests pass; `outputs/hubs.csv` and `outputs/reach.json` from one command.
- `report.qmd` rendered: hubs, reach from LFW and LUX, one map or diagram of the main corridors, limits.

## Milestones

1. Data: read both files, check the join between routes and airports (how many routes are lost, and why).
2. Graph: hubs by degree and betweenness; compare the two rankings.
3. Reach: one and two flights from LFW and LUX; fewest-flight routes to five West African capitals.
4. Report: findings, one figure, limits of route data.

## Rubric

Correctness (joins checked, directed edges, codeshares handled consciously), code quality (tests, one command),
figures (a readable map or ranked chart with a finding as title), reasoning (degree versus betweenness, what
"reachable" ignores), written conclusion (what the start-up can claim).

## Beyond the course

Weight edges by great-circle distance and compute shortest routes in kilometres; compute PageRank; or remove
the top hub and measure how reach changes (network resilience).
