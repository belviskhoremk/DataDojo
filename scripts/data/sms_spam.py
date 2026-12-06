# /// script
# dependencies = ["pandas>=2.2"]
# ///
"""UCI SMS Spam Collection (CC BY 4.0): 5,574 English SMS messages labelled ham or spam.
Digit runs that look like phone numbers are masked so no personal contact details are bundled."""
import io, re, sys, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from _common import fetch, write_dataset
import pandas as pd

URL = "https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip"
z = zipfile.ZipFile(io.BytesIO(fetch(URL, "sms_spam_collection.zip")))
rows = [line.split("\t", 1) for line in z.read("SMSSpamCollection").decode("utf-8").splitlines() if line.strip()]
df = pd.DataFrame(rows, columns=["label", "text"])
assert set(df["label"]) == {"ham", "spam"}, set(df["label"])
# Mask runs of 5 or more digits (optionally split by spaces or dashes), in both classes alike.
PHONE = re.compile(r"\d(?:[\s-]?\d){4,}")
df["text"] = df["text"].str.replace(PHONE, "<NUM>", regex=True)
df.insert(0, "id", range(1, len(df) + 1))
write_dataset("sms-spam", {"messages.csv": df}, {
    "title": "SMS Spam Collection",
    "description": "5,574 English SMS messages, each labelled ham (legitimate) or spam. Spam comes from the UK Grumbletext forum; ham mostly from the NUS SMS Corpus (Singapore students) plus a few other public sources. Informal spelling, abbreviations and slang throughout.",
    "source_url": "https://archive.ics.uci.edu/dataset/228/sms+spam+collection",
    "license": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "attribution": "Almeida, T. & Hidalgo, J. (2011). SMS Spam Collection [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C5CC84",
    "processing": [
        "Read the tab-separated SMSSpamCollection file (label, raw message).",
        "Masked every run of 5 or more digits (allowing single spaces or dashes inside) as <NUM> in both classes, so phone numbers in personal messages are not redistributed; the masking is the same for ham and spam, so 'contains a long number' remains a fair feature.",
        "Added a row id.",
    ],
})
