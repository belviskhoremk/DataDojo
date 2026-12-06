# A flight network as a graph (Neo4j)

**Use case:** Flight network as a graph (DataDojo use case `flight-network-graph`).
**Tracks:** A (academic excellence). **Estimated time:** 8 to 10 hours.

## Context

A travel start-up wants to suggest itineraries with few connections and to understand which airports hold the
network together. You will load about 6,000 airports (those with an IATA code) and 67,000 routes from OpenFlights into Neo4j, write the
Cypher queries behind route search, compare hubs by degree and by PageRank-like importance, and write up when a
graph database is the right tool for this, and when it is not.

## Questions

1. Where can you fly directly from Lome (LFW)? With at most one connection?
2. What is the fewest number of flights from Luxembourg (LUX) to Lome?
3. Which airports are the biggest hubs by number of destinations? Why do they slow down some queries?
4. Should an airline be a property of ROUTE or a node of its own? Try both on one query and compare.
5. Which airports, if closed, would cut a region off (bridges and articulation points)? Answer with networkx on an
   export, and say why this is easier outside the database.

## Setup

You need Docker (with Compose) and [uv](https://docs.astral.sh/uv/).

```bash
docker compose up -d --wait          # Neo4j on bolt://localhost:7688 (browser: http://localhost:7475)
uv run python data/fetch_data.py     # downloads airports.dat and routes.dat from OpenFlights
uv run python -m flights.load        # loads them into Neo4j
uv run pytest                        # acceptance tests on the separate neo4j-test container
docker compose down                  # stop; add -v to delete the data volume
```

Log in to the Neo4j Browser with user `neo4j` and password `dojo-flights` (local only; change it if you expose
the ports).

## What to implement

All functions live in `src/flights/queries.py`; write each as one parameterised Cypher query.

| Function | Contract |
|---|---|
| `direct_destinations(session, iata)` | Distinct direct destinations, sorted. |
| `within_one_connection(session, iata)` | Reachable with one or two flights, excluding the origin. |
| `fewest_flights(session, src, dst)` | Shortest path length in flights, or None. |
| `top_hubs(session, n)` | Most distinct destinations, ties by code. |
| `airlines_between(session, src, dst)` | Airlines flying the direct route. |
| `add_route(session, src, dst, airline)` | Idempotent insert with MERGE. |

## Milestones

1. **Graph loaded**: constraint created, airports and routes in Neo4j, counts in the report.
2. **Route search**: direct, one connection, fewest flights.
3. **Hubs**: degree ranking, and PageRank computed outside the database (networkx) on an export.
4. **Modelling experiment**: airline as property versus node, with query and timing.
5. **Write-up**: a recommendation for the start-up, with the data's limits.

## Rubric

| Criterion | Excellent | Adequate |
|---|---|---|
| Correctness | All tests pass; results reproducible from a clean checkout. | Tests pass with minor manual steps. |
| Code quality | Parameterised queries, no string building, batched loads. | Works, with some string-built queries. |
| Figures | One honest figure (hub ranking or degree distribution on a log scale) whose title states the finding. | A readable figure with a descriptive title. |
| Reasoning | Model choices tested, not assumed; supernode and data-age limits discussed. | Choices stated without evidence. |
| Written conclusion | A clear recommendation on using a graph database here. | A summary without a recommendation. |

## Data and licence

Airports and routes come from [OpenFlights](https://openflights.org/data.php) under the Open Database License
(ODbL 1.0), with contents under the Database Contents License. Attribute OpenFlights.org and share any derived
database under the ODbL. OpenFlights asks for a separate licence for commercial use. The route data stopped
being updated in June 2014, so it describes the network as it was then. The data is not bundled with this pack.
The tests use a small invented network.
