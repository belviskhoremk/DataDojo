# /// script
# dependencies = ["pandas>=2.2"]
# ///
"""UCI Bike Sharing (CC BY 4.0): Capital Bikeshare, Washington DC, 2011 and 2012, with weather."""
import io, sys, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _common import fetch, write_dataset
import pandas as pd

URL = "https://archive.ics.uci.edu/static/public/275/bike+sharing+dataset.zip"
z = zipfile.ZipFile(io.BytesIO(fetch(URL, "bike_sharing.zip")))
day = pd.read_csv(z.open("day.csv"))
hour = pd.read_csv(z.open("hour.csv"))
write_dataset("bike-sharing", {"day.csv": day, "hour.csv": hour}, {
    "title": "Bike sharing in Washington DC",
    "description": "Daily and hourly rental counts of the Capital Bikeshare system in 2011 and 2012, split into casual and registered users, with season, holiday, working day and weather. Temperatures are normalised (divide by 41 for Celsius in the source scale).",
    "source_url": "https://archive.ics.uci.edu/dataset/275/bike+sharing+dataset",
    "license": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "attribution": "Fanaee-T, H. (2013). Bike Sharing [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C5W894",
    "processing": ["Extracted day.csv and hour.csv from the UCI archive. No changes."],
})
