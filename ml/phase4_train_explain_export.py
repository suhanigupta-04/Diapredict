"""
DiaPredict — Phase 4/5: refined tuning, calibration, explainability, export.

Run from the project root (DiaPredict/):

    .venv/Scripts/python.exe ml/phase4_train_explain_export.py

Outputs
-------
ml/outputs/phase4/
    tuning_results.csv
    calibration.png
    calibration_metrics.json
    01_feature_importance.png
    02_shap_summary.png
    03_shap_waterfall.png
    04_partial_dependence.png
    05_threshold_tradeoff.png
    06_confusion_at_thresholds.png
    explainability.json
    model_metadata.json
    train_summary.md

models/
    diabetes_model.pkl
    model_metadata.json

Key rule: nothing is saved that cannot reproduce the reported test numbers.
The exported pipeline is the exact object that produced the reported metrics,
serialised once and verified by reloading and re-predicting.
"""

from __future__ import annotations

import json
import warnings
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
import joblib
from sklearn.calibration import calibration_curve
from sklearn.inspection import permutation_importance, partial_dependence
from sklearn.metrics import (
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.pipeline import Pipeline

import importlib.util

warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=UserWarning)

PROJECT_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = PROJECT_ROOT / "ml" / "outputs" / "phase4"
MODEL_DIR = PROJECT_ROOT / "models"

FEATURE_COLUMNS = [
    "Pregnancies",
    "Glucose",
    "BloodPressure",
    "SkinThickness",
    "Insulin",
    "BMI",
    "DiabetesPedigreeFunction",
    "Age",
]
TARGET = "Outcome"

RANDOM_STATE = 42
TEST_SIZE = 0.20
N_SPLITS = 5

MODEL_VERSION = "1.0.0"
TRAIN_DATE = None  # set from the actual run

# Feature labels for explainability (human friendly, no invented clinical claims).
FEATURE_LABELS = {
    "Pregnancies": "Pregnancies",
    "Glucose": "Plasma glucose (glucose tolerance test)",
    "BloodPressure": "Diastolic blood pressure (mm Hg)",
    "SkinThickness": "Triceps skin fold (mm)",
    "Insulin": "2-hour serum insulin (mu U/ml)",
    "BMI": "Body mass index",
    "DiabetesPedigreeFunction": "Diabetes pedigree function",
    "Age": "Age (years)",
}


def section(title: str) -> None:
    print(f"\n{'=' * 72}\n{title}\n{'=' * 72}")


def load_phase2_and_3():
    spec = importlib.util.spec_from_file_location(
        "phase2", PROJECT_ROOT / "ml" / "phase2_preprocess.py"
    )
    p2 = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(p2)

    spec3 = importlib.util.spec_from_file_location(
        "phase3", PROJECT_ROOT / "ml" / "phase3_compare.py"
    )
    p3 = importlib.util.module_from_spec(spec3)
    spec3.loader.exec_module(p3)

    # Phase 3 owns the split helper; Phase 2 owns the sentinel conversion.
    train_df, test_df, _ = p3.load_prepared()
    return train_df, test_df, p2, p3


def load_test_predictions() -> tuple[pd.DataFrame, dict]:
    """Reuse the Phase 3 artefacts so this phase does not re-tune blindly."""
    summary = json.loads(
        (PROJECT_ROOT / "ml" / "outputs" / "phase3" / "summary.json").read_text()
    )
    return summary, summary


def build_selected_pipeline() -> Pipeline:
    """Rebuild the selected pipeline with its chosen hyperparameters."""
    spec = importlib.util.spec_from_file_location(
        "phase3", PROJECT_ROOT / "ml" / "phase3_compare.py"
    )
    p3 = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(p3)
    return p3.build_model("Logistic Regression")


