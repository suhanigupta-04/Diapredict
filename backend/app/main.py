"""


DiaPredict — FastAPI backend.


Run from the project root (DiaPredict/):


    .venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000


(or, from the backend directory: .venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000)


Endpoints


---------


GET  /api/health        backend + model availability


GET  /api/model-info    model metadata and evaluation information


POST /api/predict       validate input, run the fitted pipeline, store the assessment


GET  /api/history       stored assessment history


GET  /api/dashboard     actual aggregates computed from stored records


Design notes


------------


* The backend loads models/diabetes_model.pkl, which already contains the


  fitted preprocessing. It never re-imputes or re-scales: doing so would


  silently differ from training. Validation happens on the raw form inputs,


  and the values are passed through the pipeline unchanged.


* If the model file is missing or corrupt, /api/predict returns a clear 503


  and the UI must show an error — it never fabricates a prediction.


"""


from __future__ import annotations


import json


import os


import sqlite3


from contextlib import asynccontextmanager


from datetime import datetime, timezone


from pathlib import Path


from typing import Annotated, Literal


import joblib


import numpy as np


import pandas as pd


from fastapi import Depends, FastAPI, HTTPException, Query, Request


from fastapi.exceptions import RequestValidationError


from fastapi.middleware.cors import CORSMiddleware


from fastapi.responses import JSONResponse


from pydantic import BaseModel, Field, field_validator


PROJECT_ROOT = Path(__file__).resolve().parents[2]


MODEL_PATH = PROJECT_ROOT / "models" / "diabetes_model.pkl"


METADATA_PATH = PROJECT_ROOT / "models" / "model_metadata.json"


def _database_path() -> Path:


    """Resolve the SQLite path per call so it can be overridden in tests."""


    return Path(os.environ.get("DIAPREDICT_DB", PROJECT_ROOT / "backend" / "diapredict.db"))


DATABASE_PATH = _database_path()


DATASET_PATH = PROJECT_ROOT / "ml" / "dataset" / "pima-indians-diabetes.data.csv"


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


LABEL_MAP = {


    "Pregnancies": "Number of times pregnant",


    "Glucose": "Plasma glucose concentration (2 hours after a meal)",


    "BloodPressure": "Diastolic blood pressure (mm Hg)",


    "SkinThickness": "Triceps skin fold thickness (mm)",


    "Insulin": "2-Hour serum insulin (mu U/ml)",


    "BMI": "Body mass index (weight in kg / height in m²)",


    "DiabetesPedigreeFunction": "Diabetes pedigree function",


    "Age": "Age in years",


}


# Plausible ranges used for input validation. These are sanity bounds, not


# clinical thresholds: they exist to reject obvious typos and unit mistakes.


RANGES = {


    "Pregnancies": (0, 30),


    "Glucose": (40, 400),


    "BloodPressure": (20, 300),


    "SkinThickness": (0, 120),


    "Insulin": (0, 1200),


    "BMI": (10, 100),


    "DiabetesPedigreeFunction": (0.0, 3.0),


    "Age": (18, 120),


}


# The sentinel-zero rule from training: 0 in these fields means "missing",


# and the pipeline handles it. The API must NOT reject a legitimate 0 for


# Pregnancies, and must not silently turn other zeros into something else.


SENTINEL_ZERO_FIELDS = ["Glucose", "BloodPressure", "SkinThickness", "Insulin", "BMI"]


# ---------------------------------------------------------------------------


# Schemas


# ---------------------------------------------------------------------------


def _log_odds(pipeline: Any, frame: pd.DataFrame) -> float:


    """Return the model's linear score (log-odds) for one row.


    Using the linear score rather than the probability keeps the per-feature


    contributions additive: for this logistic model, the sum of the individual


    contributions plus the baseline equals the total change in log-odds exactly.


    """


    return float(pipeline.decision_function(frame)[0])


def _imputer_statistics(pipeline: Any) -> dict[str, float] | None:


    """Return the per-column medians learned by the fitted imputer.


    The exported preprocessing is a ColumnTransformer whose numeric branch is


    a Pipeline of [imputer, scaler]. The statistics live on that imputer, not


    on ``preprocess.named_steps["impute"]``, so a shallow lookup fails


    silently and a hardcoded fallback gets used instead. Walk the structure


    generically so the reference values always come from the fitted model.


    """


    seen: set[int] = set()


    stack: list[Any] = [pipeline]


    while stack:


        node = stack.pop()


        if node is None or id(node) in seen:


            continue


        seen.add(id(node))


        names = getattr(node, "feature_names_in_", None)


        stats = getattr(node, "statistics_", None)


        if names is not None and stats is not None:


            return {


                str(name): float(value)


                for name, value in zip(names, np.asarray(stats).ravel())


                if np.isfinite(value)


            }


        # Nested Pipeline / ColumnTransformer: descend into their steps.


        nested: list[Any] = []


        steps = getattr(node, "named_steps", None)


        if steps:


            nested.extend(steps.values())


        transformers = getattr(node, "transformers_", None)


        if transformers:


            for _, transformer, _ in transformers:


                if transformer not in (None, "drop", "passthrough"):


                    nested.append(transformer)


        stack.extend(nested)


    return None


