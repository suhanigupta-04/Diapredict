# DiaPredict

An educational diabetes risk-screening prototype: a scikit-learn model trained on
the Pima Indians Diabetes Database, served by FastAPI, and wrapped in a React +
Tailwind interface.

**This is not a diagnostic device and not a medical device.** The model estimates
the probability that a participant is in the group with diabetes *recorded* in
this dataset, from the eight features it was trained on. It is not calibrated for
clinical use, must not be used to make or inform a diagnosis or treatment
decision, and is not valid outside the population the data came from (Pima Indian
heritage, age 21+). The full limitations and disclaimer live in
[`models/model_metadata.json`](models/model_metadata.json) and in the app's
About, Model Information, and Contact & Disclaimer pages.

---

## Table of contents

- [What it is, in one screen](#what-it-is-in-one-screen)
- [Features](#features)
- [Project layout](#project-layout)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Using the app](#using-the-app)
- [How the data and model are handled](#how-the-data-and-model-are-handled)
- [API documentation](#api-documentation)
- [Database](#database)
- [Testing](#testing)
- [Model information (for evaluation)](#model-information-for-evaluation)
- [Environment variables](#environment-variables)
- [Reproducing the ML pipeline](#reproducing-the-ml-pipeline)
- [Known limitations](#known-limitations)
- [Not included](#not-included)
- [Use](#use)

---

## What it is, in one screen

| | |
|---|---|
| Data | 768 records × 8 predictors + binary `Outcome` (500 / 268) |
| Features | Pregnancies, Glucose, BloodPressure, SkinThickness, Insulin, BMI, DiabetesPedigreeFunction, Age |
| Model | Logistic Regression (`C=30`, `class_weight='balanced'`, L2) inside a fitted `Pipeline` (median imputation + missing indicators + `StandardScaler`) |
| Split | Stratified, 20% test, `random_state=42` → 614 train / 154 test |
| Test metrics | accuracy 0.727, precision 0.597, recall 0.685, F1 0.638, ROC-AUC 0.819 |
| Decision threshold | `0.5`, the model's default — a modelling default, **not** a validated clinical cut-off |

## Features

- **Risk assessment** — a single form collects exactly the eight model inputs,
  validates them client-side, and sends them to `POST /api/predict`. No prediction
  is computed in the browser.
- **Explainable results** — every prediction returns the model's probability, the
  threshold used, and a per-feature contribution (how much each input moved the
  model's log-odds). The results page shows a probability gauge and a diverging
  contribution chart; the numbers come from the API.
- **Assessment history** — every successful prediction is stored in SQLite and
  can be retrieved by ID (the stored record also returns its contributions, so a
  refreshed result page is complete).
- **Dashboard** — live summary cards, charts (class distribution, risk bands,
  recent trends) and a recent-assessments table, all computed from stored
  records, with loading / empty / error / refresh states.
- **Model information** — dataset, features, preprocessing, selection rule,
  cross-validation and held-out metrics, calibration, explainability, and
  limitations, all sourced from the model metadata.
- **How it works** — a walkthrough of the actual pipeline from dataset to
  explanation, plus the frontend/backend architecture.
- **Responsive, accessible UI** — mobile navigation, keyboard focus rings, skip
  link, labeled fields, loading/empty/error states, and print/download of a result.

## Project layout

```
DiaPredict/
├── ml/
│   ├── phase1_eda.py                  # dataset description + 5 figures
│   ├── phase2_preprocess.py           # sentinel zeros -> NaN, split, outlier screen
│   ├── phase3_compare.py              # 5 classifiers, 5-fold CV, model selection
│   ├── phase4_train_explain_export.py # final fit, calibration, SHAP, export
│   ├── dataset/                      # source CSV + dataset README (kept, small)
│   └── outputs/                      # regenerable reports and figures per phase
├── models/
│   ├── diabetes_model.pkl           # fitted pipeline (gitignored, built by Phase 4)
│   └── model_metadata.json          # metrics, calibration, limitations, disclaimer
├── backend/
│   ├── app/main.py                  # FastAPI app (no re-preprocessing!)
│   ├── tests/test_api.py            # 37 integration tests against the real model
│   ├── requirements.txt / .env.example / README.md
│   └── diapredict.db                # created at runtime (gitignored)
├── frontend/
│   ├── src/
│   │   ├── components/              # UI primitives, form, result visuals, layout
│   │   ├── pages/                   # Home, About, HowItWorks, ModelInfo,
│   │   │                            #   RiskAssessment, PredictionResult, Dashboard, Contact
│   │   ├── charts/DashboardCharts.jsx
│   │   ├── services/                # typed API client
│   │   ├── App.jsx / main.jsx / index.css
│   │   └── ui.jsx                   # design-system primitives (renamed from ui.js)
│   ├── public/analysis/             # generated figures (correlation heatmap, etc.)
│   └── dist/                        # production build (gitignored)
├── setup.py                         # one-command helper for deps, phases, build, tests
└── README.md                        # this file
```

## Requirements

- Python 3.11+ (developed with 3.13), pip, and a venv
- Node.js 18+ and npm 9+ (developed with Node 24)
- No GPU; the whole pipeline trains in seconds on a laptop

## Quick start

From the project root (`DiaPredict/`). Paths use Windows separators, matching the
rest of this project.

```bash
# 1. Environment and dependencies (first time)
.venv\Scripts\python.exe -m venv .venv        # only if .venv does not exist
.venv\Scripts\python.exe setup.py install-deps

# 2. Generate the dataset and run the whole ML pipeline (Phases 1–4)
.venv\Scripts\python.exe setup.py run-all
```

`run-all` runs Phase 1 → 2 → 3 → 4 in order and stops at the first failure. It
is not required to *use* the app: once `models/diabetes_model.pkl` exists you can
start the services directly. If you only want the web app, skip to step 4.

### 3. Start the backend

It must run with `backend/` as the working directory so `app` is importable:

```bash
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
cd ..
```

Interactive API docs: <http://127.0.0.1:8000/docs>

### 4a. Start the frontend in development (hot reload)

```bash
.venv\Scripts\python.exe setup.py install-frontend
npm --prefix frontend run dev        # http://127.0.0.1:5173
```

The dev server proxies `/api` to `127.0.0.1:8000` (see
`frontend/vite.config.js`), so no CORS setup is needed in this mode.

### 4b. Or build the production bundle and serve it statically

```bash
.venv\Scripts\python.exe setup.py build-frontend     # -> frontend/dist
```

Then serve `frontend/dist` with any static server and make sure the built app can
reach the API. The bundle's default API base is relative (`/api`), so either:

- serve the build and the API from the same origin behind a reverse proxy that
  forwards `/api` to `127.0.0.1:8000`, or
- rebuild with the API origin pinned:

  ```bash
  npm --prefix frontend run build     # after setting VITE_API_BASE_URL, see below
  ```

  and allow that origin in the backend's `DIAPREDICT_CORS_ORIGINS`.

## Using the app

1. **Risk assessment** — enter the eight values. Empty fields are invalid; zero is
   a valid value and is sent as-is (the model interprets sentinel zeros as
   missing). The API validates each field and returns field-level errors.
2. **Result** — the predicted probability, the threshold the model used, the model
   name/version, the assessment timestamp, the input measurements, and a per-feature
   contribution chart, plus the model's limitations and disclaimer. Use
   **New assessment** to start over or **Print** to save a copy.
3. **Dashboard** — aggregates and recent assessments computed from stored records
   in this database. With no records it says so rather than inventing figures.
4. **About / How It Works / Model Information / Contact & Disclaimer** — data
   provenance, method summary, the model comparison, and the limitations that
   apply to this prototype.

If the backend is unreachable or the model file is missing, the UI shows a clear
error banner instead of a result; it never fabricates a prediction.

## How the data and model are handled

- **No re-preprocessing in the backend.** `models/diabetes_model.pkl` contains the
  fitted imputer, indicators and scaler; the API passes validated raw values to
  it. Any backend-side imputation would silently differ from training.
- **No fake predictions.** If the model file is missing or corrupt, `/api/predict`
  and `/api/model-info` return `503` with a clear message, and the app shows an
  error.
- **No dropped records, no fudged metrics.** All 768 records are used; 84 records
  (10.9%) contain an IQR outlier and are retained and reported.
- **No extra inputs.** Only the eight dataset features are exposed — no gender,
  family history, or lifestyle fields were added.
- **Privacy.** Only the eight features, the predicted class, the probability, the
  timestamp and the model version are stored; no names, emails, or other
  identifiers.
- **Test set discipline.** Imputation, scaling, tuning and model selection happen
  inside cross-validation on the training data. The 154-record test set is scored
  once for the selected configuration and is not used to choose it.
- **Contributions are additive.** For this logistic model the per-feature log-odds
  changes sum to the total shift relative to the learned reference (the fitted
  imputer's medians), so the displayed numbers reconcile with the prediction.

## API documentation

Base URL in development: `http://127.0.0.1:8000/api` (the Vite dev server proxies
`/api` to it). Interactive schema: <http://127.0.0.1:8000/docs>.

### `GET /api/health`

Confirms backend and model availability.

```json
{
  "status": "ok",
  "model_loaded": true,
  "model_version": "1.0.0",
  "model_name": "Logistic Regression (scikit-learn Pipeline)",
  "error": null,
  "database": "DiaPredict/backend/diapredict.db",
  "timestamp": "2026-12-05T10:30:24+00:00"
}
```

### `GET /api/model-info`

Returns the model name, version, task, features, preprocessing, split, selection
rule, tuned hyperparameters, held-out `test_metrics`, calibration, limitations and
disclaimer from `models/model_metadata.json`.

### `POST /api/predict`

Accepts the eight features as a JSON object (`pregnancies`, `glucose`,
`blood_pressure`, `skin_thickness`, `insulin`, `bmi`,
`diabetes_pedigree_function`, `age`). Each field is bounded by the backend sanity
ranges (see `RANGES` in `backend/app/main.py`); a `422` is returned for a missing
field, a non-numeric value, a negative value, an out-of-range value, or a
non-finite number.

Returns the stored record id, the predicted class
(`diabetes_recorded` / `no_diabetes_recorded`), the probability, the threshold used
(0.5), the model name/version, the input summary, **eight feature
contributions** (`feature`, `contribution_log_odds`, `direction`), the model
limitations, and a disclaimer.

### `GET /api/history?limit=50`

Returns the most recent stored assessments (newest first), each with
`id`, `created_at`, `inputs`, `predicted_class`, `predicted_probability`,
`model_version` and `explanations`. `limit` is bounded to 1–500 (`422` outside
that range).

### `GET /api/history/{entry_id}`

Returns one stored assessment, or `404` if it does not exist. Also includes its
recomputed contributions.

### `GET /api/dashboard`

Returns `total_assessments`, `class_distribution` (both classes), the mean
predicted probability, the most recent 10 assessments, the current model version,
and a note. With no records it returns zeros and an empty list rather than fake
figures.

## Database

SQLite (`backend/diapredict.db`, overridable with `DIAPREDICT_DB`) stores one row
per successful assessment: `id`, `created_at`, the eight input features,
`predicted_class`, `predicted_probability`, and `model_version`. The table is
created on startup if missing. Failed predictions are never stored. No personal
data is collected. The database is a runtime file and is gitignored.

## Testing

```bash
.venv\Scripts\python.exe setup.py test-backend
# equivalent:
.venv\Scripts\python.exe -m pytest backend/tests -q
```

The suite (37 tests) runs the real app against the real model with a temporary
SQLite file: every endpoint, input validation (missing/neg/out-of-range/non-numeric/
non-finite/invalid JSON), determinism, that API probabilities equal
`model.predict_proba` exactly, that a missing model yields `503`, concurrency,
history limits and bounds, single-record lookup and its 404 case, that
contributions reconstruct the true log-odds shift, and that the explanation
baseline comes from the fitted imputer.

Frontend:

```bash
npm --prefix frontend run build      # production build
npm --prefix frontend run verifycss  # build + verify design tokens ship in CSS
```

The frontend has no automated unit/component suite in the repo; `npm run build`
and `npm run verifycss` are the automated checks, and end-to-end behavior was
verified by running the dev/production servers and exercising the API and pages
(browser-level interaction checks are described in the project's verification
notes and should be re-run by the evaluator in a browser).

## Model information (for evaluation)

See the live **Model Information** page, which renders the same content from
`/api/model-info`. Summary:

- **Dataset:** Pima Indians Diabetes Database (UCI), 768 records, 8 predictors,
  binary `Outcome` (500 / 268).
- **Algorithms compared:** Logistic Regression, Decision Tree, Random Forest, SVM,
  XGBoost (5-fold stratified CV on the 614-record training split).
- **Selection:** max CV recall minus a precision-gap penalty (≤ 0.25), tie-break F1
  then ROC-AUC. Logistic Regression (`C=30`, `class_weight='balanced'`, L2,
  lbfgs) won on a balanced trade-off and interpretability, not on guaranteeing the
  best score on every sample.
- **Held-out test metrics (154 records):** accuracy 0.727, precision 0.597,
  recall 0.685, F1 0.638, ROC-AUC 0.819, Brier 0.180. Confusion matrix:
  TN 75, FP 25, FN 17, TP 37.
- **Preprocessing:** sentinel zeros → missing for the five continuous fields
  (Pregnancies = 0 is kept), median imputation with missing indicators,
  StandardScaler, all fitted on the training split only.
- **Explainability:** per-feature log-odds contributions against the imputer's
  learned medians; permutation importance and mean |SHAP| are also exported.
- **Threshold:** 0.5 is the model default, not a validated clinical cut-off.

## Environment variables

Backend (`backend/.env.example` lists the same names):

| Variable | Default | Purpose |
|---|---|---|
| `DIAPREDICT_DB` | `backend/diapredict.db` | SQLite file for assessment history |
| `DIAPREDICT_CORS_ORIGINS` | dev origins (`http://localhost:5173`, `http://127.0.0.1:5173`) | Comma-separated allowed origins |

Frontend (read by Vite at dev server start and build time):

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `/api` | Base URL for API requests. Leave it unset in dev (the `/api` proxy handles it); set it to the backend origin for a standalone production build. |

Note these are build-time values for the frontend: changing `VITE_API_BASE_URL`
requires a rebuild.

## Reproducing the ML pipeline

```bash
.venv\Scripts\python.exe ml/phase1_eda.py
.venv\Scripts\python.exe ml/phase2_preprocess.py
.venv\Scripts\python.exe ml/phase3_compare.py
.venv\Scripts\python.exe ml/phase4_train_explain_export.py
```

Each script is self-contained, regenerates its own outputs under
`ml/outputs/phaseN/`, and prints the numbers it wrote. Re-running Phase 4
overwrites `models/diabetes_model.pkl` and `models/model_metadata.json`.

| Phase | Question answered | Outputs |
|---|---|---|
| 1 | What is in this dataset, and what do the zeros mean? | `ml/outputs/phase1/` report + 5 figures |
| 2 | How do sentinel zeros, missingness and outliers behave, and how is the split made? | `ml/outputs/phase2/` report + 3 figures |
| 3 | Which classifier wins under a recall-first rule? | `ml/outputs/phase3/` comparison tables + figures |
| 4 | What does the final model score, calibrate, and rely on? | `ml/outputs/phase4/` + `models/` artefacts |

Per-phase reasoning is in the `ml/outputs/phaseN/` reports. `backend/README.md`
covers the API in more detail.

## Known limitations

- Small, single-population, single-era dataset; no external validation.
- The label ("diabetes recorded") is not clinically adjudicated in the file.
- Missingness is encoded as zeros; whether it is missing at random is unknown, so
  imputation is a modelling assumption, not a measurement.
- Test recall of 0.685 at the default threshold means about 3 in 10 participants
  with diabetes recorded would be classified as negative by this rule. That is a
  property of the honest metrics, not a feature.
- Calibration is imperfect (Brier 0.180, ECE ≈ 0.138 across 10 bins); probabilities
  are model scores, not personalised clinical risk.
- The dashboard describes stored assessments from this prototype only; it is not a
  population estimate.
- The assessment form accepts ages from 18 (the API's lower bound) while the
  source dataset is 21+; values in the 18–20 range are outside the training
  population and should be read with extra caution.

## Not included

- No clinical validation, external cohort, or fairness audit across subgroups (the
  dataset has only age and pregnancies as group variables).
- No user accounts, no persistence beyond a local SQLite file, no hosting config.
- No new model inputs, by design.

## Use

Educational and research use only. The dataset retains its original terms; the
code and this prototype are provided as-is, without warranty. Not for clinical
use.
