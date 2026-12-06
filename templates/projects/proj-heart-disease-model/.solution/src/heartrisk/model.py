from __future__ import annotations

from sklearn.compose import make_column_transformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

CATEGORICAL: list[str] = ["cp", "restecg", "slope", "ca", "thal"]
NUMERIC: list[str] = ["age", "sex", "trestbps", "chol", "fbs", "thalach", "exang", "oldpeak"]


def build_model(C: float = 1.0) -> Pipeline:
    preprocess = make_column_transformer(
        (make_pipeline(SimpleImputer(strategy="most_frequent"), OneHotEncoder(handle_unknown="ignore")), CATEGORICAL),
        (make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), NUMERIC),
    )
    return make_pipeline(preprocess, LogisticRegression(C=C, max_iter=1000))