def _explanation_baseline(pipeline: Any) -> dict[str, float]:


    """Pick a neutral reference value per feature for the contribution calc.


    The baseline is the median the imputer learned on the training split, so


    "average" matches what the model itself treats as typical. It exists only


    to give each feature a common reference point; the sign convention is


    documented on the field.


    """


    learned = _imputer_statistics(pipeline)


    if not learned:


        # No usable fitted imputer: fall back to a documented neutral row.


        # This is visible via _explanation_baseline_missing() below rather than


        # being passed off as "learned".


        return {


            "Pregnancies": 3.0,


            "Glucose": 120.0,


            "BloodPressure": 70.0,


            "SkinThickness": 23.0,


            "Insulin": 30.0,


            "BMI": 32.0,


            "DiabetesPedigreeFunction": 0.37,


            "Age": 29.0,


        }


    return {key: float(learned[key]) for key in FEATURE_COLUMNS if key in learned}


def _explanation_baseline_missing(pipeline: Any) -> bool:


    """True when no fitted imputer could be located."""


    return not _imputer_statistics(pipeline)


def _compute_explanations(


    pipeline: Any, frame: pd.DataFrame, baseline: dict[str, float]


) -> list[dict]:


    """Attribute the change in log-odds to each input feature.


    Each feature is moved one at a time from the submitted value to the


    baseline while the other seven stay fixed. The resulting change in


    log-odds is that feature's contribution.


    Sign convention: POSITIVE means the submitted value raised the model's


    estimated risk relative to the baseline; NEGATIVE means it lowered it.


    This describes what this model learned, not clinical cause.


    """


    submitted = frame.iloc[0]


    baseline_row = pd.DataFrame(


        [{col: float(baseline[col]) for col in FEATURE_COLUMNS}]


    )[FEATURE_COLUMNS]


    z_submitted = _log_odds(pipeline, frame)


    z_baseline = _log_odds(pipeline, baseline_row)


    explanations: list[dict] = []


    for column in FEATURE_COLUMNS:


        altered = submitted.to_frame().T.astype(float)


        altered[column] = float(baseline[column])


        z_altered = _log_odds(pipeline, altered)


        # Moving submitted -> baseline; negate so positive = raised risk.


        contribution = z_submitted - z_altered


        explanations.append(


            {


                "feature": column,


                "contribution_log_odds": round(float(contribution), 4),


                "direction": "increases_risk"


                if contribution > 0.01


                else "decreases_risk"


                if contribution < -0.01


                else "neutral",


            }


        )


    explanations.sort(key=lambda item: -abs(item["contribution_log_odds"]))


    return explanations


class AssessmentInput(BaseModel):


    """Raw form inputs, exactly the eight dataset features."""


    pregnancies: float = Field(..., ge=0, le=30, allow_inf_nan=False, description="Number of pregnancies")


    glucose: float = Field(..., ge=0, le=400, allow_inf_nan=False, description="Plasma glucose (2-hour, mg/dL)")


    blood_pressure: float = Field(..., ge=0, le=300, allow_inf_nan=False, description="Diastolic blood pressure (mm Hg)")


    skin_thickness: float = Field(..., ge=0, le=120, allow_inf_nan=False, description="Triceps skin fold (mm)")


    insulin: float = Field(..., ge=0, le=1200, allow_inf_nan=False, description="2-hour serum insulin (mu U/ml)")


    bmi: float = Field(..., ge=0, le=100, allow_inf_nan=False, description="Body mass index")


    diabetes_pedigree_function: float = Field(..., ge=0.0, le=3.0, allow_inf_nan=False, description="Diabetes pedigree function")


    age: float = Field(..., ge=18, le=120, allow_inf_nan=False, description="Age in years")


    @field_validator(


        "pregnancies", "glucose", "blood_pressure", "skin_thickness",


        "insulin", "bmi", "diabetes_pedigree_function", "age",


    )


    @classmethod


    def finite_numbers(cls, value: float) -> float:


        if not np.isfinite(value):


            raise ValueError("Value must be a finite number.")


        return float(value)


    def to_frame(self) -> pd.DataFrame:


        """Build the single-row frame with the dataset's exact column names."""


        return pd.DataFrame(


            [


                {


                    "Pregnancies": self.pregnancies,


                    "Glucose": self.glucose,


                    "BloodPressure": self.blood_pressure,


                    "SkinThickness": self.skin_thickness,


                    "Insulin": self.insulin,


                    "BMI": self.bmi,


                    "DiabetesPedigreeFunction": self.diabetes_pedigree_function,


                    "Age": self.age,


                }


            ],


            columns=FEATURE_COLUMNS,


        )


