# /// script
# dependencies = ["pandas>=2.2"]
# ///
"""World Bank World Development Indicators (CC BY 4.0) for West African countries and Luxembourg, 2000 to 2023,
downloaded through the World Bank API v2. Bundled in long format (country, year, indicator, value)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _common import fetch_json, write_dataset
import pandas as pd

COUNTRIES = ["TGO", "BEN", "GHA", "BFA", "NGA", "CIV", "SEN", "NER", "MLI", "LUX"]
INDICATORS = {
    "SP.POP.TOTL": "Population, total",
    "NY.GDP.PCAP.KD": "GDP per capita (constant 2015 US$)",
    "SP.DYN.LE00.IN": "Life expectancy at birth (years)",
    "SP.URB.TOTL.IN.ZS": "Urban population (% of total)",
    "EG.ELC.ACCS.ZS": "Access to electricity (% of population)",
    "IT.NET.USER.ZS": "Individuals using the Internet (% of population)",
    "SE.PRM.CMPT.ZS": "Primary completion rate (% of relevant age group)",
    "SH.DYN.MORT": "Under-5 mortality rate (per 1,000 live births)",
}
rows = []
for code, label in INDICATORS.items():
    url = f"https://api.worldbank.org/v2/country/{';'.join(COUNTRIES)}/indicator/{code}?format=json&date=2000:2023&per_page=2000"
    meta, data = fetch_json(url, f"wdi_{code}.json")
    for d in data:
        rows.append({"iso3": d["countryiso3code"], "country": d["country"]["value"], "year": int(d["date"]),
                     "indicator": code, "indicator_name": label, "value": d["value"]})
df = pd.DataFrame(rows).sort_values(["iso3", "indicator", "year"]).reset_index(drop=True)
countries = df[["iso3", "country"]].drop_duplicates().reset_index(drop=True)
regions = {"LUX": "Europe"}
countries["region"] = countries["iso3"].map(lambda x: regions.get(x, "West Africa"))
indicators = pd.DataFrame([{"indicator": k, "indicator_name": v} for k, v in INDICATORS.items()])
write_dataset("wdi-west-africa", {
    "indicators_long.csv": df.drop(columns=["country", "indicator_name"]),
    "countries.csv": countries,
    "indicator_names.csv": indicators,
}, {
    "title": "Development indicators: West Africa and Luxembourg",
    "description": "Eight World Development Indicators (population, GDP per capita, life expectancy, urbanisation, electricity access, internet use, primary completion, child mortality) for Togo, Benin, Ghana, Burkina Faso, Nigeria, Côte d'Ivoire, Senegal, Niger, Mali and Luxembourg, 2000 to 2023, in long format with lookup tables. Missing values are genuine gaps in the source.",
    "source_url": "https://datacatalog.worldbank.org/search/dataset/0037712/World-Development-Indicators",
    "license": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "attribution": "World Bank, World Development Indicators, retrieved through the World Bank API v2.",
    "processing": ["Downloaded each indicator for the ten countries, 2000 to 2023, from api.worldbank.org/v2.", "Reshaped to one row per country, year and indicator; split country and indicator names into lookup tables."],
})
