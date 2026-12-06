# /// script
# dependencies = ["pandas>=2.2"]
# ///
"""UCI Heart Disease, Cleveland processed subset (CC BY 4.0). Anonymised clinical records."""
import io, sys, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _common import fetch, write_dataset
import pandas as pd

URL = "https://archive.ics.uci.edu/static/public/45/heart+disease.zip"
z = zipfile.ZipFile(io.BytesIO(fetch(URL, "heart_disease.zip")))
cols = ["age", "sex", "cp", "trestbps", "chol", "fbs", "restecg", "thalach", "exang", "oldpeak", "slope", "ca", "thal", "num"]
df = pd.read_csv(z.open("processed.cleveland.data"), header=None, names=cols, na_values="?")
for c in ["age", "sex", "cp", "trestbps", "chol", "fbs", "restecg", "thalach", "exang", "slope", "num"]:
    df[c] = df[c].astype("Int64")
df["ca"] = df["ca"].astype("Int64")
df["thal"] = df["thal"].astype("Int64")
df["disease"] = (df["num"] > 0).astype(int)
write_dataset("heart-disease", {"cleveland.csv": df}, {
    "title": "Heart disease (Cleveland)",
    "description": "303 patients referred for angiography at the Cleveland Clinic with 13 clinical attributes (age, sex, chest pain type, resting blood pressure, cholesterol, maximum heart rate, ...). num is the diagnosis (0 none, 1 to 4 increasing severity); disease is num > 0. Codes: sex 1 male; cp 1 typical angina to 4 asymptomatic; thal 3 normal, 6 fixed defect, 7 reversible defect.",
    "source_url": "https://archive.ics.uci.edu/dataset/45/heart+disease",
    "license": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "attribution": "Janosi, A., Steinbrunn, W., Pfisterer, M., & Detrano, R. (1989). Heart Disease [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C52P4X",
    "processing": ["Read processed.cleveland.data with column names from the documentation; '?' as missing.", "Added disease = num > 0."],
})