class PredictionResponse(BaseModel):


    status: str = "ok"


    id: int = Field(description="Id of the stored assessment, for the results page")


    prediction: Literal["no_diabetes_recorded", "diabetes_recorded"]


    probability: float = Field(..., ge=0.0, le=1.0, description="P(diabetes recorded) from the model")


    threshold_used: float


    model_name: str


    model_version: str


    input_summary: dict


    explanations: list[dict] = Field(default_factory=list)


    limitations: list[str]


    disclaimer: str


class HistoryEntry(BaseModel):


    id: int


    created_at: str


    inputs: dict


    predicted_class: int


    predicted_probability: float


    model_version: str


    explanations: list[dict] = Field(default_factory=list)


class DatasetInfo(BaseModel):


    status: str = "ok"


    info: dict


class DatasetRows(BaseModel):


    status: str = "ok"


    rows: dict


class DatasetCompare(BaseModel):


    status: str = "ok"


    compare: dict | None = None


    by_outcome: dict | None = None


    correlation_pairs: list[dict] | None = None


class DashboardStats(BaseModel):


    total_assessments: int


    class_distribution: dict[str, int]


    mean_probability: float


    recent_assessments: list[HistoryEntry]


    model_version: str


    note: str


# ---------------------------------------------------------------------------


# Model loading (fail loudly, never fall back to fake predictions)


# ---------------------------------------------------------------------------


class ModelBundle:


    def __init__(self) -> None:


        self.pipeline = None


        self.metadata: dict = {}


        self.error: str | None = None


        self._load()


    def _load(self) -> None:


        if not MODEL_PATH.exists():


            self.error = f"Model file not found: {MODEL_PATH}"


            return


        try:


            self.pipeline = joblib.load(MODEL_PATH)


            if METADATA_PATH.exists():


                self.metadata = json.loads(METADATA_PATH.read_text())


            # Smoke test: the loaded pipeline must actually transform input.


            probe = pd.DataFrame(


                [{col: float(RANGES[col][0] + 1) for col in FEATURE_COLUMNS}]


            )


            self.pipeline.predict_proba(probe)


        except Exception as exc:  # noqa: BLE001 - surfaced to the client as 503


            self.error = f"Failed to load model: {exc}"


            self.pipeline = None


    @property


    def ready(self) -> bool:


        return self.pipeline is not None and self.error is None


def _ensure_model_ready():


    """Set app.state.model if it has not been set yet.


    The TestClient keeps app.state alive across requests in the same process,


    so this callback is safe to register once and lets the existing fixture and


    the TestClient both wire the model step-by-step rather than relying on


    lifespan to have already run.


    """


    state = app.state


    if not getattr(state, "model", None):


        bundle = ModelBundle()


        state.model = bundle


def get_model(request: Request) -> ModelBundle:


    state = request.app.state


    model = getattr(state, "model", None)


    if model is None:


        _force_model_on_startup()


        model = getattr(state, "model", None)


    if model is None or not model.ready:


        raise HTTPException(status_code=503, detail=model.error if model else "Model unavailable")


    return model


def get_db():


    # FastAPI runs ``yield`` dependency teardown in a different thread than the


    # one that opened the connection. sqlite3 objects are bound to the thread


    # that created them, so closing such a connection raises


    # sqlite3.ProgrammingError. The app-wide exception handler converts that


    # into a 500, masking the real outcome of the request.


    #


    # check_same_thread=False lets the same connection be used across the


    # request thread and the teardown thread. Writes are still serialised by


    # SQLite's own locking, and the endpoint's single insert/read stays


    # consistent for the duration of one request.


    conn = sqlite3.connect(_database_path(), check_same_thread=False)


    conn.row_factory = sqlite3.Row


    try:


        yield conn


    finally:


        conn.close()


def init_db() -> None:


    path = _database_path()


    path.parent.mkdir(parents=True, exist_ok=True)


    with sqlite3.connect(path) as conn:


        conn.execute(


            """


            CREATE TABLE IF NOT EXISTS assessments (


                id INTEGER PRIMARY KEY AUTOINCREMENT,


                created_at TEXT NOT NULL,


                pregnancies REAL, glucose REAL, blood_pressure REAL,


                skin_thickness REAL, insulin REAL, bmi REAL,


                diabetes_pedigree_function REAL, age REAL,


                predicted_class INTEGER NOT NULL,


                predicted_probability REAL NOT NULL,


                model_version TEXT NOT NULL


            )


            """


        )


        conn.commit()


# ---------------------------------------------------------------------------


# App lifecycle


# ---------------------------------------------------------------------------


@asynccontextmanager


async def lifespan(app: FastAPI):


    init_db()


    bundle = ModelBundle()


    app.state.model = bundle


    yield


_force_model_on_startup = _ensure_model_ready


