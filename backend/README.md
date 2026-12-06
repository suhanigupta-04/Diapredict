# DiaPredict backend (FastAPI)

Educational diabetes risk-screening API. It serves a model trained in `ml/` and
stores assessment history in SQLite. **This is not a diagnostic device.**

## Run

From the project root (`DiaPredict/`):

```bash
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Open `http://127.0.0.1:8000/docs` for the interactive API description.

Environment variables (see `.env.example`):

- `DIAPREDICT_DB` — SQLite file path (default `backend/diapredict.db`).
- `DIAPREDICT_CORS_ORIGINS` — comma-separated allowed origins for the React dev server.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Backend and model availability |
| GET | `/api/model-info` | Model metadata, metrics, calibration, limitations |
| POST | `/api/predict` | Validate input, run the fitted pipeline, store the assessment | The response includes the new record's `id`, usable with the endpoint above |
| GET | `/api/history?limit=50` | Stored assessment history |
| GET | `/api/history/{id}` | One stored assessment by id, or 404 |
| GET | `/api/dashboard` | Aggregates computed from stored records |

## Design rules enforced

- **No re-preprocessing in the backend.** `models/diabetes_model.pkl` contains the
  fitted imputation and scaling. The API sends raw validated values to it. Any
  backend-side imputation would silently differ from training.
- **No fake predictions.** If the model file is missing or corrupt, `/api/predict`
  returns `503` with a clear message; it never returns a random or hardcoded result.
- **Validation.** Pydantic bounds plus an explicit range check. Non-finite values
  and malformed JSON return `422`, and error responses do not echo the offending
  values (so a `NaN` can never leak into a response body).
- **Threshold.** `0.5` is the model's default decision threshold, reported as
  `threshold_used`. It is a modelling default, not a clinically validated cut-off.
- **Explanations use the fitted imputer's own medians.** Per-feature contributions
  are attributed against the median the imputer learned on the training split,
  read out of the `ColumnTransformer`'s `SimpleImputer`. Hardcoding a reference
  instead would make the contributions fail to sum to the true log-odds shift
  (the learned and hardcoded references differ materially, e.g. insulin 125 vs
  30), so the numbers would look plausible but be wrong. The sum of the
  contributions equals the true log-odds shift within the 4-decimal rounding.
- **Privacy.** Only the eight dataset features and the outcome are stored. No names,
  emails, or other identifiers.

## Tests

```bash
.venv\Scripts\python.exe -m pytest backend/tests -q
```

The suite exercises the real app against the real model with a temporary SQLite
file: every endpoint, input validation, determinism, that API probabilities match
`model.predict_proba` exactly, that a missing model yields `503`, and that the
sum of per-feature contributions equals the true log-odds shift against the
fitted imputer's medians.

## Project layout

```
backend/
  app/main.py          FastAPI app, schemas, endpoints
  requirements.txt
  .env.example
  tests/test_api.py    integration tests
```
