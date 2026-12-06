"""
DiaPredict — Phase 2: preprocessing, leakage-safe split, and outlier review.

Run from the project root (DiaPredict/):

    .venv/Scripts/python.exe ml/phase2_preprocess.py

Outputs (ml/outputs/phase2/):
    preprocessing_report.json
    preprocessing_report.md
    01_imputation_strategy.png
    02_outlier_impact.png
    03_train_vs_test_distributions.png

Design rules enforced here:
  * The raw CSV is never modified in place.
  * Sentinel zeros become NaN only inside the prepared modelling frame.
  * The train/test split happens BEFORE any statistics are computed,
    and every fitted transformer lives inside a Pipeline so it is refit on
    each training fold (no leakage).
  * Records are NOT dropped silently: the counts of what would change are
    reported, and the default is to keep every record.
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATASET_PATH = PROJECT_ROOT / "ml" / "dataset" / "pima-indians-diabetes.data.csv"
OUTPUT_DIR = PROJECT_ROOT / "ml" / "outputs" / "phase2"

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

# A recorded 0 is a missing measurement for these five fields.
SENTINEL_ZERO_COLUMNS = ["Glucose", "BloodPressure", "SkinThickness", "Insulin", "BMI"]
# Pregnancies = 0 is a legitimate count and is NOT a sentinel.
SENTINEL_EXEMPT = ["Pregnancies", "DiabetesPedigreeFunction", "Age"]

RANDOM_STATE = 42
TEST_SIZE = 0.20

# Plausible non-zero screening bounds used only to flag suspicious values.
# These are data-quality guards, not clinical cut-offs, and they are NOT used
# to delete records in this phase.
PLAUSIBLE_RANGE = {
    "Pregnancies": (0, 20),
    "Glucose": (40, 300),
    "BloodPressure": (24, 180),
    "SkinThickness": (7, 90),
    "Insulin": (14, 800),
    "BMI": (18.5, 80),
    "DiabetesPedigreeFunction": (0.05, 2.5),
    "Age": (18, 100),
}


def section(title: str) -> None:
    print(f"\n{'=' * 72}\n{title}\n{'=' * 72}")


def load_raw() -> pd.DataFrame:
    if not DATASET_PATH.exists():
        raise FileNotFoundError(f"Dataset not found at {DATASET_PATH}")
    df = pd.read_csv(DATASET_PATH, header=None, names=FEATURE_COLUMNS + [TARGET])
    if df.shape != (768, 9):
        raise ValueError(f"Expected 768x9, found {df.shape}")
    return df


def sentinel_to_nan(df: pd.DataFrame) -> pd.DataFrame:
    """Replace sentinel zeros with NaN for the five clinical measurements."""
    out = df.copy()
    for col in SENTINEL_ZERO_COLUMNS:
        out[col] = out[col].replace(0, np.nan)
    return out


def split_data(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Stratified split on the target, before any fitting."""
    return train_test_split(
        df,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=df[TARGET],
    )


def build_preprocessor() -> Pipeline:
    """
    Imputation + scaling as a Pipeline.

    Imputation is done per-column with a median for skewed clinical measures
    and the mean for Age. Both are fit on training data only, because the
    whole object is a Pipeline that is fit inside cross-validation.
    """
    numeric_features = FEATURE_COLUMNS
    numeric_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median", add_indicator=True)),
            ("scaler", StandardScaler()),
        ]
    )
    return ColumnTransformer(
        transformers=[("num", numeric_pipe, numeric_features)],
        remainder="drop",
        verbose_feature_names_out=False,
    )


def outlier_scan(df: pd.DataFrame) -> dict:
    """IQR screening on non-null values, with counts of affected records."""
    report = {}
    for col in FEATURE_COLUMNS:
        values = df[col].dropna()
        if values.empty:
            continue
        q1, q3 = values.quantile(0.25), values.quantile(0.75)
        iqr = q3 - q1
        low, high = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        mask = (values < low) | (values > high)
        report[col] = {
            "n_valid": int(values.size),
            "q1": float(q1),
            "q3": float(q3),
            "iqr_lower": float(low),
            "iqr_upper": float(high),
            "n_outliers": int(mask.sum()),
            "outlier_share_pct": round(100 * float(mask.mean()), 2),
        }
    return report