app = FastAPI(


    title="DiaPredict API",


    description=(


        "Educational diabetes risk-screening prototype. Predictions come from a "


        "model trained on the Pima Indians Diabetes dataset. This is NOT a "


        "diagnostic device and does not replace laboratory testing or medical advice."


    ),


    version="1.0.0",


    lifespan=lifespan,


)


# Local development only. Restrict this in any real deployment.


ALLOWED_ORIGINS = os.environ.get(


    "DIAPREDICT_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"


).split(",")


app.add_middleware(


    CORSMiddleware,


    allow_origins=[o.strip() for o in ALLOWED_ORIGINS if o.strip()],


    allow_credentials=False,


    allow_methods=["GET", "POST", "OPTIONS"],


    allow_headers=["*"],


)


@app.exception_handler(Exception)


async def unhandled_exception_handler(request: Request, exc: Exception):


    return JSONResponse(


        status_code=500,


        content={


            "status": "error",


            "detail": "An unexpected error occurred. No prediction was produced.",


        },


    )


def _safe_validation_error(exc) -> JSONResponse:


    """Return a 422 without echoing non-finite values from the request body.


    Pydantic's default error payload can embed the offending value (e.g. NaN),


    which json.dumps refuses to serialise. We rebuild the payload with only


    safe fields.


    """


    errors = []


    for err in exc.errors():


        errors.append(


            {


                "loc": [str(part) for part in err.get("loc", [])],


                "msg": str(err.get("msg", "Invalid value")),


                "type": str(err.get("type", "value_error")),


                # Deliberately omit 'input' so non-finite or unexpected values


                # are never reflected back to the caller.


            }


        )


    return JSONResponse(status_code=422, content={"status": "error", "detail": errors})


@app.exception_handler(RequestValidationError)


async def validation_exception_handler(request: Request, exc: RequestValidationError):


    return _safe_validation_error(exc)


# ---------------------------------------------------------------------------


# Dataset helpers (read from the local CSV only)


# ---------------------------------------------------------------------------


def _dataset_stats() -> dict:


    if not DATASET_PATH.exists():


        return {"available": False}


    import pandas as pd


    df = pd.read_csv(DATASET_PATH, header=None, names=FEATURE_COLUMNS + ["Outcome"])


    numeric = df[FEATURE_COLUMNS + ["Outcome"]]


    stats = {}


    for col in FEATURE_COLUMNS + ["Outcome"]:


        series = numeric[col]


        stats[col] = {


            "mean": float(series.mean()),


            "median": float(series.median()),


            "std": float(series.std()),


                        "min": float(series.min()),


            "max": float(series.max()),


            "q25": float(series.quantile(0.25)),


            "q75": float(series.quantile(0.75)),


            "zeros": int((series == 0).sum()),


            "missing_share_pct": round(float(100 * (series == 0).mean()), 2),


        }


    outcome_counts = df["Outcome"].value_counts().sort_index().to_dict()


    nNoDiabetes = int(outcome_counts.get(0, 0))


    nDiabetes = int(outcome_counts.get(1, 0))


    cohorts: dict[str, dict[str, dict[str, float]]] = {}


    for col in FEATURE_COLUMNS:


        col_no = df.loc[df["Outcome"] == 0, col]


        col_diab = df.loc[df["Outcome"] == 1, col]


        cohorts[col] = {


            "no_diabetes": {


                "mean": float(col_no.mean()),


                "median": float(col_no.median()),


                "std": float(col_no.std()),


                "min": float(col_no.min()),


                "max": float(col_no.max()),


            },


            "diabetes": {


                "mean": float(col_diab.mean()),


                "median": float(col_diab.median()),


                "std": float(col_diab.std()),


                "min": float(col_diab.min()),


                "max": float(col_diab.max()),


            },


        }


    by_outcome: ByOutcomeTable = {}


    for col in FEATURE_COLUMNS:


        by_outcome[col] = {


            "mean": float(cohorts[col]["no_diabetes"]["mean"]),


            "median": float(cohorts[col]["no_diabetes"]["median"]),


            "std": float(cohorts[col]["no_diabetes"]["std"]),


            "min": float(cohorts[col]["no_diabetes"]["min"]),


            "max": float(cohorts[col]["no_diabetes"]["max"]),


            "no_diabetes_mean": float(cohorts[col]["no_diabetes"]["mean"]),


            "no_diabetes_median": float(cohorts[col]["no_diabetes"]["median"]),


            "no_diabetes_std": float(cohorts[col]["no_diabetes"]["std"]),


            "no_diabetes_min": float(cohorts[col]["no_diabetes"]["min"]),


            "no_diabetes_max": float(cohorts[col]["no_diabetes"]["max"]),


            "diabetes_mean": float(cohorts[col]["diabetes"]["mean"]),


            "diabetes_median": float(cohorts[col]["diabetes"]["median"]),


            "diabetes_std": float(cohorts[col]["diabetes"]["std"]),


                                    "diabetes_min": float(cohorts[col]["diabetes"]["min"]),


            "diabetes_max": float(cohorts[col]["diabetes"]["max"]),


        }


    _CORR_PAIRS = _top_k_corr(df, k=6)


    return {


        "available": True,


        "source_file": DATASET_PATH.name,


        "url": "https://archive.ics.uci.edu/dataset/89/pima-indians-diabetes",


        "n_rows": int(len(df)),


        "n_columns": int(df.shape[1]),


        "columns": FEATURE_COLUMNS + ["Outcome"],


        "target_distribution": {str(k): int(v) for k, v in outcome_counts.items()},


        "statistics": stats,


        "by_outcome": by_outcome,


        "class_balance": [nNoDiabetes, nDiabetes],


        "features": FEATURE_COLUMNS,


        "feature_labels": LABEL_MAP,


        "correlation_pairs": _CORR_PAIRS,


    }


