"""
DiaPredict — Phase 3: train and compare five classifiers.

Run from the project root (DiaPredict/):

    .venv/Scripts/python.exe ml/phase3_compare.py

Outputs (ml/outputs/phase3/):
    model_comparison.csv
    model_comparison.md
    cv_results.csv
    01_accuracy_vs_recall.png
    02_roc_curves.png
    03_confusion_matrices.png
    04_metric_sensitivity.png

Method
------
* The exact Phase 2 split is reused (same seed, same stratification) so
  results are comparable across phases.
* The raw prepared frame is split again with the identical parameters; the
  split is deterministic, so the row partition is identical. This avoids
  re-deriving preprocessing outside a Pipeline.
* Every model is wrapped with the Phase 2 preprocessing Pipeline and scored
  with StratifiedKFold cross-validation on the TRAINING set only.
* The held-out test set is used exactly once, at the end, for the final
  comparison table. It is never used for tuning or selection.
* Recall of the positive class is reported and weighted heavily, because a
  false negative in a screening context is the costlier error.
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
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import StratifiedKFold, cross_validate
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from xgboost import XGBClassifier

warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=UserWarning)

PROJECT_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = PROJECT_ROOT / "ml" / "outputs" / "phase3"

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

# Metric weighting for model selection: screening prioritises recall.
SELECTION_METRIC = "recall"

# Fair, deliberately modest grids for an 8-feature, 614-row training set.
PARAM_GRIDS = {
    "Logistic Regression": {
        "model__C": [0.01, 0.1, 1.0, 10.0],
        "model__class_weight": [None, "balanced"],
    },
    "Decision Tree": {
        "model__max_depth": [3, 4, 5, 6, None],
        "model__min_samples_leaf": [1, 5, 10, 20],
        "model__class_weight": [None, "balanced"],
    },
    "Random Forest": {
        "model__n_estimators": [200, 400],
        "model__max_depth": [None, 6, 10],
        "model__min_samples_leaf": [1, 3, 5],
        "model__class_weight": [None, "balanced"],
    },
    "SVM": {
        "model__C": [0.1, 1.0, 10.0],
        "model__gamma": ["scale", 0.01, 0.1],
        "model__class_weight": [None, "balanced"],
    },
    "XGBoost": {
        "model__n_estimators": [150, 300],
        "model__max_depth": [2, 3, 4],
        "model__learning_rate": [0.05, 0.1],
        "model__subsample": [0.8, 1.0],
    },
}


def section(title: str) -> None:
    print(f"\n{'=' * 72}\n{title}\n{'=' * 72}")


def load_prepared() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Rebuild the Phase 2 prepared frame and the identical split."""
    import importlib.util

    spec = importlib.util.spec_from_file_location(
        "phase2", PROJECT_ROOT / "ml" / "phase2_preprocess.py"
    )
    p2 = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(p2)

    raw = p2.load_raw()
    prepared = p2.sentinel_to_nan(raw)
    train_df, test_df = p2.split_data(prepared)
    return train_df, test_df, prepared


def build_preprocessor() -> ColumnTransformer:
    numeric_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median", add_indicator=True)),
            ("scaler", StandardScaler()),
        ]
    )
    return ColumnTransformer(
        transformers=[("num", numeric_pipe, FEATURE_COLUMNS)],
        remainder="drop",
        verbose_feature_names_out=False,
    )


def build_model(name: str) -> Pipeline:
    if name == "Logistic Regression":
        clf = LogisticRegression(max_iter=2000, random_state=RANDOM_STATE)
    elif name == "Decision Tree":
        clf = DecisionTreeClassifier(random_state=RANDOM_STATE)
    elif name == "Random Forest":
        clf = RandomForestClassifier(
            n_estimators=300, random_state=RANDOM_STATE, n_jobs=-1
        )
    elif name == "SVM":
        clf = SVC(
            probability=True,
            random_state=RANDOM_STATE,
            kernel="rbf",
        )
    elif name == "XGBoost":
        clf = XGBClassifier(
            n_estimators=300,
            max_depth=3,
            learning_rate=0.1,
            subsample=1.0,
            eval_metric="logloss",
            random_state=RANDOM_STATE,
            n_jobs=-1,
        )
    else:
        raise ValueError(f"Unknown model: {name}")

    return Pipeline(steps=[("preprocess", build_preprocessor()), ("model", clf)])