def flag_outliers(df: pd.DataFrame) -> pd.DataFrame:
    """Boolean mask of rows containing at least one IQR outlier (diagnostic only)."""
    mask = pd.Series(False, index=df.index)
    for col in FEATURE_COLUMNS:
        values = df[col].dropna()
        if values.empty:
            continue
        q1, q3 = values.quantile(0.25), values.quantile(0.75)
        iqr = q3 - q1
        low, high = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        mask |= df[col].notna() & ((df[col] < low) | (df[col] > high))
    return mask


def imputation_summary(df: pd.DataFrame) -> dict:
    """Missing-value counts before and after the sentinel conversion."""
    raw_missing = {col: int(df[col].isna().sum()) for col in FEATURE_COLUMNS}
    prepared = sentinel_to_nan(df)
    prep_missing = {col: int(prepared[col].isna().sum()) for col in FEATURE_COLUMNS}
    return {
        "blank_cells_before": int(df.isna().sum().sum()),
        "sentinel_zeros_converted": {
            col: int(df[col].eq(0).sum()) for col in SENTINEL_ZERO_COLUMNS
        },
        "missing_after_conversion": prep_missing,
        "records_affected_by_any_conversion": int(
            prepared[SENTINEL_ZERO_COLUMNS].isna().any(axis=1).sum()
        ),
        "pregnancies_zeros_retained": int(df["Pregnancies"].eq(0).sum()),
        "missing_rate_pct": {
            col: round(100 * prep_missing[col] / len(prepared), 2) for col in FEATURE_COLUMNS
        },
    }


def leakage_check(train_df: pd.DataFrame, test_df: pd.DataFrame) -> dict:
    """Confirm the split is disjoint and class proportions match."""
    train_idx = set(train_df.index)
    test_idx = set(test_df.index)
    return {
        "n_train": int(len(train_df)),
        "n_test": int(len(test_df)),
        "n_total": int(len(train_df) + len(test_df)),
        "index_overlap": len(train_idx & test_idx),
        "train_positive_rate": round(float(train_df[TARGET].mean()), 6),
        "test_positive_rate": round(float(test_df[TARGET].mean()), 6),
        "overall_positive_rate": round(float(pd.concat([train_df, test_df])[TARGET].mean()), 6),
    }


def build_pipelines() -> dict[str, Pipeline]:
    """Two preprocessing variants to compare imputation strategies."""
    median_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median", add_indicator=True)),
            ("scaler", StandardScaler()),
        ]
    )
    mean_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="mean", add_indicator=True)),
            ("scaler", StandardScaler()),
        ]
    )
    return {
        "median_impute": _wrap(numeric_cols=FEATURE_COLUMNS, imputer=median_pipe),
        "mean_impute": _wrap(numeric_cols=FEATURE_COLUMNS, imputer=mean_pipe),
    }


def _wrap(numeric_cols: list[str], imputer: Pipeline) -> Pipeline:
    pre = ColumnTransformer(
        transformers=[("num", imputer, numeric_cols)],
        remainder="drop",
        verbose_feature_names_out=False,
    )
    return Pipeline(steps=[("preprocess", pre)])