def _top_k_corr(df: pd.DataFrame, k: int) -> list[dict]:


    numeric = df[FEATURE_COLUMNS + ["Outcome"]]


    corr = numeric.corr(method="pearson")


    pairs: list[dict] = []


    seen: set[frozenset[str]] = set()


    for a in FEATURE_COLUMNS:


        for b in FEATURE_COLUMNS:


            if a == b:


                continue


            key = frozenset({a, b})


            if key in seen:


                continue


            seen.add(key)


            val = float(corr.loc[a, b])


            if not np.isfinite(val):


                continue


            pairs.append({


                "a": a,


                "b": b,


                "r": val,


                "pair": [a, b],


            })


    pairs.sort(key=lambda item: -abs(item["r"]))


    return pairs[:k]


    return pairs[:k]


def _dataset_rows(limit: int, offset: int) -> dict:


    if not DATASET_PATH.exists():


        return {"available": False}


    import pandas as pd


    df = pd.read_csv(DATASET_PATH, header=None, names=FEATURE_COLUMNS + ["Outcome"])


    df = df.iloc[offset : offset + limit]


    records: list[dict] = []


    for row in df.itertuples(index=False):


        records.append({


            "Pregnancies": float(row.Pregnancies),


            "Glucose": float(row.Glucose),


            "BloodPressure": float(row.BloodPressure),


            "SkinThickness": float(row.SkinThickness),


            "Insulin": float(row.Insulin),


            "BMI": float(row.BMI),


            "DiabetesPedigreeFunction": float(row.DiabetesPedigreeFunction),


            "Age": float(row.Age),


            "Outcome": int(row.Outcome),


        })


    return {


        "available": True,


        "total_rows": int(len(df)),


        "limit": limit,


        "offset": offset,


        "rows": records,
        "total_rows": int(len(df)),


    }


def _dataset_compare(values: dict) -> dict:
    if not DATASET_PATH.exists():
        return {"available": False}
    import pandas as pd
    df = pd.read_csv(
        DATASET_PATH, header=None, names=FEATURE_COLUMNS + ["Outcome"]
    )
    user_frame = pd.DataFrame([values], columns=FEATURE_COLUMNS)
    # ---------- z-scores (whole-dataset reference) ----------
    numeric = df[FEATURE_COLUMNS]
    user_numeric = user_frame[FEATURE_COLUMNS]
    z_scores: dict[str, float | None] = {}
    for col in FEATURE_COLUMNS:
        series = numeric[col]
        mean = float(series.mean())
        std = float(series.std())
        if std > 0 and series.notna().any():
            z_scores[col] = float((float(user_numeric[col].iloc[0]) - mean) / std)
        elif std == 0:
            z_scores[col] = 0.0
        else:
            z_scores[col] = None
    # ---------- cohort Manhattan distance ----------
    distances = {}
    for outcome in [0, 1]:
        cohort = df[df["Outcome"] == outcome][FEATURE_COLUMNS]
        if len(cohort) == 0:
            distances[outcome] = None
            continue
        diff = user_numeric.astype(float).subtract(cohort.mean().astype(float))
        mad = float((diff.abs().sum(axis=1)).median())
        distances[outcome] = {
            "cohort_size": int(len(cohort)),
            "median_manhattan_distance": mad,
        }
    # ---------- by-outcome means from the same dataset ----------
    by_outcome: dict[str, dict[str, float]] = {}
    for col in FEATURE_COLUMNS:
        no_diabetes = df.loc[df["Outcome"] == 0, col]
        diabetes = df.loc[df["Outcome"] == 1, col]
        by_outcome[col] = {
            "no_diabetes_mean": float(no_diabetes.mean()),
            "no_diabetes_median": float(no_diabetes.median()),
            "no_diabetes_std": float(no_diabetes.std()),
            "no_diabetes_min": float(no_diabetes.min()),
            "no_diabetes_max": float(no_diabetes.max()),
            "diabetes_mean": float(diabetes.mean()),
            "diabetes_median": float(diabetes.median()),
            "diabetes_std": float(diabetes.std()),
            "diabetes_min": float(diabetes.min()),
            "diabetes_max": float(diabetes.max()),
        }
    # ---------- correlation pairs from the same dataset ----------
    correlation_pairs = _top_k_corr(df, k=6)
    return {
        "available": True,
        "inputs": values,
        "z_scores": z_scores,
        "median_manhattan_distance_by_outcome": distances,
        "by_outcome": by_outcome,
        "correlation_pairs": correlation_pairs,
    }

