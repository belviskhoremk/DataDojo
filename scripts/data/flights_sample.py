# /// script
# dependencies = ["pandas>=2.2", "pyreadr>=0.5"]
# ///
"""NYC flights 2013 (nycflights13, CC0; original data from the US Bureau of Transportation Statistics).
Bundles a seeded 10% sample of flights plus the full airlines, airports and planes lookup tables."""
import sys, tarfile, io, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _common import fetch, write_dataset
import pandas as pd
import pyreadr

URL = "https://cran.r-project.org/src/contrib/nycflights13_1.0.2.tar.gz"
raw = fetch(URL, "nycflights13_1.0.2.tar.gz")
tables = {}
with tarfile.open(fileobj=io.BytesIO(raw)) as tar, tempfile.TemporaryDirectory() as tmp:
    for name in ["flights", "airlines", "airports", "planes", "weather"]:
        member = tar.getmember(f"nycflights13/data/{name}.rda")
        p = Path(tmp) / f"{name}.rda"
        p.write_bytes(tar.extractfile(member).read())
        tables[name] = next(iter(pyreadr.read_r(str(p)).values()))

flights = tables["flights"].drop(columns=["time_hour"])
for c in ["year", "month", "day", "dep_time", "sched_dep_time", "arr_time", "sched_arr_time", "flight", "hour", "minute"]:
    flights[c] = flights[c].astype("Int64")
flights = flights.sample(frac=0.1, random_state=2013).sort_values(["month", "day", "sched_dep_time", "carrier", "flight"]).reset_index(drop=True)
planes = tables["planes"]
for c in ["year", "engines", "seats"]:
    planes[c] = planes[c].astype("Int64")
weather = tables["weather"].drop(columns=["time_hour"])
weather = weather[weather["origin"] == "JFK"].reset_index(drop=True)
for c in ["year", "month", "day", "hour"]:
    weather[c] = weather[c].astype("Int64")
write_dataset("flights-sample", {
    "flights.csv": flights,
    "airlines.csv": tables["airlines"],
    "airports.csv": tables["airports"],
    "planes.csv": planes,
    "weather.csv": weather,
}, {
    "title": "NYC flights 2013 (10% sample)",
    "description": "Departures from New York airports (EWR, JFK, LGA) in 2013 with delays, carriers, destinations and distances, plus lookup tables for airlines, airports and planes, and hourly weather at JFK. A relational dataset for joins and keys.",
    "source_url": "https://cran.r-project.org/package=nycflights13",
    "license": "CC0 1.0",
    "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
    "attribution": "Wickham H (2021). nycflights13: Flights that Departed NYC in 2013. Original data: US Bureau of Transportation Statistics and NOAA (weather).",
    "processing": [
        "Read the .rda files from the nycflights13 1.0.2 source package.",
        "flights: seeded 10% random sample (random_state 2013), time_hour column dropped (derivable from year, month, day, hour).",
        "weather: JFK rows only, time_hour dropped.",
        "airlines, airports and planes: unchanged.",
    ],
})