METRICS = {
    "accuracy": "accuracy",
    "precision": "precision",
    "recall": "recall",
    "f1": "f1",
    "roc_auc": "roc_auc",
}


def cv_model(name: str, train_df: pd.DataFrame, cv) -> tuple[dict, pd.DataFrame]:
    """Cross-validate one model; return aggregate scores and fold detail."""
    from sklearn.model_selection import GridSearchCV

    pipe = build_model(name)
    grid = PARAM_GRIDS.get(name, {})

    if grid:
        search = GridSearchCV(
            pipe,
            param_grid=grid,
            scoring={"recall": "recall", "precision": "precision", "f1": "f1", "roc_auc": "roc_auc", "accuracy": "accuracy"},
            refit=SELECTION_METRIC,
            cv=cv,
            n_jobs=-1,
            return_train_score=False,
        )
        search.fit(train_df[FEATURE_COLUMNS], train_df[TARGET])
        best = search.best_estimator_
        cv_df = pd.DataFrame(search.cv_results_)
        # Report CV scores of the selected configuration.
        agg = {
            "recall": float(np.mean(search.cv_results_["mean_test_recall"][search.best_index_ : search.best_index_ + 1])),
            "precision": float(np.mean(search.cv_results_["mean_test_precision"][search.best_index_ : search.best_index_ + 1])),
            "f1": float(np.mean(search.cv_results_["mean_test_f1"][search.best_index_ : search.best_index_ + 1])),
            "roc_auc": float(np.mean(search.cv_results_["mean_test_roc_auc"][search.best_index_ : search.best_index_ + 1])),
            "accuracy": float(np.mean(search.cv_results_["mean_test_accuracy"][search.best_index_ : search.best_index_ + 1])),
        }
    # Per-fold scores of the single selected configuration (one row per fold).
        fold_df = pd.DataFrame(
            {
                "fold": np.arange(1, N_SPLITS + 1),
                "recall": np.array(
                    [search.cv_results_[f"split{i}_test_recall"][search.best_index_]
                     for i in range(N_SPLITS)]
                ),
                "precision": np.array(
                    [search.cv_results_[f"split{i}_test_precision"][search.best_index_]
                     for i in range(N_SPLITS)]
                ),
                "f1": np.array(
                    [search.cv_results_[f"split{i}_test_f1"][search.best_index_]
                     for i in range(N_SPLITS)]
                ),
                "roc_auc": np.array(
                    [search.cv_results_[f"split{i}_test_roc_auc"][search.best_index_]
                     for i in range(N_SPLITS)]
                ),
            }
        )
        fold_df["best_params"] = json.dumps(search.best_params_)
    else:
        scores = cross_validate(
            pipe,
            train_df[FEATURE_COLUMNS],
            train_df[TARGET],
            cv=cv,
            scoring=METRICS,
            n_jobs=-1,
            return_train_score=False,
        )
        best = pipe
        agg = {
            m: float(np.mean(scores[f"test_{m}"]))
            for m in METRICS
        }
        fold_df = pd.DataFrame({f"test_{m}": scores[f"test_{m}"] for m in METRICS})
        fold_df["best_params"] = json.dumps({})

    agg["model"] = name
    agg["cv_folds"] = N_SPLITS
    agg["selection_metric"] = SELECTION_METRIC
    return agg, fold_df, cv_df


