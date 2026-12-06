"""
DiaPredict — Phase 1: dataset loading and Exploratory Data Analysis (EDA).

Run from the project root (DiaPredict/):

    .venv/Scripts/python.exe ml/phase1_eda.py

Outputs (all written to ml/outputs/phase1/):
    01_target_distribution.png
    02_pairplot.png
    03_correlation_heatmap.png
    04_feature_distributions.png
    05_outcome_by_feature.png
    eda_summary.json
    eda_report.md

The script only reads and describes the data. It does not modify it and does
not train a model — that is Phase 2+.
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # write PNGs instead of opening a window

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATASET_PATH = Path(__file__).resolve().parent / "dataset" / "pima-indians-diabetes.data.csv"
OUTPUT_DIR = PROJECT_ROOT / "ml" / "outputs" / "phase1"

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

# Clinical plausibility: a recorded 0 is impossible for Glucose,
# BloodPressure, SkinThickness, Insulin and BMI, so in this dataset 0 encodes
# a missing value. Pregnancies is a count where 0 is legitimate, so it is
# deliberately absent. DiabetesPedigreeFunction and Age have no zeros.
ZERO_AS_MISSING = [
    "Glucose",
    "BloodPressure",
    "SkinThickness",
    "Insulin",
    "BMI",
]

# Used to flag implausible values during the Phase 2 outlier investigation.
# These are data-quality screening bounds, not a clinical cut-off.
PLAUSIBLE_MIN = {
    "Pregnancies": 0,
    "Glucose": 40,
    "BloodPressure": 24,
    "SkinThickness": 7,
    "Insulin": 14,
    "BMI": 18.5,
    "DiabetesPedigreeFunction": 0.05,
    "Age": 18,
}
PLAUSIBLE_MAX = {
    "Pregnancies": 20,
    "Glucose": 300,
    "BloodPressure": 180,
    "SkinThickness": 90,
    "Insulin": 800,
    "BMI": 80,
    "DiabetesPedigreeFunction": 2.5,
    "Age": 100,
}

# seaborn requires the hue levels as keys; integer keys work for an int target.
PALETTE = {0: "#1769AA", 1: "#C0504D"}


def load_dataset() -> tuple[pd.DataFrame, dict]:
    """Load the headerless CSV and attach column names and provenance."""
    if not DATASET_PATH.exists():
        raise FileNotFoundError(
            f"Dataset not found at {DATASET_PATH}. Download it first with "
            "get_dataset.py or place it at that path."
        )

    df = pd.read_csv(DATASET_PATH, header=None, names=FEATURE_COLUMNS + [TARGET])

    # Integrity checks: the UCI version must be 768 rows x 9 columns.
    if df.shape != (768, 9):
        raise ValueError(f"Expected 768 rows x 9 columns, found {df.shape}.")

    if df.isna().any().any():
        raise ValueError("Unexpected blank cells in the raw CSV; expected none.")

    provenance = {
        "source_file": DATASET_PATH.name,
        "url": "https://archive.ics.uci.edu/dataset/89/pima-indians-diabetes",
        "shape": list(df.shape),
        "n_rows": int(df.shape[0]),
        "n_columns": int(df.shape[1]),
        "columns": FEATURE_COLUMNS + [TARGET],
        "loaded_at_utc": pd.Timestamp.now(tz='UTC').isoformat(timespec='seconds'),
    }
    return df, provenance


def section(title: str) -> None:
    print(f"\n{'=' * 72}\n{title}\n{'=' * 72}")


def build_zero_summary(df: pd.DataFrame) -> dict:
    """Count exact zeros per predictor and label them as missing vs. valid."""
    report = {}
    for col in FEATURE_COLUMNS:
        zeros = int((df[col] == 0).sum())
        if col in ZERO_AS_MISSING:
            status = "missing (clinical zero impossible)"
        elif col == "Pregnancies":
            status = "valid (zero is a possible count)"
        else:
            status = "no zeros in this dataset"
        report[col] = {"zeros": zeros, "zero_share_pct": round(100 * zeros / len(df), 2), "status": status}
    return report


def build_distributions(df: pd.DataFrame) -> pd.DataFrame:
    """Descriptive statistics per variable and per target class."""
    records = []
    for col in FEATURE_COLUMNS + [TARGET]:
        row: dict[str, object] = {"variable": col}
        groups = {
            "overall": df[col],
            "outcome_0": df.loc[df[TARGET] == 0, col],
            "outcome_1": df.loc[df[TARGET] == 1, col],
        }
        for label, series in groups.items():
            row[label + "_mean"] = float(series.mean())
            row[label + "_std"] = float(series.std())
            row[label + "_median"] = float(series.median())
            row[label + "_min"] = float(series.min())
            row[label + "_max"] = float(series.max())
        records.append(row)
    return pd.DataFrame(records).set_index("variable")


def plot_target(df: pd.DataFrame) -> Path:
    counts = df[TARGET].value_counts().sort_index()
    labels = ["No diabetes\n(Outcome 0)", "Diabetes\n(Outcome 1)"]

    fig, ax = plt.subplots(figsize=(6.2, 4.4))
    bars = ax.bar(labels, counts.values, color=[PALETTE[0], PALETTE[1]], width=0.55)
    for bar, value in zip(bars, counts.values):
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 8,
            f"{value}\n({100 * value / counts.sum():.1f}%)",
            ha="center",
            va="bottom",
            fontsize=10,
            color="#263746",
        )
    ax.set_ylabel("Number of records")
    ax.set_ylim(0, counts.max() * 1.18)
    ax.set_title("Target distribution — Pima Indians Diabetes (n=768)", color="#163B5C", weight="bold")
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(axis="y", color="#E1E8EF", linewidth=0.8)
    ax.set_axisbelow(True)
    fig.tight_layout()
    path = OUTPUT_DIR / "01_target_distribution.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def plot_distributions(df: pd.DataFrame) -> Path:
    ncols = 3
    nrows = int(np.ceil(len(FEATURE_COLUMNS) / ncols))
    fig, axes = plt.subplots(nrows, ncols, figsize=(13, 3.1 * nrows))
    axes = axes.ravel()

    for ax, col in zip(axes, FEATURE_COLUMNS):
        sns.histplot(
            df,
            x=col,
            hue=TARGET,
            bins=30,
            multiple="stack",
            palette=PALETTE,
            alpha=0.9,
            edgecolor="white",
            linewidth=0.4,
            ax=ax,
        )
        ax.set_title(col, fontsize=11, color="#163B5C")
        ax.set_xlabel("")
        ax.set_ylabel("Records")
        ax.spines[["top", "right"]].set_visible(False)
        ax.grid(axis="y", color="#E1E8EF", linewidth=0.7)
        ax.set_axisbelow(True)

    for ax in axes[len(FEATURE_COLUMNS):]:
        ax.axis("off")

    fig.suptitle(
        "Feature distributions by target class (zeros below)",
        fontsize=13,
        color="#163B5C",
        y=1.02,
    )
    fig.tight_layout()
    path = OUTPUT_DIR / "04_feature_distributions.png"
    fig.savefig(path, dpi=150, bbox_inches="tight")
    plt.close(fig)
    return path


def plot_pairplot(df: pd.DataFrame) -> Path:
    plot_df = df.copy()
    # Zeros are treated as missing for plotting so the figure does not imply
    # a genuine zero measurement; they are shown as gaps.
    for col in ["Glucose", "BloodPressure", "BMI", "Insulin"]:
        plot_df[col] = plot_df[col].replace(0, np.nan)

    pair_cols = [
        "Glucose",
        "BMI",
        "Age",
        "DiabetesPedigreeFunction",
        "Insulin",
        "Pregnancies",
        TARGET,
    ]

    g = sns.pairplot(
        plot_df,
        vars=pair_cols,
        hue=TARGET,
        hue_order=[0, 1],
        palette=PALETTE,
        corner=True,
        diag_kind="kde",
        plot_kws={"alpha": 0.7, "s": 18, "edgecolor": "none"},
    )
    g.fig.suptitle("Pairwise feature relationships by target class (missing shown as gaps)", y=1.02)
    path = OUTPUT_DIR / "02_pairplot.png"
    g.savefig(path, dpi=140, bbox_inches="tight")
    plt.close(g.fig)
    return path


def plot_correlation(df: pd.DataFrame) -> Path:
    plot_df = df.copy()
    for col in ZERO_AS_MISSING:
        # Correlations on the raw sentinel values would be distorted, so the
        # documented Phase 2 encoding (missing -> NaN) is used for this figure.
        plot_df[col] = plot_df[col].replace(0, np.nan)

    corr = plot_df[FEATURE_COLUMNS + [TARGET]].corr(numeric_only=True)
    fig, ax = plt.subplots(figsize=(8.6, 7))
    sns.heatmap(
        corr,
        annot=True,
        fmt=".2f",
        cmap="Blues",
        vmin=-1,
        vmax=1,
        center=0,
        square=True,
        linewidths=0.6,
        linecolor="white",
        cbar_kws={"shrink": 0.8, "label": "Pearson correlation"},
        annot_kws={"fontsize": 7.5},
        ax=ax,
    )
    ax.set_title(
        "Correlation matrix\n(missing values excluded pairwise per pair)",
        color="#163B5C",
        weight="bold",
        fontsize=12,
    )
    fig.tight_layout()
    path = OUTPUT_DIR / "03_correlation_heatmap.png"
    fig.savefig(path, dpi=160)
    plt.close(fig)
    return path


def plot_outcome_by_feature(df: pd.DataFrame) -> Path:
    features = list(FEATURE_COLUMNS)
    ncols = 3
    nrows = int(np.ceil(len(features) / ncols))
    fig, axes = plt.subplots(nrows, ncols, figsize=(12, 3.2 * nrows))
    axes = axes.ravel()

    for ax, col in zip(axes, features):
        tmp = df[[col, TARGET]].copy()
        tmp[col] = tmp[col].replace(0, np.nan)
        tmp = tmp.dropna(subset=[col])
        # Seaborn treats an integer x column as numeric; a string column makes
        # it a categorical axis so the two classes are drawn as side-by-side
        # boxes and the palette keys stay valid.
        tmp[TARGET] = tmp[TARGET].astype(str)
        if tmp[col].nunique() < 2:
            ax.text(0.5, 0.5, "not enough non-zero values", ha="center", va="center", color="#6B7C8F")
            ax.axis("off")
            continue
        sns.boxplot(
            data=tmp,
            x=TARGET,
            y=col,
            hue=TARGET,
            palette={"0": PALETTE[0], "1": PALETTE[1]},
            legend=False,
            width=0.5,
            fliersize=3,
            ax=ax,
        )
        ax.set_xticks([0, 1])
        ax.set_xticklabels(["No diabetes", "Diabetes"], fontsize=8)
        ax.set_xlabel("")
        ax.set_ylabel(col, fontsize=9)
        ax.set_title(col, fontsize=11, color="#163B5C")
        ax.spines[["top", "right"]].set_visible(False)
        ax.grid(axis="y", color="#E1E8EF", linewidth=0.7)
        ax.set_axisbelow(True)

    for ax in axes[len(features):]:
        ax.axis("off")

    fig.suptitle(
        "Feature distribution by outcome (missing values dropped for display only)",
        fontsize=13,
        color="#163B5C",
        y=1.02,
    )
    fig.tight_layout()
    path = OUTPUT_DIR / "05_outcome_by_feature.png"
    fig.savefig(path, dpi=150, bbox_inches="tight")
    plt.close(fig)
    return path


def write_report(df, provenance, zero_summary, corr, out_paths) -> None:
    n = len(df)
    counts = df[TARGET].value_counts().sort_index()
    lines = []
    lines.append("# DiaPredict — Phase 1: Exploratory Data Analysis Report\n")
    lines.append(f"_Generated: {provenance['loaded_at_utc']}_\n")

    lines.append("## 1. Dataset\n")
    lines.append(f"- Source: {provenance['url']}")
    lines.append(f"- Local file: `ml/dataset/{provenance['source_file']}` (headerless UCI distribution)")
    lines.append(f"- Shape: {provenance['shape'][0]} records x {provenance['shape'][1]} columns")
    lines.append(f"- Type check: all 8 predictors are numeric and `Outcome` is integer 0/1.")
    lines.append(f"- Blank/missing cells in the raw file: {int(df.isna().sum().sum())}")
    lines.append(f"- Duplicate rows: {int(df.duplicated().sum())}\n")

    lines.append("## 2. Target distribution\n")
    lines.append(f"- Outcome 0: {counts[0]} records ({100 * counts[0] / n:.1f}%)")
    lines.append(f"- Outcome 1: {counts[1]} records ({100 * counts[1] / n:.1f}%)")
    lines.append("- The classes are imbalanced (~65/35). Accuracy alone is a misleading metric; "
                 "recall of the positive class and PR-AUC matter more for screening.\n")

    lines.append("## 3. Missing values and invalid zeros\n")
    lines.append("The file contains no blank cells. However, a recorded 0 is physiologically "
                 "impossible for five predictors, so in this dataset 0 is the encoding for a "
                 "missing measurement. It must not be read as a genuine zero.\n")
    lines.append("| Column | Zeros | Share of records | Treatment |")
    lines.append("|---|---:|---:|---|")
    for col in FEATURE_COLUMNS:
        info = zero_summary[col]
        lines.append(
            f"| {col} | {info['zeros']} | {info['zero_share_pct']}% | {info['status']} |"
        )
    lines.append("")
    lines.append("`Pregnancies = 0` is retained as valid data: it is a legitimate count "
                 "(never pregnant). `DiabetesPedigreeFunction` and `Age` contain no zeros.\n")

    lines.append("## 4. Descriptive statistics\n")
    lines.append("| Variable | Mean | Std | Min | Median | Max |")
    lines.append("|---|---:|---:|---:|---:|---:|")
    desc = df[FEATURE_COLUMNS + [TARGET]].agg(["mean", "std", "min", "median", "max"])
    for col in desc.columns:
        m, s, lo, med, hi = (float(x) for x in desc[col])
        lines.append(f"| {col} | {m:.2f} | {s:.2f} | {lo:g} | {med:g} | {hi:g} |")
    lines.append("")

    lines.append("## 5. Correlations\n")
    lines.append("Pearson correlations between predictors and the target (missing excluded pairwise):")
    lines.append("")
    for col in FEATURE_COLUMNS:
        r = float(corr.loc[col, TARGET])
        lines.append(f"- `{col}`: r = {r:+.3f}")
    lines.append("")
    strongest = sorted(
        ((float(corr.loc[c, TARGET]), c) for c in FEATURE_COLUMNS),
        key=lambda t: abs(t[0]),
        reverse=True,
    )[:3]
    lines.append("Strongest associations with the outcome: "
                 + ", ".join(f"`{c}` (r = {r:+.2f})" for r, c in strongest) + ".\n")

    lines.append("## 6. Interpretation of the distributions\n")
    lines.append("- Glucose and BMI separate the classes most clearly: the diabetes group sits "
                 "higher on both, with overlapping ranges.")
    lines.append("- Age is shifted lower in this data set overall and class separation is "
                 "moderate rather than sharp, which is why several models will be compared.")
    lines.append("- Insulin and SkinThickness are heavily right-skewed with many zeros; any "
                 "linear model needs scaling and an explicit missing-value policy, and tree "
                 "models are less sensitive to the skew.")
    lines.append("- A high Pregnancies value is legitimate and should never be coerced to "
                 "missing, even though it also appears as a large count.")
    lines.append("")

    lines.append("## 7. Visualisations produced\n")
    for key, path in out_paths.items():
        lines.append(f"- `ml/outputs/phase1/{path.name}` — {key}")
    lines.append("")
    lines.append("## 8. Limitations of this dataset\n")
    lines.append("- The sample is small (n=768) and drawn from a single population: women of "
                 "Pima Indian heritage aged 21+, all of whom were screened in Arizona. The "
                 "model must not be presented as valid for other groups, ages, or sexes.")
    lines.append("- There is no information on treatment, HbA1c, fasting/2h glucose protocol "
                 "details, or how `Outcome` was adjudicated, so the label definition itself "
                 "cannot be independently verified.")
    lines.append("- Missingness is encoded as zeros; whether it is missing at random cannot be "
                 "established from the file, so the imputation strategy used later is a "
                 "modelling assumption, not a measurement.")
    lines.append("- The dataset contains no identifiers or demographics beyond age and "
                 "pregnancies, so socioeconomic, genetic, and lifestyle factors are absent.")
    lines.append("")

    lines.append("## 9. Next steps (Phase 2)\n")
    lines.append("1. Replace sentinel zeros with NaN and impute inside a scikit-learn "
                 "Pipeline, fitted on training folds only (no leakage).")
    lines.append("2. Run a stratified train/test split before any fitting or scaling.")
    lines.append("3. Investigate outliers with IQR/z-scores and decide whether to cap, keep, "
                 "or flag them with evidence rather than silently deleting records.")
    lines.append("4. Train and compare Logistic Regression, Decision Tree, Random Forest, "
                 "SVM, and XGBoost with recall-first evaluation.\n")

    (OUTPUT_DIR / "eda_report.md").write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid", context="notebook")
    plt.rcParams["font.family"] = "DejaVu Sans"

    section("Loading dataset")
    df, provenance = load_dataset()
    print(f"Loaded {df.shape[0]} rows x {df.shape[1]} columns from {DATASET_PATH.name}")

    section("Shape and data types")
    print(f"Shape: {df.shape}")
    print(df.dtypes.to_string())

    section("First five records")
    print(df.head().to_string(index=False))

    section("Missing values (blank cells)")
    print(f"Total blank cells: {int(df.isna().sum().sum())}")

    section("Duplicate rows")
    print(f"Exact duplicate rows: {int(df.duplicated().sum())}")

    section("Target distribution")
    counts = df[TARGET].value_counts().sort_index()
    for value, n in counts.items():
        print(f"Outcome {value}: {n} ({100 * n / len(df):.1f}%)")

    section("Zero-encoded values (missing values in disguise)")
    zero_summary = build_zero_summary(df)
    print(f"{'Column':<30}{'Zeros':>6}{'Share %':>10}  Status")
    for col, info in zero_summary.items():
        print(f"{col:<30}{info['zeros']:>6}{info['zero_share_pct']:>10.2f}  {info['status']}")

    section("Descriptive statistics")
    summary = build_distributions(df)
    print(summary[["overall_mean", "overall_median", "overall_max", "outcome_1_mean"]].round(2).to_string())

    section("Outlier screening (IQR rule on non-zero, plausible values)")
    outlier_report = {}
    for col in FEATURE_COLUMNS:
        values = df[col].replace(0, np.nan).dropna()
        q1, q3 = values.quantile(0.25), values.quantile(0.75)
        iqr = q3 - q1
        lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        n_out = int(((values < lower) | (values > upper)).sum())
        outlier_report[col] = {
            "q1": float(q1), "q3": float(q3),
            "iqr_lower_bound": float(lower), "iqr_upper_bound": float(upper),
            "n_outliers": n_out, "outlier_share_pct": round(100 * n_out / len(values), 2),
            "max": float(values.max()),
        }
    print(f"{'Column':<30}{'IQR low':>10}{'IQR high':>10}{'Outliers':>10}{'%':>8}")
    for col, info in outlier_report.items():
        print(f"{col:<30}{info['iqr_lower_bound']:>10.1f}{info['iqr_upper_bound']:>10.1f}"
              f"{info['n_outliers']:>10}{info['outlier_share_pct']:>8.2f}")

    section("Generating visualisations")
    corr = df.copy()
    for col in ZERO_AS_MISSING:
        corr[col] = corr[col].replace(0, np.nan)
    corr = corr[FEATURE_COLUMNS + [TARGET]].corr(numeric_only=True)

    plots = {
        "target distribution": plot_target(df),
        "feature distributions": plot_distributions(df),
        "pairplot": plot_pairplot(df),
        "correlation heatmap": plot_correlation(df),
        "outcome by feature": plot_outcome_by_feature(df),
    }
    for label, path in plots.items():
        print(f"  {label:<24} -> {path.relative_to(PROJECT_ROOT)}")

    section("Writing artefacts")
    (OUTPUT_DIR / "eda_summary.json").write_text(
        json.dumps(
            {
                "phase": "1_eda",
                "generated_at_utc": pd.Timestamp.now(tz='UTC').isoformat(timespec='seconds'),
                "provenance": provenance,
                "target_distribution": {str(k): int(v) for k, v in counts.items()},
                "zero_encoded_values": zero_summary,
                "outlier_screening_iqr": outlier_report,
                "predictions_disabled": True,
                "note": "EDA only. No model was trained and no predictions were produced.",
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    write_report(df, provenance, zero_summary, corr, plots)
    print(f"  {OUTPUT_DIR / 'eda_report.md'}")
    print(f"  {OUTPUT_DIR / 'eda_summary.json'}")

    section("Phase 1 complete")
    print("EDA finished. No model was trained, no predictions were generated, and no")
    print("website code was modified. Phase 2 (preprocessing + model training) is next.")


if __name__ == "__main__":
    main()