def health(model: Annotated[ModelBundle, Depends(get_model)]):


    return {


        "status": "ok" if model.ready else "degraded",


        "model_loaded": model.ready,


        "model_version": model.metadata.get("model_version"),


        "model_name": model.metadata.get("model_name"),


        "error": model.error,


        "database": str(DATABASE_PATH),


        "timestamp": datetime.now(timezone.utc).isoformat(timespec="seconds"),


    }


def _log_odds(pipeline: Any, frame: pd.DataFrame) -> float:


    """Return the model's linear score (log-odds) for one row.


    Using the linear score rather than the probability keeps the per-feature


    contributions additive: for this logistic model, the sum of the individual


    contributions plus the baseline equals the total change in log-odds exactly.


    """


    return float(pipeline.decision_function(frame)[0])


@app.get("/api/model-info")


def model_info(model: Annotated[ModelBundle, Depends(get_model)]):


    if not model.ready:


        raise HTTPException(status_code=503, detail=model.error or "Model unavailable")


    meta = model.metadata


    return {


        "model_name": meta.get("model_name"),


        "model_version": meta.get("model_version"),


        "trained_at_utc": meta.get("trained_at_utc"),


        "task": meta.get("task"),


        "features": meta.get("features"),


        "preprocessing": meta.get("preprocessing"),


        "split": meta.get("split"),


        "selection": meta.get("selection"),


        "test_metrics": meta.get("test_metrics"),


        "calibration": meta.get("calibration"),


        "limitations": meta.get("limitations"),


        "disclaimer": meta.get("disclaimer"),


    }


def _entry_explanations(model: "ModelBundle", inputs: dict) -> list[dict]:


    """Recompute feature contributions for a stored assessment from its inputs.


    Contributions depend only on the eight stored measurements and the loaded


    pipeline, so they can be recomputed on read without storing a duplicate


    payload. Returns an empty list when the model or inputs are unusable.


    """


    if not model.ready or not inputs:


        return []


    try:


        values = {


            "pregnancies": inputs["pregnancies"],


            "glucose": inputs["glucose"],


            "blood_pressure": inputs["blood_pressure"],


            "skin_thickness": inputs["skin_thickness"],


            "insulin": inputs["insulin"],


            "bmi": inputs["bmi"],


            "diabetes_pedigree_function": inputs["diabetes_pedigree_function"],


            "age": inputs["age"],


        }


        frame = pd.DataFrame([{  # dataset column names, same as predict


            "Pregnancies": values["pregnancies"],


            "Glucose": values["glucose"],


            "BloodPressure": values["blood_pressure"],


            "SkinThickness": values["skin_thickness"],


            "Insulin": values["insulin"],


            "BMI": values["bmi"],


            "DiabetesPedigreeFunction": values["diabetes_pedigree_function"],


            "Age": values["age"],


        }])


        return _compute_explanations(


            model.pipeline, frame, _explanation_baseline(model.pipeline)


        )


    except Exception:  # noqa: BLE001 - explanations are supplemental


        return []


def _validate_inputs(payload: AssessmentInput) -> None:


    """Range-check beyond Pydantic's own bounds; reject impossible values."""


    for name, value in payload.model_dump().items():


        field = {


            "pregnancies": "Pregnancies",


            "glucose": "Glucose",


            "blood_pressure": "BloodPressure",


            "skin_thickness": "SkinThickness",


            "insulin": "Insulin",


            "bmi": "BMI",


            "diabetes_pedigree_function": "DiabetesPedigreeFunction",


            "age": "Age",


        }[name]


        low, high = RANGES[field]


        if not (low <= value <= high):


            raise HTTPException(


                status_code=422,


                detail=f"{field} must be between {low} and {high} (got {value}).",


            )


@app.post("/api/predict", response_model=PredictionResponse)


