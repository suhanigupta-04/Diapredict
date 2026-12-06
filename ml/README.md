# DiaPredict ML pipeline

This directory contains the reproducible machine-learning workflow behind DiaPredict.

It is not part of the runtime app. The app loads a single exported artifact (`models/diabetes_model.pkl`) and never re-runs training or preprocessing.

## Overview

The workflow is split into phases so each step can be read, rerun, and inspected independently.

| Phase | File | What it does |
|---|---|---|
| 1 | `phase1_eda.py` | Load the dataset, describe it, flag data-quality issues, and emit figures and a report. |
| 2 | `phase2_preprocess.py` | Convert sentinel zeros to missing, split before any fitting, and document the leakage-safe preprocessing setup. |
| 3 | `phase3_compare.py` | Train and compare five classifiers with cross-validation, then select one for further tuning. |
| 4/5 | `phase4_train_explain_export.py` | Refine tuning, calibrate, explain, and export the final fitted pipeline plus metadata. |

## How to use the ML files

Run from the project root (`DiaPredict/`), using the included virtual environment.

### 1. Make sure the dataset is present

The ML scripts read `ml/dataset/pima-indians-diabetes.data.csv`.

If it is missing, download it once:

```bash
.venv\Scripts\python.exe setup.py run-phase1
```

That command downloads the dataset automatically and then runs Phase 1.

If you only want the dataset without running a phase, run:

```bash
.venv\Scripts\python.exe setup.py install-deps
```

and then place the CSV at `ml/dataset/pima-indians-diabetes.data.csv`.

### 2. Run the phases in order

Each phase is a standalone script. Run them one at a time, in order:

```bash
.venv\Scripts\python.exe ml/phase1_eda.py
.venv\Scripts\python.exe ml/phase2_preprocess.py
.venv\Scripts\python.exe ml/phase3_compare.py
.venv\Scripts\python.exe ml/phase4_train_explain_export.py
```

You do not need to rerun earlier phases to rerun a later one, as long as the dataset and earlier outputs still exist. Phase 4 is the only phase that writes the shipped app artifact.

### 3. Run the whole pipeline in one command

```bash
.venv\Scripts\python.exe setup.py run-all
```

This runs Phases 1 through 4 in order and stops at the first failure.

### 4. Check what is present

```bash
.venv\Scripts\python.exe setup.py status
```

## Which file does what

### `ml/phase1_eda.py`

Exploratory Data Analysis only. It:

- loads the headerless UCI CSV and attaches column names,
- checks the expected shape and the absence of blank cells,
- reports the target distribution,
- counts exact zeros and labels which ones are real missing markers,
- prints descriptive statistics and IQR outlier screening,
- writes five figures into `ml/outputs/phase1/`,
- writes `eda_report.md` and `eda_summary.json`.

It does **not** train a model and does **not** produce predictions.

### `ml/phase2_preprocess.py`

Preprocessing and leakage-safe split only. It:

- loads the raw dataset,
- converts sentinel zeros in five fields to missing,
- keeps `Pregnancies = 0` as valid,
- splits the data before any fitting or scaling,
- builds two preprocessing pipeline variants for comparison,
- scans for IQR outliers but does **not** delete any records,
- writes `preprocessing_report.md`, `preprocessing_report.json`, and three figures into `ml/outputs/phase2/`.

It does **not** train a model and does **not** produce predictions.

### `ml/phase3_compare.py`

Model comparison only. It:

- rebuilds the Phase 2 prepared frame and the identical split,
- wraps each classifier in the Phase 2 preprocessing pipeline,
- cross-validates five classifiers on the training split,
- tunes each one with a modest grid,
- scores the tuned models once on the held-out test split,
- selects one model using cross-validated recall with a precision-gap penalty,
- writes `model_comparison.csv`, `cv_results.csv`, `cv_per_fold.csv`, four figures, per-model reports, and `summary.json` into `ml/outputs/phase3/`.

It does **not** save a model for the app. That happens in Phase 4.

### `ml/phase4_train_explain_export.py`

Final tuning, calibration, explainability, and export. It:

- reloads the Phase 2 data and the Phase 3 selection,
- refines tuning of the selected model,
- evaluates on the test set at the default threshold,
- sweeps several decision thresholds and reports calibration,
- computes permutation importance and SHAP analyses,
- optional partial-dependence plots,
- exports the fitted pipeline to `models/diabetes_model.pkl`,
- writes `models/model_metadata.json`,
- writes explainability, threshold, and calibration artifacts into `ml/outputs/phase4/`.

It verifies the exported artifact by reloading it and re-predicting, so the shipped model reproduces the reported numbers.

## What the app actually uses

The runtime application does **not** run any of these scripts at request time.

It uses only:

- `models/diabetes_model.pkl`
- `models/model_metadata.json`

That means:

- preprocessing is frozen inside the exported pipeline,
- the backend does not re-impute or re-scale input values,
- the model file contains the fitted imputer and scaler learned during Phase 4.

## How to rerun after changing something

If you change dataset handling, preprocessing, model selection, or the export:

1. rerun the affected phase or phases in order,
2. confirm that Phase 4 writes `models/diabetes_model.pkl` and `models/model_metadata.json`,
3. if you want to be strict about the visual design system, run the frontend CSS check from `frontend/`:

```bash
cd frontend
npm run verifycss
```

That check is part of the frontend build verification, not the ML pipeline.

## How to reproduce the full project from scratch

A reasonable full reproduction order is:

```bash
.venv\Scripts\python.exe setup.py install-deps
.venv\Scripts\python.exe setup.py run-all
cd frontend
npm install
cd ..
```

After that:

- the backend can be started with uvicorn,
- the frontend can be started with `npm run dev` from `frontend/`,
- the backend tests can be run with:

```bash
.venv\Scripts\python.exe -m pytest backend/tests -q
```

## Important caveats

- The dataset is small and comes from a single population.
- The model is educational and is not a medical device.
- The default 0.5 threshold is a modeling default, not a validated clinical cut-off.
- Sentiment, tone, or wording changes in this file do not affect the model. Only a rerun of the relevant phase changes the model or its reported numbers.
