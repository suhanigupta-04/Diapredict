"""Rewrite _dataset_compare to return by_outcome too."""
from pathlib import Path
import sys

p = Path("backend/app/main.py")
s = p.read_text(encoding="utf8")

needle = "def _dataset_compare(values: dict) -> dict:"
i = s.find(needle)
if i == -1:
    raise SystemExit("could not find _dataset_compare")
# region ends at the next real function definition
next_def = s.find("\ndef health(", i)
if next_def == -1:
    next_def = s.find("\n\n\n\ndef ", i)
if next_def == -1:
    raise SystemExit("could not find end of _dataset_compare")

canonical = (
    "def _dataset_compare(values: dict) -> dict:\r\n"
    "    if not DATASET_PATH.exists():\r\n"
    "        return {\"available\": False}\r\n"
    "    import pandas as pd\r\n"
    "    df = pd.read_csv(\r\n"
    "        DATASET_PATH, header=None, names=FEATURE_COLUMNS + [\"Outcome\"]\r\n"
    "    )\r\n"
    "    user_frame = pd.DataFrame([values], columns=FEATURE_COLUMNS)\r\n"
    "    # ---------- z-scores (whole-dataset reference) ----------\r\n"
    "    numeric = df[FEATURE_COLUMNS]\r\n"
    "    user_numeric = user_frame[FEATURE_COLUMNS]\r\n"
    "    z_scores: dict[str, float | None] = {}\r\n"
    "    for col in FEATURE_COLUMNS:\r\n"
    "        series = numeric[col]\r\n"
    "        mean = float(series.mean())\r\n"
    "        std = float(series.std())\r\n"
    "        if std > 0 and series.notna().any():\r\n"
    "            z_scores[col] = float((float(user_numeric[col].iloc[0]) - mean) / std)\r\n"
    "        elif std == 0:\r\n"
    "            z_scores[col] = 0.0\r\n"
    "        else:\r\n"
    "            z_scores[col] = None\r\n"
    "    # ---------- cohort Manhattan distance ----------\r\n"
    "    distances = {}\r\n"
    "    for outcome in [0, 1]:\r\n"
    "        cohort = df[df[\"Outcome\"] == outcome][FEATURE_COLUMNS]\r\n"
    "        if len(cohort) == 0:\r\n"
    "            distances[outcome] = None\r\n"
    "            continue\r\n"
    "        diff = user_numeric.astype(float).subtract(cohort.mean().astype(float))\r\n"
    "        mad = float((diff.abs().sum(axis=1)).median())\r\n"
    "        distances[outcome] = {\r\n"
    "            \"cohort_size\": int(len(cohort)),\r\n"
    "            \"median_manhattan_distance\": mad,\r\n"
    "        }\r\n"
    "    # ---------- by-outcome means from the same dataset ----------\r\n"
    "    by_outcome: dict[str, dict[str, float]] = {}\r\n"
    "    for col in FEATURE_COLUMNS:\r\n"
    "        no_diabetes = df.loc[df[\"Outcome\"] == 0, col]\r\n"
    "        diabetes = df.loc[df[\"Outcome\"] == 1, col]\r\n"
    "        by_outcome[col] = {\r\n"
    "            \"no_diabetes_mean\": float(no_diabetes.mean()),\r\n"
    "            \"no_diabetes_median\": float(no_diabetes.median()),\r\n"
    "            \"no_diabetes_std\": float(no_diabetes.std()),\r\n"
    "            \"no_diabetes_min\": float(no_diabetes.min()),\r\n"
    "            \"no_diabetes_max\": float(no_diabetes.max()),\r\n"
    "            \"diabetes_mean\": float(diabetes.mean()),\r\n"
    "            \"diabetes_median\": float(diabetes.median()),\r\n"
    "            \"diabetes_std\": float(diabetes.std()),\r\n"
    "            \"diabetes_min\": float(diabetes.min()),\r\n"
    "            \"diabetes_max\": float(diabetes.max()),\r\n"
    "        }\r\n"
    "    return {\r\n"
    "        \"available\": True,\r\n"
    "        \"inputs\": values,\r\n"
    "        \"z_scores\": z_scores,\r\n"
    "        \"median_manhattan_distance_by_outcome\": distances,\r\n"
    "        \"by_outcome\": by_outcome,\r\n"
    "    }\r\n"
)

out = s[:i] + canonical + s[next_def:]
p.write_text(out, encoding="utf8")
print("rewrote _dataset_compare; new file length:", len(out))