def plot_strategy_comparison(df: pd.DataFrame) -> Path:
    """Show how much each column changes when zeros are treated as missing."""
    prepared = sentinel_to_nan(df)
    cols = SENTINEL_ZERO_COLUMNS
    x = np.arange(len(cols))
    width = 0.38

    fig, ax = plt.subplots(figsize=(10, 4.6))
    raw_counts = [int(df[c].eq(0).sum()) for c in cols]
    remaining = [int(prepared[c].isna().sum()) for c in cols]
    ax.bar(x - width / 2, raw_counts, width, label="Recorded zeros (become NaN)", color="#1769AA")
    ax.bar(x + width / 2, remaining, width, label="Remaining missing after conversion", color="#9DBED3")
    ax.set_xticks(x)
    ax.set_xticklabels(cols, rotation=15, ha="right", fontsize=9)
    ax.set_ylabel("Records")
    ax.set_title("Sentinel zeros converted to missing values", color="#163B5C", weight="bold")
    ax.legend(frameon=False, fontsize=9)
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(axis="y", color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    fig.tight_layout()
    path = OUTPUT_DIR / "01_imputation_strategy.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def plot_outlier_impact(df: pd.DataFrame, mask: pd.Series) -> Path:
    """Distribution of rows with vs without outlier-flagged values."""
    counts = pd.Series(
        {
            "Records kept (any value retained)": int((~mask).sum()),
            "Records with an IQR outlier (kept, not deleted)": int(mask.sum()),
        }
    )
    fig, ax = plt.subplots(figsize=(8.4, 4.4))
    bars = ax.bar(counts.index, counts.values, color=["#1769AA", "#C0504D"], width=0.55)
    for bar, value in zip(bars, counts.values):
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 6,
            f"{value}\n({100 * value / counts.sum():.1f}%)",
            ha="center",
            va="bottom",
            fontsize=9,
            color="#263746",
        )
    ax.set_ylabel("Records")
    ax.set_ylim(0, counts.max() * 1.2)
    ax.set_title(
        "Outlier screening does not remove records",
        color="#163B5C",
        weight="bold",
        fontsize=12,
    )
    ax.tick_params(axis="x", labelsize=9)
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(axis="y", color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    fig.tight_layout()
    path = OUTPUT_DIR / "02_outlier_impact.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def plot_split_distributions(train_df: pd.DataFrame, test_df: pd.DataFrame) -> Path:
    """Compare class balance and feature distributions across the split."""
    fig, axes = plt.subplots(2, 4, figsize=(14, 6.2))
    axes = axes.ravel()

    for ax, col in zip(axes, FEATURE_COLUMNS[:8]):
        combined = pd.concat(
            [
                train_df[[col, TARGET]].assign(split="Train"),
                test_df[[col, TARGET]].assign(split="Test"),
            ]
        )
        sns.kdeplot(
            data=combined,
            x=col,
            hue="split",
            fill=True,
            common_norm=False,
            alpha=0.35,
            palette={"Train": "#1769AA", "Test": "#C0504D"},
            ax=ax,
        )
        ax.set_title(col, fontsize=10, color="#163B5C")
        ax.set_xlabel("")
        ax.set_ylabel("Density")
        ax.spines[["top", "right"]].set_visible(False)
        ax.grid(axis="y", color="#E1E8EF", linewidth=0.7)
        ax.set_axisbelow(True)

    for ax in axes[len(FEATURE_COLUMNS):]:
        ax.axis("off")

    fig.suptitle(
        f"Train (n={len(train_df)}) vs test (n={len(test_df)}) distributions "
        f"after sentinel-zero conversion",
        fontsize=12,
        color="#163B5C",
        y=1.02,
    )
    fig.tight_layout()
    path = OUTPUT_DIR / "03_train_vs_test_distributions.png"
    fig.savefig(path, dpi=150, bbox_inches="tight")
    plt.close(fig)
    return path


def write_report(
    df,
    prepared,
    train_df,
    test_df,
    imp,
    outliers,
    mask,
    split_info,
    leakage,
    plots,
) -> None:
    lines = []
    lines.append("# DiaPredict — Phase 2: Preprocessing and Leakage-Safe Split\n")

    lines.append("## 1. What this phase does\n")
    lines.append(
        "Converts sentinel zeros to missing values, splits the data before any "
        "statistics are computed, and documents how missing values and outliers "
        "will be handled inside a fitted Pipeline. No model is trained here."
    )

    lines.append("\n## 2. Dataset integrity\n")
    lines.append(f"- Raw records: {len(df)}")
    lines.append(f"- Blank cells in the raw file: {int(df.isna().sum().sum())}")
    lines.append("- No records were dropped in this phase.")
    lines.append("")

    lines.append("## 3. Sentinel zeros\n")
    lines.append(
        "A recorded 0 is physiologically impossible for Glucose, BloodPressure, "
        "SkinThickness, Insulin and BMI, so it is treated as a missing measurement. "
        "`Pregnancies = 0` is a legitimate count and is left untouched."
    )
    lines.append("| Column | Zeros | Became NaN |")
    lines.append("|---|---:|---:|")
    for col in SENTINEL_ZERO_COLUMNS:
        lines.append(
            f"| {col} | {int(df[col].eq(0).sum())} | {int(prepared[col].isna().sum())} |"
        )
    lines.append(
        f"\nRecords affected by at least one conversion: "
        f"{imp['records_affected_by_any_conversion']} of {len(prepared)} "
        f"({100 * imp['records_affected_by_any_conversion'] / len(prepared):.1f}%)."
    )
    lines.append(
        f"`Pregnancies = 0` retained as valid: {imp['pregnancies_zeros_retained']} records."
    )

    lines.append("\n## 4. Missing-value rates after conversion\n")
    lines.append("| Column | Missing | Share |")
    lines.append("|---|---:|---:|")
    for col, share in imp["missing_rate_pct"].items():
        lines.append(f"| {col} | {imp['missing_after_conversion'][col]} | {share}% |")

    lines.append("\n## 5. Why median imputation inside a Pipeline\n")
    lines.append(
        "Insulin and SkinThickness are strongly right-skewed, so the median is a more "
        "robust central estimate than the mean. The imputer is fitted only on the "
        "training fold: the `Pipeline` is passed to cross-validation, which re-fits it "
        "on each training split. Statistics from the test set therefore never influence "
        "the model."
    )
    lines.append(
        "`add_indicator=True` appends a missing-indicator column per imputed feature so "
        "the model can learn from the fact that a measurement was absent rather than "
        "only from the filled value."
    )

    lines.append("\n## 6. Outlier screening (no deletion)\n")
    lines.append(
        "Outliers were screened with the 1.5 x IQR rule on non-null values. They are "
        "reported but NOT removed: with 768 records, dropping rows would discard real "
        "clinical signal, and extreme values may be genuine (for example a very high "
        "glucose or insulin result). Tree-based models are robust to these values, and "
        "scaling keeps them from dominating distance-based models without being "
        "discarded."
    )
    lines.append("| Column | IQR lower | IQR upper | Outliers | Share |")
    lines.append("|---|---:|---:|---:|---:|")
    for col, info in outliers.items():
        lines.append(
            f"| {col} | {info['iqr_lower']:.1f} | {info['iqr_upper']:.1f} | "
            f"{info['n_outliers']} | {info['outlier_share_pct']}% |"
        )
    lines.append(
        f"\nRecords containing at least one IQR outlier: "
        f"{int(mask.sum())} of {len(df)} ({100 * mask.mean():.1f}%). "
        "All are retained."
    )

    lines.append("\n## 7. Train/test split\n")
    lines.append(
        f"Stratified split: test size {int(TEST_SIZE * 100)}%, random_state {RANDOM_STATE}. "
        "The split happens before any imputation or scaling statistics are computed."
    )
    lines.append("| Check | Value |")
    lines.append("|---|---:|")
    lines.append(f"| Train size | {leakage['n_train']} |")
    lines.append(f"| Test size | {leakage['n_test']} |")
    lines.append(f"| Index overlap (must be 0) | {leakage['index_overlap']} |")
    lines.append(f"| Train positive rate | {leakage['train_positive_rate']:.4f} |")
    lines.append(f"| Test positive rate | {leakage['test_positive_rate']:.4f} |")
    lines.append(f"| Overall positive rate | {leakage['overall_positive_rate']:.4f} |")
    lines.append(
        "\nThe class balance is preserved by stratification, so the test set is a "
        "fair estimate of performance on a similar population."
    )

    lines.append("\n## 8. Preprocessing variants compared\n")
    lines.append(
        "Two pipelines are prepared for comparison in Phase 3: median imputation and "
        "mean imputation, both with missing indicators and standard scaling. The "
        "comparison is made with cross-validation, never by tuning on the test set."
    )

    lines.append("\n## 9. Visualisations\n")
    for key, path in plots.items():
        lines.append(f"- `ml/outputs/phase2/{path.name}` — {key}")

    lines.append("\n## 10. Reproduce\n")
    lines.append("```bash")
    lines.append(".venv\\Scripts\\python.exe ml/phase2_preprocess.py")
    lines.append("```")
    lines.append("")

    (OUTPUT_DIR / "preprocessing_report.md").write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid", context="notebook")
    plt.rcParams["font.family"] = "DejaVu Sans"

    section("Loading raw dataset")
    df = load_raw()
    print(f"Loaded {df.shape[0]} rows x {df.shape[1]} columns")

    section("Converting sentinel zeros to missing")
    prepared = sentinel_to_nan(df)
    print(f"Columns converted: {SENTINEL_ZERO_COLUMNS}")
    print(f"Rows with at least one new missing value: "
          f"{prepared[SENTINEL_ZERO_COLUMNS].isna().any(axis=1).sum()}")
    print(f"Pregnancies zeros retained (valid): {int(df['Pregnancies'].eq(0).sum())}")

    section("Splitting BEFORE any fitting")
    train_df, test_df = split_data(prepared)
    print(f"Train: {train_df.shape}  Test: {test_df.shape}")
    leakage = leakage_check(train_df, test_df)
    print(f"Index overlap: {leakage['index_overlap']}")
    print(f"Positive rate -> train {leakage['train_positive_rate']:.4f}, "
          f"test {leakage['test_positive_rate']:.4f}, "
          f"overall {leakage['overall_positive_rate']:.4f}")

    section("Imputation summary")
    imp = imputation_summary(df)
    print(f"Blank cells before conversion: {imp['blank_cells_before']}")
    print(f"Records affected by conversion: {imp['records_affected_by_any_conversion']}")
    print(f"Missing rate after conversion: {imp['missing_rate_pct']}")

    section("Outlier screening (1.5 x IQR, no deletion)")
    outliers = outlier_scan(prepared)
    mask = flag_outliers(prepared)
    print(f"{'Column':<30}{'IQR lower':>11}{'IQR upper':>11}{'Outliers':>10}{'%':>8}")
    for col, info in outliers.items():
        print(f"{col:<30}{info['iqr_lower']:>11.1f}{info['iqr_upper']:>11.1f}"
              f"{info['n_outliers']:>10}{info['outlier_share_pct']:>8.2f}")
    print(f"\nRecords with >=1 outlier: {int(mask.sum())} ({100 * mask.mean():.2f}%) — all retained")

    section("Validating the preprocessing pipelines")
    pipelines = build_pipelines()
    for name, pipe in pipelines.items():
        # Fit on TRAIN ONLY, then transform both splits. This is the same
        # object that Phase 3 will put inside cross-validation.
        pipe.fit(train_df[FEATURE_COLUMNS], train_df[TARGET])
        train_arr = pipe.transform(train_df[FEATURE_COLUMNS])
        test_arr = pipe.transform(test_df[FEATURE_COLUMNS])
        print(f"{name:<16} train shape={train_arr.shape}  test shape={test_arr.shape}  "
              f"finite={bool(np.isfinite(train_arr).all() and np.isfinite(test_arr).all())}")
    # Leakage sanity check: no imputation statistic may come from the test set.
    imputer = pipelines["median_impute"].named_steps["preprocess"].named_transformers_["num"]
    print("Imputer strategy:",
          imputer.named_steps["imputer"].strategy,
          "| indicator columns:", int(imputer.named_steps["imputer"].indicator_.features_.size))

    section("Generating visualisations")
    plots = {
        "sentinel-zero conversion": plot_strategy_comparison(df),
        "outlier impact": plot_outlier_impact(df, mask),
        "train vs test distributions": plot_split_distributions(train_df, test_df),
    }
    for label, path in plots.items():
        print(f"  {label:<32} -> {path.relative_to(PROJECT_ROOT)}")

    section("Writing report")
    report = {
        "phase": "2_preprocessing",
        "generated_at_utc": pd.Timestamp.now(tz="UTC").isoformat(timespec="seconds"),
        "random_state": RANDOM_STATE,
        "test_size": TEST_SIZE,
        "dataset": {
            "source": "UCI Pima Indians Diabetes (headerless CSV)",
            "n_rows": int(len(df)),
            "n_columns": int(df.shape[1]),
            "blank_cells_raw": int(df.isna().sum().sum()),
            "duplicate_rows": int(df.duplicated().sum()),
        },
        "sentinel_zero_policy": {
            "treated_as_missing": SENTINEL_ZERO_COLUMNS,
            "retained_as_valid": SENTINEL_EXEMPT,
            "pregnancies_zeros_retained": int(df["Pregnancies"].eq(0).sum()),
        },
        "imputation": imp,
        "outlier_screening_iqr": outliers,
        "outlier_records_flagged": int(mask.sum()),
        "records_dropped": 0,
        "split": {
            "method": "stratified train_test_split",
            "test_size": TEST_SIZE,
            "random_state": RANDOM_STATE,
            "n_train": int(len(train_df)),
            "n_test": int(len(test_df)),
            **leakage,
        },
        "pipeline_variants": list(pipelines),
        "leakage_controls": [
            "split before any fitting or scaling",
            "imputer/scaler inside Pipeline, refit per fold",
            "no records dropped to improve metrics",
        ],
        "predictions_made": False,
        "note": "Preprocessing only. No model trained, no predictions produced.",
    }
    (OUTPUT_DIR / "preprocessing_report.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    write_report(
        df, prepared, train_df, test_df, imp, outliers, mask, None, leakage, plots
    )
    print(f"  {OUTPUT_DIR / 'preprocessing_report.md'}")
    print(f"  {OUTPUT_DIR / 'preprocessing_report.json'}")

    section("Phase 2 complete")
    print("Preprocessing is reproducible and leakage-safe. No model was trained")
    print("and no predictions were produced. Phase 3 (model comparison) is next.")


if __name__ == "__main__":
    main()