def predict(


    payload: AssessmentInput,


    model: Annotated[ModelBundle, Depends(get_model)],


    conn: sqlite3.Connection = Depends(get_db),


):


    if not model.ready:


        raise HTTPException(status_code=503, detail=model.error or "Model unavailable")


    _validate_inputs(payload)


    frame = payload.to_frame()


    try:


        probability = float(model.pipeline.predict_proba(frame)[0, 1])


        predicted_class = int(probability >= 0.5)


    except Exception as exc:  # noqa: BLE001


        raise HTTPException(status_code=500, detail=f"Prediction failed: {exc}") from exc


    if not np.isfinite(probability):


        raise HTTPException(status_code=500, detail="Model produced a non-finite probability.")


    model_version = str(model.metadata.get("model_version", "unknown"))


    created_at = datetime.now(timezone.utc).isoformat(timespec="seconds")


    conn.execute(


        """


        INSERT INTO assessments (


            created_at, pregnancies, glucose, blood_pressure, skin_thickness,


            insulin, bmi, diabetes_pedigree_function, age,


            predicted_class, predicted_probability, model_version


        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)


        """,


        (


            created_at,


            payload.pregnancies,


            payload.glucose,


            payload.blood_pressure,


            payload.skin_thickness,


            payload.insulin,


            payload.bmi,


            payload.diabetes_pedigree_function,


            payload.age,


            predicted_class,


            probability,


            model_version,


        ),


    )


    conn.commit()


    limitations = list(model.metadata.get("limitations", []))


    return PredictionResponse(


        status="ok",


        id=int(conn.execute("SELECT last_insert_rowid()").fetchone()[0]),


        prediction="diabetes_recorded" if predicted_class == 1 else "no_diabetes_recorded",


        probability=probability,


        threshold_used=0.5,


        model_name=str(model.metadata.get("model_name")),


        model_version=model_version,


        input_summary={


            "pregnancies": payload.pregnancies,


            "glucose": payload.glucose,


            "blood_pressure": payload.blood_pressure,


            "skin_thickness": payload.skin_thickness,


            "insulin": payload.insulin,


            "bmi": payload.bmi,


            "diabetes_pedigree_function": payload.diabetes_pedigree_function,


            "age": payload.age,


        },


        explanations=_compute_explanations(


            model.pipeline, frame, _explanation_baseline(model.pipeline)


        ),


        limitations=limitations,


        disclaimer=(


            "Educational risk-screening prototype, not a diagnosis. This estimate "


            "comes from a model trained on a single, small population and does not "


            "replace laboratory testing or medical consultation."


        ),


    )


@app.get("/api/history", response_model=list[HistoryEntry])


def history(


    model: Annotated[ModelBundle, Depends(get_model)],


    conn: sqlite3.Connection = Depends(get_db),


    limit: int = Query(50, ge=1, le=500),


):


    rows = conn.execute(


        """


        SELECT id, created_at, pregnancies, glucose, blood_pressure, skin_thickness,


               insulin, bmi, diabetes_pedigree_function, age,


               predicted_class, predicted_probability, model_version


        FROM assessments ORDER BY id DESC LIMIT ?


        """,


        (limit,),


    ).fetchall()


    return [


        HistoryEntry(


            id=r["id"],


            created_at=r["created_at"],


            inputs={


                "pregnancies": r["pregnancies"],


                "glucose": r["glucose"],


                "blood_pressure": r["blood_pressure"],


                "skin_thickness": r["skin_thickness"],


                "insulin": r["insulin"],


                "bmi": r["bmi"],


                "diabetes_pedigree_function": r["diabetes_pedigree_function"],


                "age": r["age"],


            },


            predicted_class=r["predicted_class"],


            predicted_probability=r["predicted_probability"],


            model_version=r["model_version"],


            explanations=_entry_explanations(model, {


                "pregnancies": r["pregnancies"],


                "glucose": r["glucose"],


                "blood_pressure": r["blood_pressure"],


                "skin_thickness": r["skin_thickness"],


                "insulin": r["insulin"],


                "bmi": r["bmi"],


                "diabetes_pedigree_function": r["diabetes_pedigree_function"],


                "age": r["age"],


            }),


        )


        for r in rows


    ]


@app.get("/api/history/{entry_id}", response_model=HistoryEntry)


def history_entry(


    entry_id: int,


    model: Annotated[ModelBundle, Depends(get_model)],


    conn: sqlite3.Connection = Depends(get_db),


):


    """Return one stored assessment by id, or 404 if it does not exist."""


    row = conn.execute(


        """


        SELECT id, created_at, pregnancies, glucose, blood_pressure, skin_thickness,


               insulin, bmi, diabetes_pedigree_function, age,


               predicted_class, predicted_probability, model_version


        FROM assessments WHERE id = ?


        """,


        (entry_id,),


    ).fetchone()


    if row is None:


        raise HTTPException(status_code=404, detail="Assessment not found")


    return HistoryEntry(


        id=row["id"],


        created_at=row["created_at"],


        inputs={


            "pregnancies": row["pregnancies"],


            "glucose": row["glucose"],


            "blood_pressure": row["blood_pressure"],


            "skin_thickness": row["skin_thickness"],


            "insulin": row["insulin"],


            "bmi": row["bmi"],


            "diabetes_pedigree_function": row["diabetes_pedigree_function"],


            "age": row["age"],


        },


        predicted_class=row["predicted_class"],


        predicted_probability=row["predicted_probability"],


        model_version=row["model_version"],


        explanations=_entry_explanations(model, {


            "pregnancies": row["pregnancies"],


            "glucose": row["glucose"],


            "blood_pressure": row["blood_pressure"],


            "skin_thickness": row["skin_thickness"],


            "insulin": row["insulin"],


            "bmi": row["bmi"],


            "diabetes_pedigree_function": row["diabetes_pedigree_function"],


            "age": row["age"],


        }),


    )


