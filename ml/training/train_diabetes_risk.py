"""
Train a reproducible scikit-learn Logistic Regression pipeline for the Pima Indians Diabetes dataset.
Replaces physiological zero-encoded missing values with NaN before median imputation.
"""
import argparse
import json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = ["Pregnancies", "Glucose", "BloodPressure", "BMI", "DiabetesPedigreeFunction", "Age"]
ZERO_AS_MISSING = ["Glucose", "BloodPressure", "BMI"]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", required=True, type=Path, help="Path to local Pima diabetes CSV")
    parser.add_argument("--out-dir", default=Path("ml/artifacts"), type=Path)
    args = parser.parse_args()

    if not args.data.exists():
        raise SystemExit(f"Dataset file missing: {args.data}")

    df = pd.read_csv(args.data)
    X = df[FEATURES].copy()
    for col in ZERO_AS_MISSING:
        X[col] = X[col].replace(0, np.nan)
    y = df["Outcome"].astype(int)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )

    pipeline = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
        ("model", LogisticRegression(max_iter=1000, random_state=42)),
    ])

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_auc = cross_val_score(pipeline, X_train, y_train, cv=cv, scoring="roc_auc")

    pipeline.fit(X_train, y_train)
    probs = pipeline.predict_proba(X_test)[:, 1]
    preds = (probs >= 0.5).astype(int)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, args.out_dir / "pima_diabetes_logreg.joblib")
    metrics = {
        "dataset": "pima_diabetes",
        "cv_roc_auc_mean": float(cv_auc.mean()),
        "cv_roc_auc_std": float(cv_auc.std()),
        "holdout_roc_auc": float(roc_auc_score(y_test, probs)),
        "classification_report": classification_report(y_test, preds, output_dict=True),
    }
    (args.out_dir / "pima_diabetes_metrics.json").write_text(json.dumps(metrics, indent=2))
    print(f"Saved model and real metrics to {args.out_dir}")


if __name__ == "__main__":
    main()