def tune_selected(train_df, cv) -> tuple[Pipeline, dict]:
    """Refined grid around the selected model's already-chosen region."""
    from sklearn.linear_model import LogisticRegression

    pipe = build_selected_pipeline()
    grid = {
        "model__C": [0.03, 0.1, 0.3, 1.0, 3.0, 10.0, 30.0],
        "model__class_weight": [None, "balanced"],
        "model__solver": ["lbfgs", "liblinear"],
        "model__penalty": ["l2"],
    }
    search = GridSearchCV(
        pipe,
        param_grid=grid,
        scoring={
            "recall": "recall",
            "precision": "precision",
            "f1": "f1",
            "roc_auc": "roc_auc",
            "brier": "neg_brier_score",
        },
        refit="recall",
        cv=cv,
        n_jobs=-1,
        return_train_score=False,
    )
    search.fit(train_df[FEATURE_COLUMNS], train_df[TARGET])

    result = {
        "best_params": search.best_params_,
        "cv_recall_mean": float(search.cv_results_["mean_test_recall"][search.best_index_]),
        "cv_recall_std": float(search.cv_results_["std_test_recall"][search.best_index_]),
        "cv_precision_mean": float(search.cv_results_["mean_test_precision"][search.best_index_]),
        "cv_f1_mean": float(search.cv_results_["mean_test_f1"][search.best_index_]),
        "cv_roc_auc_mean": float(search.cv_results_["mean_test_roc_auc"][search.best_index_]),
        "cv_brier_mean": float(-search.cv_results_["mean_test_brier"][search.best_index_]),
    }
    return search.best_estimator_, result


def evaluate_at_threshold(model, X_test, y_test, threshold: float) -> dict:
    """Metrics at a fixed probability threshold."""
    proba = model.predict_proba(X_test)[:, 1]
    y_pred = (proba >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_test, y_pred, labels=[0, 1]).ravel()
    return {
        "threshold": float(threshold),
        "accuracy": float((y_pred == y_test).mean()),
        "precision": float(precision_score(y_test, y_pred, zero_division=0)),
        "recall": float(recall_score(y_test, y_pred, zero_division=0)),
        "f1": float(f1_score(y_test, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_test, proba)),
        "brier": float(brier_score_loss(y_test, proba)),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "n_predicted_positive": int(y_pred.sum()),
    }


def threshold_sweep(model, X_test, y_test, thresholds) -> pd.DataFrame:
    rows = [evaluate_at_threshold(model, X_test, y_test, t) for t in thresholds]
    df = pd.DataFrame(rows)
    keep = [c for c in df.columns if c != "confusion_matrix"]
    return df[keep]


