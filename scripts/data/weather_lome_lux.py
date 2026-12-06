# /// script
# dependencies = ["pandas>=2.2"]
# ///
"""Daily weather for Lomé and Luxembourg City, 2015 to 2024, from the Open-Meteo historical weather API (CC BY 4.0)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _common import fetch_json, write_dataset
import pandas as pd

CITIES = {"Lome": (6.1375, 1.2123), "Luxembourg": (49.6116, 6.1319)}
VARS = "temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,relative_humidity_2m_mean,wind_speed_10m_max,sunshine_duration"
frames = []
for city, (lat, lon) in CITIES.items():
    url = (f"https://archive-api.open-meteo.com/v1/archive?latitude={lat}&longitude={lon}"
           f"&start_date=2015-01-01&end_date=2024-12-31&daily={VARS}&timezone=auto")
    d = fetch_json(url, f"openmeteo_{city}.json")["daily"]
    f = pd.DataFrame(d).rename(columns={"time": "date"})
    f.insert(0, "city", city)
    frames.append(f)
df = pd.concat(frames, ignore_index=True)
df["sunshine_hours"] = (df.pop("sunshine_duration") / 3600).round(2)
write_dataset("weather-lome-lux", {"daily.csv": df}, {
    "title": "Daily weather in Lomé and Luxembourg, 2015 to 2024",
    "description": "Daily maximum, minimum and mean temperature (°C), precipitation (mm), mean relative humidity (%), maximum wind speed (km/h) and sunshine hours for Lomé (Togo) and Luxembourg City, from reanalysis-based historical weather.",
    "source_url": "https://open-meteo.com/en/docs/historical-weather-api",
    "license": "CC BY 4.0",
    "license_url": "https://open-meteo.com/en/licence",
    "attribution": "Weather data by Open-Meteo.com (https://open-meteo.com/), based on ERA5 and other reanalysis data from the Copernicus Climate Change Service.",
    "processing": ["Downloaded daily variables from the Open-Meteo archive API with local time zones.", "Converted sunshine duration from seconds to hours."],
})