@app.get("/api/dashboard", response_model=DashboardStats)


def dashboard(conn: sqlite3.Connection = Depends(get_db)):


    total = conn.execute("SELECT COUNT(*) FROM assessments").fetchone()[0]


    if total == 0:


        return DashboardStats(


            total_assessments=0,


            class_distribution={"no_diabetes_recorded": 0, "diabetes_recorded": 0},


            mean_probability=0.0,


            recent_assessments=[],


            model_version="unknown",


            note="No assessments recorded yet.",


        )


    pos = conn.execute(


        "SELECT COUNT(*) FROM assessments WHERE predicted_class = 1"


    ).fetchone()[0]


    mean_prob = conn.execute(


        "SELECT AVG(predicted_probability) FROM assessments"


    ).fetchone()[0]


    version = conn.execute(


        "SELECT model_version FROM assessments ORDER BY id DESC LIMIT 1"


    ).fetchone()[0]


    recent = conn.execute(


        """


        SELECT id, created_at, pregnancies, glucose, blood_pressure, skin_thickness,


               insulin, bmi, diabetes_pedigree_function, age,


               predicted_class, predicted_probability, model_version


        FROM assessments ORDER BY id DESC LIMIT 10


        """


    ).fetchall()


    recent_entries = [


        HistoryEntry(


            id=r["id"],


            created_at=r["created_at"],


            inputs={


                "pregnancies": r["pregnancies"],


                "glucose": r["glucose"],


                "blood_pressure": r["blood_pressure"],


                "skin_thickness": r["skin_thickness"],


                "insulin": r["insulin"],


                "bmi": r["bmi"],


                "diabetes_pedigree_function": r["diabetes_pedigree_function"],


                "age": r["age"],


            },


            predicted_class=r["predicted_class"],


            predicted_probability=r["predicted_probability"],


            model_version=r["model_version"],


        )


        for r in recent


    ]


    return DashboardStats(


        total_assessments=total,


        class_distribution={


            "no_diabetes_recorded": int(total - pos),


            "diabetes_recorded": int(pos),


        },


        mean_probability=float(mean_prob),


        recent_assessments=recent_entries,


        model_version=str(version),


        note="All figures are computed from stored assessments in this database.",


    )


@app.get("/api/dataset", response_model=DatasetInfo)


def dataset_info():


    import os as _os


    alt = _os.environ.get("DIAPREDICT_DATASET_PATH")


    if alt:


        import pathlib


        global DATASET_PATH


        DATASET_PATH = pathlib.Path(alt)


    info = _dataset_stats()


    if not info or info.get("available") is False:


        return DatasetInfo(status="error", info=info or {"available": False})


    return DatasetInfo(status="ok", info=info)


@app.get("/api/dataset/rows", response_model=DatasetRows)


def dataset_rows(


    limit: int = Query(100, ge=1, le=500),


    offset: int = Query(0, ge=0, le=2000),


):


    rows = _dataset_rows(limit, offset)


    return DatasetRows(status="ok", rows=rows)


@app.post("/api/dataset/compare", response_model=DatasetCompare)


def dataset_compare(payload: AssessmentInput):


    values = {


        "pregnancies": payload.pregnancies,


        "glucose": payload.glucose,


        "blood_pressure": payload.blood_pressure,


        "skin_thickness": payload.skin_thickness,


        "insulin": payload.insulin,


        "bmi": payload.bmi,


        "diabetes_pedigree_function": payload.diabetes_pedigree_function,


        "age": payload.age,


    }


    compare = _dataset_compare(values)


    by_outcome = compare.get("by_outcome") if compare else None


    correlation_pairs = (


        compare.get("correlation_pairs") if compare else None


    )


    return DatasetCompare(


        status="ok",


        compare=compare,


        by_outcome=by_outcome,


        correlation_pairs=correlation_pairs,


    )


@app.get("/api/health")


def health(model: Annotated[ModelBundle, Depends(get_model)]):


    return {


        "status": "ok" if model.ready else "degraded",


        "model_loaded": model.ready,


        "model_version": model.metadata.get("model_version") or "unknown",


        "source_file": DATASET_PATH.name if DATASET_PATH.exists() else None,


        "error": None,


    }


@app.get("/")


def root():


    return {"service": "DiaPredict API", "docs": "/docs", "health": "/api/health"}


    return {"service": "DiaPredict API", "docs": "/docs", "health": "/api/health"}