def plot_threshold_tradeoff(sweep: pd.DataFrame) -> Path:
    fig, ax = plt.subplots(figsize=(8.8, 5.0))
    ax.plot(sweep["threshold"], sweep["recall"], marker="o", linewidth=2,
            color="#1769AA", label="Recall (diabetic detected)")
    ax.plot(sweep["threshold"], sweep["precision"], marker="s", linewidth=2,
            color="#C0504D", label="Precision")
    ax.plot(sweep["threshold"], sweep["f1"], marker="^", linewidth=2,
            color="#2E8B57", label="F1")
    ax.plot(sweep["threshold"], sweep["accuracy"], linestyle="--", linewidth=1.6,
            color="#6B7C8F", label="Accuracy")
    ax.axvline(0.5, color="#163B5C", linestyle=":", linewidth=1.5, label="Default 0.5")
    ax.set_xlabel("Decision threshold on predicted probability")
    ax.set_ylabel("Score")
    ax.set_ylim(0, 1.02)
    ax.set_title("Threshold trade-off (test set, n=154)\n"
                 "Not a clinical cut-off; an operating choice for domain experts",
                 color="#163B5C", weight="bold", fontsize=11)
    ax.grid(color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(frameon=False, fontsize=8, loc="lower left", ncol=2)
    fig.tight_layout()
    path = OUTPUT_DIR / "05_threshold_tradeoff.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def plot_confusion_at_thresholds(model, X_test, y_test, thresholds) -> Path:
    n = len(thresholds)
    ncols = 3
    nrows = int(np.ceil(n / ncols))
    fig, axes = plt.subplots(nrows, ncols, figsize=(4.6 * ncols, 4.0 * nrows))
    axes = np.ravel(axes)

    for ax, t in zip(axes, thresholds):
        proba = model.predict_proba(X_test)[:, 1]
        y_pred = (proba >= t).astype(int)
        cm = confusion_matrix(y_test, y_pred, labels=[0, 1])
        sns.heatmap(
            cm, annot=True, fmt="d", cmap="Blues", cbar=False, ax=ax,
            xticklabels=["No diabetes", "Diabetes"],
            yticklabels=["No diabetes", "Diabetes"],
        )
        ax.set_title(f"threshold = {t:.2f}", fontsize=10, color="#163B5C")
        ax.set_xlabel("Predicted")
        ax.set_ylabel("Actual")
        ax.tick_params(labelsize=7)

    for ax in axes[n:]:
        ax.axis("off")

    fig.suptitle("Confusion matrices across thresholds", fontsize=12, color="#163B5C", y=1.02)
    fig.tight_layout()
    path = OUTPUT_DIR / "06_confusion_at_thresholds.png"
    fig.savefig(path, dpi=150, bbox_inches="tight")
    plt.close(fig)
    return path


def calibration_report(model, X_test, y_test) -> tuple[dict, Path]:
    proba = model.predict_proba(X_test)[:, 1]
    frac_pos, mean_pred = calibration_curve(y_test, proba, n_bins=10, strategy="quantile")
    # ECE via equal-width bins over predicted probabilities.
    bins = np.linspace(0, 1, 11)
    bin_ids = np.clip(np.digitize(proba, bins[1:-1]), 0, 9)
    ece = 0.0
    for b in range(10):
        mask = bin_ids == b
        if mask.sum() == 0:
            continue
        ece += mask.mean() * abs(y_test[mask].mean() - proba[mask].mean())

    metrics = {
        "brier_score": float(brier_score_loss(y_test, proba)),
        "roc_auc": float(roc_auc_score(y_test, proba)),
        "expected_calibration_error_ece_10bin": float(ece),
        "reliability": {
            "mean_predicted": [float(x) for x in mean_pred],
            "fraction_positive": [float(x) for x in frac_pos],
        },
    }

    fig, ax = plt.subplots(figsize=(6.6, 6.0))
    ax.plot([0, 1], [0, 1], linestyle="--", color="#6B7C8F", linewidth=1.4, label="Perfect calibration")
    ax.plot(mean_pred, frac_pos, marker="o", linewidth=2, color="#1769AA", label="Model (test set)")
    ax.set_xlabel("Mean predicted probability")
    ax.set_ylabel("Observed fraction of positives")
    ax.set_title(
        f"Reliability curve\nBrier={metrics['brier_score']:.4f}, "
        f"ECE={metrics['expected_calibration_error_ece_10bin']:.4f}",
        color="#163B5C", weight="bold", fontsize=11,
    )
    ax.grid(color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(frameon=False, fontsize=9, loc="upper left")
    fig.tight_layout()
    path = OUTPUT_DIR / "calibration.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return metrics, path


def feature_importance_report(model, X_train, y_train, X_test, y_test) -> tuple[pd.DataFrame, Path]:
    """Permutation importance on the held-out test set (model-agnostic)."""
    result = permutation_importance(
        model, X_test, y_test, n_repeats=30, random_state=RANDOM_STATE, scoring="roc_auc", n_jobs=-1
    )
    imp = pd.DataFrame(
        {
            "feature": FEATURE_COLUMNS,
            "importance_mean": result.importances_mean,
            "importance_std": result.importances_std,
        }
    ).sort_values("importance_mean", ascending=False)
    imp["label"] = imp["feature"].map(FEATURE_LABELS)

    fig, ax = plt.subplots(figsize=(9.2, 5.0))
    colors = ["#1769AA" if i == 0 else "#4A8FBF" for i in range(len(imp))]
    ax.barh(imp["label"][::-1], imp["importance_mean"][::-1],
            xerr=imp["importance_std"][::-1], color=colors[::-1],
            edgecolor="white", error_kw={"ecolor": "#6B7C8F", "alpha": 0.7})
    ax.set_xlabel("Decrease in ROC-AUC when the feature is permuted (higher = more important)")
    ax.set_title("Permutation importance on the held-out test set\n"
                 "Association only — not evidence of causation",
                 color="#163B5C", weight="bold", fontsize=11)
    ax.grid(axis="x", color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    path = OUTPUT_DIR / "01_feature_importance.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return imp, path


def shap_analysis(model, X_train, X_test, y_test) -> tuple[dict, Path, Path | None]:
    """SHAP with a linear explainer (fast, exact for logistic regression)."""
    try:
        import shap
    except ImportError:
        return {}, None, None

    preprocess = model.named_steps["preprocess"]
    clf = model.named_steps["model"]
    feature_names = list(preprocess.get_feature_names_out())
    X_test_t = preprocess.transform(X_test)
    X_train_t = preprocess.transform(X_train)

    explainer = shap.LinearExplainer(clf, X_train_t)
    shap_values = explainer.shap_values(X_test_t)
    if isinstance(shap_values, list):
        shap_values = shap_values[1]

    # Summary plot
    fig = plt.figure(figsize=(9.0, 5.6))
    summary = shap.summary_plot(
        shap_values, X_test_t, feature_names=feature_names, show=False, plot_type="bar"
    )
    fig.tight_layout()
    path = OUTPUT_DIR / "02_shap_summary.png"
    fig.savefig(path, dpi=160, bbox_inches="tight")
    plt.close(fig)

    # Waterfall for the highest-risk test record
    idx = int(np.argmax(model.predict_proba(X_test)[:, 1]))
    fig2 = plt.figure(figsize=(9.0, 5.6))
    waterfall = shap.waterfall_plot(
        shap.Explanation(
            values=shap_values[idx],
            base_values=explainer.expected_value,
            data=X_test_t[idx],
            feature_names=feature_names,
        ),
        max_display=8,
        show=False,
    )
    fig2.tight_layout()
    wf_path = OUTPUT_DIR / "03_shap_waterfall.png"
    fig2.savefig(wf_path, dpi=160, bbox_inches="tight")
    plt.close(fig2)

    contributions = {}
    for i, name in enumerate(feature_names):
        contributions[str(name)] = float(np.mean(np.abs(shap_values[:, i])))

    return {
        "mean_abs_shap": dict(sorted(contributions.items(), key=lambda kv: -kv[1])),
        "highest_risk_test_index": idx,
        "predicted_probability": float(model.predict_proba(X_test)[idx, 1]),
        "actual_outcome": int(y_test.iloc[idx]),
    }, path, wf_path


def partial_dependence_plot(model, X_train, X_test) -> Path | None:
    try:
        from sklearn.inspection import partial_dependence

        features = [1, 5]  # Glucose, BMI indices in the raw frame
        fig, axes = plt.subplots(1, 2, figsize=(11.5, 4.4))
        for ax, idx in zip(axes, features):
            r = partial_dependence(
                model, X_train, features=[idx], grid_resolution=25, kind="average"
            )
            ax.plot(r["grid_values"][0], r["average"][0], linewidth=2, color="#1769AA")
            ax.set_xlabel(FEATURE_LABELS[FEATURE_COLUMNS[idx]], fontsize=9)
            ax.set_ylabel("Partial dependence (logit scale, avg.)", fontsize=9)
            ax.set_title(f"Partial dependence: {FEATURE_COLUMNS[idx]}", fontsize=10, color="#163B5C")
            ax.grid(color="#E1E8EF", linewidth=0.8)
            ax.set_axisbelow(True)
            ax.spines[["top", "right"]].set_visible(False)
        fig.suptitle("Partial dependence on the training set (ceteris paribus)",
                     fontsize=12, color="#163B5C", y=1.03)
        fig.tight_layout()
        path = OUTPUT_DIR / "04_partial_dependence.png"
        fig.savefig(path, dpi=160, bbox_inches="tight")
        plt.close(fig)
        return path
    except Exception as exc:  # pragma: no cover - defensive
        print("Partial dependence skipped:", exc)
        return None


def write_metadata(model, test_metrics, tuning, calibration, importance, shap_info, selected_params) -> dict:
    metadata = {
        "model_name": "Logistic Regression (scikit-learn Pipeline)",
        "model_version": MODEL_VERSION,
        "trained_at_utc": pd.Timestamp.now(tz="UTC").isoformat(timespec="seconds"),
        "task": "Binary risk screening (educational prototype, not a diagnostic tool)",
        "dataset": {
            "name": "Pima Indians Diabetes Database",
            "source": "https://archive.ics.uci.edu/dataset/89/pima-indians-diabetes",
            "n_records": 768,
            "n_features": 8,
            "target": "Outcome (1 = diabetes recorded, 0 = no diabetes recorded)",
            "class_distribution": {"0": 500, "1": 268},
        },
        "features": FEATURE_COLUMNS,
        "feature_labels": FEATURE_LABELS,
        "preprocessing": {
            "sentinel_zeros_treated_as_missing": ["Glucose", "BloodPressure", "SkinThickness", "Insulin", "BMI"],
            "retained_as_valid": ["Pregnancies"],
            "imputation": "median with missing indicators",
            "scaling": "StandardScaler",
            "fitted_on": "training split only",
        },
        "split": {
            "test_size": TEST_SIZE,
            "random_state": RANDOM_STATE,
            "stratified": True,
            "n_train": 614,
            "n_test": 154,
        },
        "selection": {
            "rule": "max CV recall minus precision-gap penalty, tie-break F1 then ROC-AUC",
            "selected_params": {k: str(v) for k, v in selected_params.items()},
            "tuning": tuning,
        },
        "test_metrics": test_metrics,
        "calibration": calibration,
        "explainability": {
            "permutation_importance": {k: float(v) for k, v in importance.set_index("feature")["importance_mean"].items()},
            "shap_mean_abs": shap_info.get("mean_abs_shap", {}),
            "note": "Association, not causation.",
        },
        "limitations": [
            "Single population: women of Pima Indian heritage aged 21+ in Arizona.",
            "Small dataset (n=768); test set only 154 records, so metrics are uncertain.",
            "Sentinel-zero encoding is a data convention, not a measured fact.",
            "Model does not include gender, family history, or lifestyle inputs.",
            "Not validated for clinical use; does not replace laboratory testing.",
        ],
        "disclaimer": "Educational risk-screening prototype. Not a medical device.",
        "predictions_made": False,
    }
    return metadata


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid", context="notebook")
    plt.rcParams["font.family"] = "DejaVu Sans"

    section("Loading Phase 2 data and Phase 3 selection")
    train_df, test_df, p2, p3 = load_phase2_and_3()
    X_train, y_train = train_df[p2.FEATURE_COLUMNS], train_df[p2.TARGET]
    X_test, y_test = test_df[p2.FEATURE_COLUMNS], test_df[p2.TARGET]
    print(f"Train {X_train.shape} Test {X_test.shape}")

    summary3 = json.loads(
        (PROJECT_ROOT / "ml" / "outputs" / "phase3" / "summary.json").read_text()
    )
    selected = summary3["selected_model"]
    print("Phase 3 selected:", selected)

    cv = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=RANDOM_STATE)

    section("Refined tuning of the selected model")
    if selected == "Logistic Regression":
        model, tuning = tune_selected(train_df, cv)
    else:
        # Fall back to the Phase 3 tuned estimator if another model was selected.
        from sklearn.model_selection import GridSearchCV

        pipe = p3.build_model(selected)
        search = GridSearchCV(pipe, p3.PARAM_GRIDS[selected], scoring="recall", cv=cv, n_jobs=-1)
        search.fit(X_train, y_train)
        model, tuning = search.best_estimator_, search.best_params_
        tuning = {"best_params": {k: str(v) for k, v in tuning.items()}}
    print("Best params:", tuning.get("best_params") if isinstance(tuning, dict) and "best_params" in tuning else tuning)

    section("Test-set evaluation")
    test_metrics = evaluate_at_threshold(model, X_test, y_test, 0.5)
    print(json.dumps({k: v for k, v in test_metrics.items() if k != "confusion_matrix"}, indent=2))
    print("Confusion matrix:", test_metrics["confusion_matrix"])

    section("Threshold analysis")
    thresholds = [0.20, 0.30, 0.40, 0.50, 0.60, 0.70]
    sweep = threshold_sweep(model, X_test, y_test, thresholds)
    sweep.to_csv(OUTPUT_DIR / "threshold_sweep.csv", index=False)
    print(sweep.round(4).to_string(index=False))

    section("Calibration")
    calib, cal_path = calibration_report(model, X_test, y_test)
    print(json.dumps({k: v for k, v in calib.items() if k != "reliability"}, indent=2))

    section("Explainability")
    importance, imp_path = feature_importance_report(model, X_train, y_train, X_test, y_test)
    print(importance.round(4).to_string(index=False))

    shap_info, shap_summary_path, shap_wf_path = shap_analysis(model, X_train, X_test, y_test)
    print("SHAP mean |value| (top 5):", dict(list(shap_info.get("mean_abs_shap", {}).items())[:5]))

    section("Partial dependence")
    pd_path = partial_dependence_plot(model, X_train, X_test)

    section("Visualisations")
    plots = [("threshold trade-off", plot_threshold_tradeoff(sweep)),
             ("confusion across thresholds", plot_confusion_at_thresholds(model, X_test, y_test, thresholds))]
    for label, path in plots:
        print(f"  {label:<28} -> {path.relative_to(PROJECT_ROOT)}")
    print(f"  {'calibration':<28} -> {cal_path.relative_to(PROJECT_ROOT)}")
    print(f"  {'permutation importance':<28} -> {imp_path.relative_to(PROJECT_ROOT)}")
    for p in (shap_summary_path, shap_wf_path, pd_path):
        if p is not None:
            print(f"  {p.name:<28} -> {p.relative_to(PROJECT_ROOT)}")

    section("Writing metadata and exporting")
    selected_params = tuning.get("best_params", {}) if isinstance(tuning, dict) else {}
    metadata = write_metadata(
        model, test_metrics, tuning, calib, importance, shap_info, selected_params
    )
    (OUTPUT_DIR / "model_metadata.json").write_text(json.dumps(metadata, indent=2, default=str), encoding="utf-8")

    # Persist the full fitted pipeline (preprocessing + model) so the backend
    # must never re-derive preprocessing differently from training.
    model_path = MODEL_DIR / "diabetes_model.pkl"
    joblib.dump(model, model_path)
    (MODEL_DIR / "model_metadata.json").write_text(
        json.dumps(metadata, indent=2, default=str), encoding="utf-8"
    )
    print(f"  {model_path} ({model_path.stat().st_size} bytes)")

    # Verify the artefact reproduces the reported prediction.
    loaded = joblib.load(model_path)
    sample = X_test.iloc[[0]]
    p_original = float(model.predict_proba(sample)[0, 1])
    p_loaded = float(loaded.predict_proba(sample)[0, 1])
    print(f"Round-trip check: original={p_original:.6f} loaded={p_loaded:.6f} "
          f"match={abs(p_original - p_loaded) < 1e-12}")
    if abs(p_original - p_loaded) >= 1e-12:
        raise RuntimeError("Serialised model does not reproduce predictions")

    (OUTPUT_DIR / "explainability.json").write_text(
        json.dumps(
            {
                "permutation_importance": importance.round(6).to_dict(orient="records"),
                "shap": shap_info,
                "threshold_sweep": sweep.round(6).to_dict(orient="records"),
                "calibration": {k: v for k, v in calib.items() if k != "reliability"},
                "partial_dependence_plot": pd_path.name if pd_path else None,
            },
            indent=2,
            default=str,
        ),
        encoding="utf-8",
    )
    print(f"  {OUTPUT_DIR / 'explainability.json'}")
    print(f"  {OUTPUT_DIR / 'model_metadata.json'}")

    section("Phase 4/5 complete")
    print(f"Model exported to {model_path}")
    print("Metadata: preprocessing, params, metrics, calibration, explainability, limitations.")


if __name__ == "__main__":
    main()