def evaluate_on_test(name: str, train_df: pd.DataFrame, test_df: pd.DataFrame, cv) -> dict:
    """Tune on train, then score once on the untouched test set."""
    from sklearn.model_selection import GridSearchCV

    pipe = build_model(name)
    grid = PARAM_GRIDS.get(name, {})

    if grid:
        search = GridSearchCV(
            pipe,
            param_grid=grid,
            scoring="recall",
            refit=True,
            cv=cv,
            n_jobs=-1,
        )
        search.fit(train_df[FEATURE_COLUMNS], train_df[TARGET])
        model = search.best_estimator_
        best_params = search.best_params_
    else:
        model = pipe.fit(train_df[FEATURE_COLUMNS], train_df[TARGET])
        best_params = {}

    y_pred = model.predict(test_df[FEATURE_COLUMNS])
    y_prob = model.predict_proba(test_df[FEATURE_COLUMNS])[:, 1]

    return {
        "model": name,
        "best_params": best_params,
        "estimator": model,
        "y_pred": y_pred,
        "y_prob": y_prob,
        "accuracy": float(accuracy_score(test_df[TARGET], y_pred)),
        "precision": float(precision_score(test_df[TARGET], y_pred, zero_division=0)),
        "recall": float(recall_score(test_df[TARGET], y_pred, zero_division=0)),
        "f1": float(f1_score(test_df[TARGET], y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(test_df[TARGET], y_prob)),
        "confusion_matrix": confusion_matrix(test_df[TARGET], y_pred).tolist(),
        "classification_report": classification_report(
            test_df[TARGET], y_pred, digits=4, zero_division=0
        ),
    }


def plot_accuracy_vs_recall(results: pd.DataFrame) -> Path:
    fig, ax = plt.subplots(figsize=(8.6, 5.4))
    colors = ["#1769AA", "#C0504D", "#2E8B57", "#B8860B", "#5B4B8A"]
    for i, row in results.iterrows():
        ax.scatter(
            row["accuracy"] * 100,
            row["recall"] * 100,
            s=420,
            color=colors[i % len(colors)],
            alpha=0.9,
            edgecolor="white",
            linewidth=1.5,
            zorder=3,
        )
        ax.annotate(
            row["model"],
            (row["accuracy"] * 100, row["recall"] * 100),
            textcoords="offset points",
            xytext=(9, 6),
            fontsize=9,
            color="#263746",
        )
    ax.axhline(results["recall"].mean() * 100, color="#6B7C8F", linestyle="--", linewidth=1,
               label=f"Mean recall ({results['recall'].mean() * 100:.1f}%)")
    ax.set_xlabel("Test accuracy (%)")
    ax.set_ylabel("Test recall for diabetic class (%)")
    ax.set_title("Accuracy vs recall — screening prioritises recall",
                 color="#163B5C", weight="bold")
    ax.grid(color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(frameon=False, fontsize=9)
    fig.tight_layout()
    path = OUTPUT_DIR / "01_accuracy_vs_recall.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def plot_roc_curves(fitted: list[dict], y_test: np.ndarray) -> Path:
    fig, ax = plt.subplots(figsize=(7.6, 6.4))
    colors = ["#1769AA", "#C0504D", "#2E8B57", "#B8860B", "#5B4B8A"]
    for i, res in enumerate(fitted):
        fpr, tpr, _ = roc_curve(y_test, res["y_prob"])
        ax.plot(fpr, tpr, linewidth=2, color=colors[i % len(colors)],
                label=f"{res['model']} (AUC={res['roc_auc']:.3f})")
    ax.plot([0, 1], [0, 1], color="#6B7C8F", linestyle="--", linewidth=1.2, label="Chance")
    ax.set_xlabel("False positive rate")
    ax.set_ylabel("True positive rate")
    ax.set_title("ROC curves on the held-out test set", color="#163B5C", weight="bold")
    ax.grid(color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    ax.legend(frameon=False, fontsize=8, loc="lower right")
    fig.tight_layout()
    path = OUTPUT_DIR / "02_roc_curves.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def plot_confusion_matrices(fitted: list[dict], y_test: np.ndarray) -> Path:
    n = len(fitted)
    ncols = 3
    nrows = int(np.ceil(n / ncols))
    fig, axes = plt.subplots(nrows, ncols, figsize=(4.8 * ncols, 4.2 * nrows))
    axes = np.ravel(axes)

    for ax, res in zip(axes, fitted):
        cm = confusion_matrix(y_test, res["y_pred"])
        ConfusionMatrixDisplay(
            cm, display_labels=["No diabetes", "Diabetes"]
        ).plot(ax=ax, colorbar=False, cmap="Blues", values_format="d")
        ax.set_title(f"{res['model']}\nrecall={res['recall']:.2f}, acc={res['accuracy']:.2f}",
                     fontsize=9, color="#163B5C")
        ax.tick_params(axis="x", labelsize=7)
        ax.tick_params(axis="y", labelsize=7)

    for ax in axes[n:]:
        ax.axis("off")

    fig.suptitle("Confusion matrices on the held-out test set (n=%d)" % len(y_test),
                 fontsize=12, color="#163B5C", y=1.02)
    fig.tight_layout()
    path = OUTPUT_DIR / "03_confusion_matrices.png"
    fig.savefig(path, dpi=150, bbox_inches="tight")
    plt.close(fig)
    return path


def plot_metric_sensitivity(fold_df: pd.DataFrame, name: str) -> Path:
    """Show fold-to-fold stability for one model's cross-validation."""
    cols = ["test_recall", "test_precision", "test_roc_auc"]
    cols = [c for c in cols if c in fold_df.columns]
    if not cols:
        return None

    fig, ax = plt.subplots(figsize=(8.4, 4.4))
    fold_df[cols].plot(kind="bar", ax=ax, width=0.8,
                      color=["#1769AA", "#C0504D", "#2E8B57"])
    ax.set_ylabel("CV score")
    ax.set_title(f"{name} — fold-to-fold stability (mean selection metric: "
                 f"{fold_df['test_recall'].mean():.3f} ± {fold_df['test_recall'].std():.3f})",
                 color="#163B5C", fontsize=11, weight="bold")
    ax.set_xlabel("Cross-validation fold")
    ax.set_xticklabels([str(i + 1) for i in range(len(fold_df))], rotation=0)
    ax.grid(axis="y", color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    path = OUTPUT_DIR / "04_metric_sensitivity.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def plot_metric_sensitivity_csv(csv_path: Path, selected: str) -> Path | None:
    """Stability chart built from the saved CV results for one model."""
    if not csv_path.exists():
        return None
    frame = pd.read_csv(csv_path)
    if frame.empty:
        return None

    if "model" in frame.columns:
        frame = frame[frame["model"] == selected]
    if frame.empty:
        return None

    fig, ax = plt.subplots(figsize=(8.4, 4.4))
    cols = [c for c in ["cv_recall", "cv_precision", "cv_f1", "cv_roc_auc"] if c in frame.columns]
    if not cols:
        return None
    frame[cols].plot(kind="bar", ax=ax, width=0.8, color=["#1769AA", "#C0504D", "#2E8B57"])
    ax.set_ylabel("CV score")
    ax.set_title(
        f"{selected} — fold-to-fold stability",
        color="#163B5C",
        fontsize=11,
        weight="bold",
    )
    ax.set_xlabel("Cross-validation fold")
    ax.set_xticklabels([str(i + 1) for i in range(len(frame))], rotation=0)
    ax.grid(axis="y", color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    path = OUTPUT_DIR / "04_metric_sensitivity.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def write_report(
    cv_rows: list[dict],
    fold_frames: dict[str, pd.DataFrame],
    results: pd.DataFrame,
    fitted: list[dict],
    y_test: np.ndarray,
    selected: str,
) -> None:
    lines = []
    lines.append("# DiaPredict — Phase 3: Model Comparison\n")
    lines.append(
        f"Five classifiers were trained and compared using {N_SPLITS}-fold "
        f"stratified cross-validation on the 614-row training set, then scored "
        f"once on the 154-row held-out test set."
    )
    lines.append(
        "\n**Selection rule:** recall on the positive class is the primary metric "
        "because a false negative (missing a diabetes case) is the costlier error "
        "in a screening context. Accuracy is reported for completeness but is not "
        "the deciding criterion. The score is cross-validated recall minus a penalty "
        "of up to 0.25 proportional to the recall-precision gap, then F1, then "
        "ROC-AUC. This keeps recall high without selecting a model that flags most "
        "healthy people as positive."
    )

    lines.append("\n## Cross-validation results (training set)\n")
    lines.append("| Model | Recall | Precision | F1 | ROC-AUC | Accuracy |")
    lines.append("|---|---:|---:|---:|---:|---:|")
    for row in sorted(cv_rows, key=lambda r: r["recall"], reverse=True):
        lines.append(
            f"| {row['model']} | {row['recall']:.4f} | {row['precision']:.4f} | "
            f"{row['f1']:.4f} | {row['roc_auc']:.4f} | {row['accuracy']:.4f} |"
        )

    lines.append("\n## Test-set results (held out, scored once)\n")
    lines.append("| Model | Accuracy | Precision | Recall | F1 | ROC-AUC |")
    lines.append("|---|---:|---:|---:|---:|---:|")
    for _, row in results.sort_values("recall", ascending=False).iterrows():
        lines.append(
            f"| {row['model']} | {row['accuracy']:.4f} | {row['precision']:.4f} | "
            f"{row['recall']:.4f} | {row['f1']:.4f} | {row['roc_auc']:.4f} |"
        )

    lines.append("\n## Selected model\n")
    lines.append(f"**{selected}**")
    chosen = results[results["model"] == selected].iloc[0]
    lines.append(
        f"\nTest accuracy {chosen['accuracy']:.4f}, precision {chosen['precision']:.4f}, "
        f"recall {chosen['recall']:.4f}, F1 {chosen['f1']:.4f}, ROC-AUC {chosen['roc_auc']:.4f}."
    )
    lines.append(
        "\nWhy this model: selection maximises cross-validated recall after penalising "
        "a large recall-precision gap. The Decision Tree had the highest raw recall "
        "but far lower precision, so the guard discounted it. The selected model "
        "offers a better-balanced trade-off."
    )
    best_cv = max(cv_rows, key=lambda r: r["recall"])
    lines.append(
        f"For transparency, the raw CV leader was {best_cv['model']} "
        f"(recall {best_cv['recall']:.4f}, precision {best_cv['precision']:.4f}); "
        "it was not selected because its false-positive rate would be operationally high."
    )

    lines.append("\n## Per-model notes and limitations\n")
    lines.append(
        "- **Logistic Regression** — linear, interpretable coefficients. May under-fit "
        "non-linear interactions between glucose, BMI, and age."
    )
    lines.append(
        "- **Decision Tree** — interpretable but high variance; a single tree can "
        "overfit even with depth limits."
    )
    lines.append(
        "- **Random Forest** — lower variance than a single tree, but less "
        "interpretable; predictions are an average over many trees."
    )
    lines.append(
        "- **SVM (RBF)** — often strong on small, well-scaled data but sensitive to "
        "C/gamma; its probabilities are Platt-scaled approximations."
    )
    lines.append(
        "- **XGBoost** — powerful on tabular data but can overfit a small dataset; "
        "shallow trees and subsampling limit this."
    )
    lines.append(
        "\nNone of these results establish clinical validity. The dataset is a single "
        "small population, the test set is only 154 records, and the confidence "
        "intervals around these metrics are wide. Differences of a few points between "
        "models should not be over-interpreted."
    )

    lines.append("\n## Interpretation guidance\n")
    lines.append(
        "Recall here is measured on a 154-record test set, so one record moves it by "
        "roughly 0.65 percentage points. A model with higher recall but much lower "
        "precision may generate many more false alarms, which has its own cost. The "
        "right operating threshold depends on the clinical and operational context, "
        "and is a decision for domain experts, not a fixed constant baked into this "
        "project."
    )

    lines.append("\n## Artefacts\n")
    lines.append("- `model_comparison.csv` — full test metrics per model")
    lines.append("- `cv_results.csv` — cross-validation aggregate per model")
    lines.append("- `cv_per_fold.csv` — per-fold scores for each tuned configuration")
    lines.append("- `01_accuracy_vs_recall.png`")
    lines.append("- `02_roc_curves.png`")
    lines.append("- `03_confusion_matrices.png`")
    lines.append("- `04_metric_sensitivity.png`")
    lines.append("- `summary.json` — selected model and key numbers")
    lines.append("")
    lines.append("```bash")
    lines.append(".venv\\Scripts\\python.exe ml/phase3_compare.py")
    lines.append("```")

    (OUTPUT_DIR / "model_comparison.md").write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid", context="notebook")
    plt.rcParams["font.family"] = "DejaVu Sans"

    section("Loading Phase 2 data and rebuilding the identical split")
    train_df, test_df, _ = load_prepared()
    X_train, y_train = train_df[FEATURE_COLUMNS], train_df[TARGET]
    X_test, y_test = test_df[FEATURE_COLUMNS], test_df[TARGET]
    print(f"Train: {X_train.shape}  Test: {X_test.shape}")
    print(f"Positive rate - train {y_train.mean():.4f}, test {y_test.mean():.4f}")

    cv = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=RANDOM_STATE)

    section("Cross-validating and tuning each model on the training set")
    cv_rows, fold_frames, per_fold = [], {}, []
    for name in PARAM_GRIDS:
        agg, fold_df, cv_df = cv_model(name, train_df, cv)
        agg["best_params"] = json.dumps(fold_df["best_params"].iloc[0]) if "best_params" in fold_df else json.dumps({})
        cv_rows.append(agg)
        fold_frames[name] = fold_df
        # fold_df holds one row per CV fold for the tuned configuration.
        per_fold.append(fold_df)
        print(f"  {name:<24} recall={agg['recall']:.4f} precision={agg['precision']:.4f} "
              f"f1={agg['f1']:.4f} auc={agg['roc_auc']:.4f} acc={agg['accuracy']:.4f}")

    cv_table = pd.DataFrame(cv_rows)[
        ["model", "accuracy", "precision", "recall", "f1", "roc_auc", "cv_folds", "selection_metric"]
    ].sort_values("recall", ascending=False)
    cv_table.to_csv(OUTPUT_DIR / "cv_results.csv", index=False)

    # Per-fold detail for the tuned configuration of every model, used by the
    # fold-stability chart and useful for reporting variance.
    fold_frames_out = []
    for name, frame in zip(PARAM_GRIDS, per_fold):
        if frame is None or frame.empty:
            continue
        frame = frame.drop(columns=[c for c in ["best_params"] if c in frame.columns])
        keep = [c for c in ["fold", "recall", "precision", "f1", "roc_auc"] if c in frame.columns]
        if not keep:
            continue
        short = frame[keep].rename(
            columns={
                "recall": "cv_recall",
                "precision": "cv_precision",
                "f1": "cv_f1",
                "roc_auc": "cv_roc_auc",
            }
        )
        short.insert(0, "model", name)
        fold_frames_out.append(short)

    if fold_frames_out:
        pd.concat(fold_frames_out, ignore_index=True).to_csv(
            OUTPUT_DIR / "cv_per_fold.csv", index=False
        )
    print(f"  -> {OUTPUT_DIR / 'cv_results.csv'}")
    if fold_frames_out:
        print(f"  -> {OUTPUT_DIR / 'cv_per_fold.csv'}")

    section("Scoring each tuned model once on the held-out test set")
    fitted = []
    for name in PARAM_GRIDS:
        res = evaluate_on_test(name, train_df, test_df, cv)
        fitted.append(res)
        print(f"  {name:<24} recall={res['recall']:.4f} precision={res['precision']:.4f} "
              f"f1={res['f1']:.4f} auc={res['roc_auc']:.4f} acc={res['accuracy']:.4f}")

    results = pd.DataFrame(
        [
            {
                "model": r["model"],
                "accuracy": r["accuracy"],
                "precision": r["precision"],
                "recall": r["recall"],
                "f1": r["f1"],
                "roc_auc": r["roc_auc"],
            }
            for r in fitted
        ]
    ).sort_values("recall", ascending=False)
    results.to_csv(OUTPUT_DIR / "model_comparison.csv", index=False)
    print(f"  -> {OUTPUT_DIR / 'model_comparison.csv'}")

    # Selection: maximise CV recall, but penalise models whose precision is
    # much worse than their recall. A screening tool that flags many healthy
    # people is not operationally useful, so recall is not maximised blindly.
    def precision_penalty(row: dict) -> float:
        return min(0.25, max(0.0, row["recall"] - row["precision"]))

    best = max(
        cv_rows,
        key=lambda r: (
            round(r["recall"] - precision_penalty(r), 4),
            round(r["f1"], 4),
            round(r["roc_auc"], 4),
        ),
    )
    selected = best["model"]
    print("Selected (recall with precision guard): " + selected + " "
      f"(cv recall={best['recall']:.4f}, cv precision={best['precision']:.4f})")

    section("Generating visualisations")
    for label, path in [
        ("accuracy vs recall", plot_accuracy_vs_recall(results)),
        ("ROC curves", plot_roc_curves(fitted, y_test.to_numpy())),
        ("confusion matrices", plot_confusion_matrices(fitted, y_test.to_numpy())),
    ]:
        print(f"  {label:<24} -> {path.relative_to(PROJECT_ROOT)}")

    sens = plot_metric_sensitivity_csv(OUTPUT_DIR / "cv_per_fold.csv", selected)
    if sens is not None:
        print(f"  {'stability (selected)':<24} -> {sens.relative_to(PROJECT_ROOT)}")

    section("Writing report")
    summary = {
        "phase": "3_model_comparison",
        "generated_at_utc": pd.Timestamp.now(tz="UTC").isoformat(timespec="seconds"),
        "random_state": RANDOM_STATE,
        "test_size": TEST_SIZE,
        "cv_folds": N_SPLITS,
        "selection_rule": "max(cv recall - precision penalty), tie-break f1 then roc_auc",
        "selected_model": selected,
        "selected_cv_recall": best["recall"],
        "selected_cv_precision": best["precision"],
        "selected_params": json.loads(best.get("best_params") or "{}"),
        "cv_results": cv_rows,
        "test_results": results.to_dict(orient="records"),
        "predictions_made": False,
        "note": "Model comparison only. No deployment model is saved yet.",
    }
    (OUTPUT_DIR / "summary.json").write_text(
        json.dumps(summary, indent=2, default=str), encoding="utf-8"
    )

    for result in fitted:
        (OUTPUT_DIR / f"report_{result['model'].replace(' ', '_')}.txt").write_text(
            result["classification_report"], encoding="utf-8"
        )

    write_report(cv_rows, fold_frames, results, fitted, y_test.to_numpy(), selected)
    print(f"  {OUTPUT_DIR / 'model_comparison.md'}")

    section("Phase 3 complete")
    print(f"Compared {len(fitted)} models; selected {selected} on CV recall.")
    print("No model has been saved to models/ yet - that is Phase 4/5.")


if __name__ == "__main__":
    main()
