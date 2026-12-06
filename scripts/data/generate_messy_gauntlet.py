# /// script
# dependencies = ["pandas>=2.2", "numpy>=1.26"]
# ///
"""Messy data gauntlet (seeded): real penguin and bike-sharing records with injected, documented problems.
Run after penguins.py and bike_sharing.py."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _common import DATA, write_dataset
import numpy as np
import pandas as pd

rng = np.random.default_rng(42)

# 1. Penguin field log: inconsistent labels, units, duplicates, impossible values, text numbers.
p = pd.read_csv(DATA / "penguins" / "penguins.csv").reset_index(names="sample_id")
p["sample_id"] = p["sample_id"].map(lambda i: f"PAL-{i + 1:04d}")
species_variants = {"Adelie": ["Adelie", "adelie", "Adélie", "ADELIE ", "Adelie Penguin"],
                    "Gentoo": ["Gentoo", "gentoo", " Gentoo"], "Chinstrap": ["Chinstrap", "chinstrap", "Chinstrap penguin"]}
p["species"] = [rng.choice(species_variants[s]) if rng.random() < 0.35 else s for s in p["species"]]
p["sex"] = p["sex"].replace({"male": "M", "female": "F"}).where(rng.random(len(p)) < 0.3, p["sex"])
mass_kg = rng.random(len(p)) < 0.06
p["body_mass"] = p["body_mass_g"].astype("object")
p.loc[mass_kg, "body_mass"] = (p.loc[mass_kg, "body_mass_g"] / 1000).round(2)
p.loc[rng.random(len(p)) < 0.02, "body_mass"] = -999
p["body_mass"] = p["body_mass"].astype(str).replace({"nan": "NA"})
p.loc[rng.random(len(p)) < 0.02, "body_mass"] = "unknown"
p["flipper_length_mm"] = p["flipper_length_mm"].astype("object")
p.loc[rng.random(len(p)) < 0.03, "flipper_length_mm"] = 0
p["date_recorded"] = pd.to_datetime(p["year"].astype(str) + "-11-01") + pd.to_timedelta(rng.integers(0, 40, len(p)), unit="D")
fmt = rng.random(len(p))
p["date_recorded"] = np.where(fmt < 0.7, p["date_recorded"].dt.strftime("%Y-%m-%d"), p["date_recorded"].dt.strftime("%d/%m/%Y"))
p = p.drop(columns=["body_mass_g", "year"])
dups = p.sample(9, random_state=1)
p = pd.concat([p, dups]).sample(frac=1, random_state=2).reset_index(drop=True)

# 2. Bike station log: gaps, a sensor stuck at a value, mixed percent/fraction humidity, a time-zone shift.
b = pd.read_csv(DATA / "bike-sharing" / "hour.csv")
b = b[b["yr"] == 1][["dteday", "hr", "cnt", "temp", "hum"]].copy()
b["timestamp"] = pd.to_datetime(b["dteday"]) + pd.to_timedelta(b["hr"], unit="h")
b = b.drop(columns=["dteday", "hr"])
b["temp_c"] = (b.pop("temp") * 41).round(1)
b["humidity"] = b.pop("hum")
pct = rng.random(len(b)) < 0.25
b.loc[pct, "humidity"] = (b.loc[pct, "humidity"] * 100).round(0)
stuck = b.index[(b["timestamp"] >= "2012-07-10") & (b["timestamp"] < "2012-07-13")]
b.loc[stuck, "temp_c"] = 21.3
drop = rng.choice(b.index, 120, replace=False)
b = b.drop(index=drop)
late = b["timestamp"] >= "2012-10-01"
b["timestamp"] = b["timestamp"].dt.strftime("%Y-%m-%dT%H:%M:%S")
b.loc[late, "timestamp"] = (pd.to_datetime(b.loc[late, "timestamp"]) + pd.Timedelta(hours=5)).dt.strftime("%Y-%m-%dT%H:%M:%SZ")
b = b[["timestamp", "cnt", "temp_c", "humidity"]].reset_index(drop=True)

write_dataset("messy-gauntlet", {"penguin_field_log.csv": p, "bike_station_log.csv": b}, {
    "title": "Messy data gauntlet",
    "description": "Real records with injected problems to find and fix. penguin_field_log: label variants, sex codes, mass in grams and kilograms, sentinel -999 and 'unknown', zero flipper lengths, two date formats, duplicated rows. bike_station_log (2012, hourly): missing hours, a temperature sensor stuck for three days, humidity as fraction or percent, and timestamps from October onward recorded in UTC with a Z suffix (5 hours ahead of local time).",
    "source_url": "scripts/data/generate_messy_gauntlet.py",
    "license": "CC0 1.0 (derived from CC0 penguins) and CC BY 4.0 (derived from UCI Bike Sharing)",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "attribution": "Derived from palmerpenguins (Horst, Hill, Gorman 2020) and UCI Bike Sharing (Fanaee-T 2013), with problems injected by DataDojo.",
    "processing": ["Problems injected with numpy default_rng(42); see the script for the exact list."],
    "synthetic": True,
})
