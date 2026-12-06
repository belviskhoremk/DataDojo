# /// script
# dependencies = ["pandas>=2.2"]
# ///
"""Palmer penguins (CC0). Morphology of three penguin species, Palmer Archipelago, 2007 to 2009."""
import io, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _common import fetch, write_dataset
import pandas as pd

URL = "https://raw.githubusercontent.com/allisonhorst/palmerpenguins/main/inst/extdata/penguins.csv"
df = pd.read_csv(io.BytesIO(fetch(URL, "penguins.csv")))
write_dataset("penguins", {"penguins.csv": df}, {
    "title": "Palmer penguins",
    "description": "Bill, flipper and body mass measurements for 344 Adelie, Chinstrap and Gentoo penguins on three islands of the Palmer Archipelago, Antarctica (2007 to 2009). Contains genuine missing values.",
    "source_url": "https://allisonhorst.github.io/palmerpenguins/",
    "license": "CC0 1.0",
    "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
    "attribution": "Horst AM, Hill AP, Gorman KB (2020). palmerpenguins: Palmer Archipelago (Antarctica) penguin data. doi:10.5281/zenodo.3960218. Data collected by Dr. Kristen Gorman and the Palmer Station Antarctica LTER.",
    "processing": ["Downloaded the CSV shipped with the palmerpenguins R package. No changes."],
})
