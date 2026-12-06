# /// script
# dependencies = ["pandas>=2.2", "openpyxl>=3.1"]
# ///
"""UCI Online Retail II (CC BY 4.0). A UK online gift shop's transactions, 2009 to 2011.
Customer IDs are anonymous numbers assigned by the source; there are no names or contact details.
Bundled: all transactions of a seeded random sample of 400 customers (plus a sample of guest
transactions without a customer ID), so per-customer analyses (RFM, cohorts) stay complete."""
import io, sys, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _common import fetch, write_dataset
import numpy as np
import pandas as pd

URL = "https://archive.ics.uci.edu/static/public/502/online+retail+ii.zip"
z = zipfile.ZipFile(io.BytesIO(fetch(URL, "online_retail_ii.zip")))
name = [n for n in z.namelist() if n.endswith(".xlsx")][0]
sheets = pd.read_excel(z.open(name), sheet_name=None, dtype={"Invoice": str, "StockCode": str})
df = pd.concat(sheets.values(), ignore_index=True)
df = df.rename(columns={"Customer ID": "CustomerID"})
rng = np.random.default_rng(502)
customers = df["CustomerID"].dropna().unique()
keep = set(rng.choice(customers, size=400, replace=False))
known = df[df["CustomerID"].isin(keep)]
guests = df[df["CustomerID"].isna()]
guest_invoices = rng.choice(guests["Invoice"].unique(), size=60, replace=False)
guests = guests[guests["Invoice"].isin(set(guest_invoices))]
out = pd.concat([known, guests]).sort_values(["InvoiceDate", "Invoice"]).reset_index(drop=True)
out["CustomerID"] = out["CustomerID"].astype("Int64")
out["InvoiceDate"] = out["InvoiceDate"].dt.strftime("%Y-%m-%d %H:%M:%S")
out = out[["Invoice", "StockCode", "Description", "Quantity", "InvoiceDate", "Price", "CustomerID", "Country"]]
write_dataset("online-retail-sample", {"transactions.csv": out}, {
    "title": "Online retail transactions (sample of customers)",
    "description": "Line items of invoices from a UK-based online gift shop, December 2009 to December 2011. Invoices starting with C are cancellations (negative quantities). About a fifth of lines have no customer ID. Realistic mess: returns, postage lines, manual adjustments, duplicated lines.",
    "source_url": "https://archive.ics.uci.edu/dataset/502/online+retail+ii",
    "license": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "attribution": "Chen, D. (2012). Online Retail II [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C5CG6D",
    "processing": [
        "Combined both yearly sheets of online_retail_ii.xlsx.",
        "Kept every transaction of 400 customers drawn at random (seed 502) and 60 random guest invoices without a customer ID.",
        "Renamed 'Customer ID' to CustomerID. Values are otherwise unchanged, including cancellations and errors.",
    ],
    "full_local_only": False,
})
