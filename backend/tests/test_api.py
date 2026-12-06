"""
DiaPredict — backend integration tests.

Run from the project root (DiaPredict/):

    .venv/Scripts/python.exe -m pytest backend/tests -v

These tests exercise the real FastAPI app against the real exported model
and a temporary SQLite database. They never mock predictions: if the model
file is missing or broken, the predict tests fail rather than pass on fake data.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT / "backend"))

os.environ.setdefault(
    "DIAPREDICT_DB", str(PROJECT_ROOT / "backend" / "test_diapredict.db")
)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app, init_db  # noqa: E402


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """Client backed by a temporary database and the real model file."""
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DIAPREDICT_DB", str(db_path))
    init_db()

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.clear()


VALID_PAYLOAD = {
    "pregnancies": 6,
    "glucose": 148,
    "blood_pressure": 72,
    "skin_thickness": 35,
    "insulin": 0,
    "bmi": 33.6,
    "diabetes_pedigree_function": 0.627,
    "age": 50,
}


class TestHealth:
    def test_health_ok(self, client):
        r = client.get("/api/health")
        assert r.status_code == 200
        body = r.json()
        assert body["status"] in {"ok", "degraded"}
        assert body["model_loaded"] is True
        assert body["model_version"] == "1.0.0"
        assert body["error"] is None

    def test_root(self, client):
        r = client.get("/")
        assert r.status_code == 200
        assert r.json()["service"] == "DiaPredict API"


class TestModelInfo:
    def test_model_info_matches_metadata(self, client):
        r = client.get("/api/model-info")
        assert r.status_code == 200
        body = r.json()
        assert body["model_version"] == "1.0.0"
        assert len(body["features"]) == 8
        assert body["test_metrics"]["recall"] == pytest.approx(0.6851851851851852, abs=1e-6)
        assert "limitations" in body and len(body["limitations"]) >= 3

    def test_model_info_has_disclaimer(self, client):
        r = client.get("/api/model-info")
        assert r.status_code == 200
        assert "not a medical device" in r.json()["disclaimer"].lower() or "not a" in r.json()["disclaimer"].lower()


class TestPredict:
    def test_predict_returns_probabilities(self, client):
        r = client.post("/api/predict", json=VALID_PAYLOAD)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"] == "ok"
        assert body["prediction"] in {"diabetes_recorded", "no_diabetes_recorded"}
        assert 0.0 <= body["probability"] <= 1.0
        assert body["model_version"] == "1.0.0"
        assert body["threshold_used"] == 0.5
        assert isinstance(body["id"], int) and body["id"] >= 1
        assert len(body["limitations"]) >= 3
        assert "not a diagnosis" in body["disclaimer"].lower()

    def test_prediction_is_deterministic(self, client):
        a = client.post("/api/predict", json=VALID_PAYLOAD).json()
        b = client.post("/api/predict", json=VALID_PAYLOAD).json()
        assert a["probability"] == b["probability"]
        assert a["prediction"] == b["prediction"]

    def test_high_glucose_increases_probability(self, client):
        low = client.post(
            "/api/predict",
            json={**VALID_PAYLOAD, "glucose": 80, "bmi": 22, "age": 25, "pregnancies": 1},
        ).json()["probability"]
        high = client.post(
            "/api/predict",
            json={**VALID_PAYLOAD, "glucose": 190, "bmi": 45, "age": 60, "pregnancies": 10},
        ).json()["probability"]
        assert high > low, (low, high)

    def test_zero_insulin_is_accepted_not_rejected(self, client):
        """A zero Insulin is a missing marker in this dataset, not an error."""
        r = client.post("/api/predict", json={**VALID_PAYLOAD, "insulin": 0})
        assert r.status_code == 200

    def test_zero_pregnancies_is_valid(self, client):
        r = client.post("/api/predict", json={**VALID_PAYLOAD, "pregnancies": 0})
        assert r.status_code == 200

    def test_missing_field_rejected(self, client):
        payload = dict(VALID_PAYLOAD)
        payload.pop("age")
        r = client.post("/api/predict", json=payload)
        assert r.status_code == 422

    def test_negative_value_rejected(self, client):
        r = client.post("/api/predict", json={**VALID_PAYLOAD, "bmi": -5})
        assert r.status_code == 422

    def test_out_of_range_value_rejected(self, client):
        r = client.post("/api/predict", json={**VALID_PAYLOAD, "glucose": 9999})
        assert r.status_code == 422

    def test_non_numeric_rejected(self, client):
        r = client.post("/api/predict", json={**VALID_PAYLOAD, "age": "fifty"})
        assert r.status_code == 422

    def test_non_finite_rejected(self, client):
        # A literal Infinity cannot travel in strict JSON, so send NaN/Infinity
        # the way a client could and confirm the server rejects it as 422, not 500.
        r = client.post(
            "/api/predict",
            content='{"pregnancies": 1, "glucose": NaN, "blood_pressure": 70, '
                    '"skin_thickness": 20, "insulin": 0, "bmi": 30, '
                    '"diabetes_pedigree_function": 0.4, "age": 40}',
            headers={"Content-Type": "application/json"},
        )
        assert r.status_code == 422

    def test_missing_body_rejected(self, client):
        r = client.post("/api/predict", content="not json",
                        headers={"Content-Type": "application/json"})
        assert r.status_code == 422

    def test_wrong_type_for_whole_field_rejected(self, client):
        r = client.post("/api/predict", json={"not": "a payload"})
        assert r.status_code == 422

class TestHistoryAndDashboard:
    def test_empty_history(self, client):
        r = client.get("/api/history")
        assert r.status_code == 200
        assert r.json() == []

    def test_empty_dashboard(self, client):
        r = client.get("/api/dashboard")
        assert r.status_code == 200
        body = r.json()
        assert body["total_assessments"] == 0
        assert body["recent_assessments"] == []

    def test_history_records_prediction(self, client):
        client.post("/api/predict", json=VALID_PAYLOAD)
        r = client.get("/api/history")
        assert r.status_code == 200
        rows = r.json()
        assert len(rows) == 1
        assert rows[0]["predicted_class"] in {0, 1}
        assert 0.0 <= rows[0]["predicted_probability"] <= 1.0
        assert rows[0]["inputs"]["glucose"] == VALID_PAYLOAD["glucose"]

    def test_dashboard_reflects_stored_records(self, client):
        for _ in range(3):
            client.post("/api/predict", json=VALID_PAYLOAD)
        r = client.get("/api/dashboard")
        assert r.status_code == 200
        body = r.json()
        assert body["total_assessments"] == 3
        assert body["class_distribution"]["diabetes_recorded"] + body["class_distribution"][
            "no_diabetes_recorded"
        ] == 3
        assert body["recent_assessments"][0]["id"] == 3
        assert body["model_version"] == "1.0.0"
        assert "stored" in body["note"].lower()

    def test_history_limit_respected(self, client):
        for _ in range(5):
            client.post("/api/predict", json=VALID_PAYLOAD)
        r = client.get("/api/history", params={"limit": 2})
        assert len(r.json()) == 2

    def test_history_limit_bounds(self, client):
        assert client.get("/api/history", params={"limit": 0}).status_code == 422
        assert client.get("/api/history", params={"limit": 10000}).status_code == 422


    def test_history_entry_returns_stored_assessment(self, client):
        created = client.post("/api/predict", json=VALID_PAYLOAD).json()
        entry_id = created["id"]

        r = client.get(f"/api/history/{entry_id}")
        assert r.status_code == 200
        body = r.json()
        assert body["id"] == entry_id
        assert body["predicted_class"] == (
            1 if created["prediction"] == "diabetes_recorded" else 0
        )
        assert body["predicted_probability"] == pytest.approx(
            created["probability"], abs=1e-12
        )
        assert body["inputs"]["glucose"] == VALID_PAYLOAD["glucose"]
        assert body["model_version"] == "1.0.0"

    def test_history_entry_matches_history_list(self, client):
        first = client.post("/api/predict", json=VALID_PAYLOAD).json()
        second = client.post("/api/predict", json={**VALID_PAYLOAD, "glucose": 100}).json()
        entry_id = second["id"]
        assert entry_id != first["id"]

        single = client.get(f"/api/history/{entry_id}").json()
        listed = next(e for e in client.get("/api/history").json() if e["id"] == entry_id)
        assert single == listed

    def test_history_entry_not_found(self, client):
        assert client.get("/api/history/99999").status_code == 404

    def test_history_entry_invalid_id(self, client):
        # Non-numeric ids are rejected by the route type, not silently treated as 1.
        assert client.get("/api/history/abc").status_code == 422


    def test_concurrent_predictions_all_succeed(self, client):
        """Regression: concurrent /api/predict calls used to raise 500.

        The SQLite connection was opened in the request thread and closed in the
        dependency teardown thread. sqlite3 refuses that, producing
        sqlite3.ProgrammingError, which the app-wide handler converted into a
        500. Every concurrent request must still succeed with a unique id that
        resolves back to its own record.
        """
        import threading

        payload = dict(VALID_PAYLOAD)
        statuses = []
        ids = []
        lock = threading.Lock()

        def worker(index):
            response = client.post("/api/predict", json={**payload, "age": 20 + (index % 50)})
            with lock:
                statuses.append(response.status_code)
                if response.status_code == 200:
                    ids.append(response.json()["id"])

        threads = [threading.Thread(target=worker, args=(i,)) for i in range(12)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        assert statuses == [200] * 12, statuses
        assert len(set(ids)) == 12
        for entry_id in ids:
            assert client.get(f"/api/history/{entry_id}").status_code == 200

    def test_predict_returns_stored_id(self, client):
        body = client.post("/api/predict", json=VALID_PAYLOAD).json()
        entry = client.get(f"/api/history/{body['id']}").json()
        assert entry["predicted_probability"] == pytest.approx(body["probability"], abs=1e-12)


class TestIntegrationWithRealModel:
    """The API must use the exported model, not an approximation."""

    def test_api_probability_matches_model_directly(self, client):
        import joblib
        import pandas as pd

        pipe = joblib.load(PROJECT_ROOT / "models" / "diabetes_model.pkl")
        frame = pd.DataFrame(
            [{"Pregnancies": VALID_PAYLOAD["pregnancies"], "Glucose": VALID_PAYLOAD["glucose"],
              "BloodPressure": VALID_PAYLOAD["blood_pressure"],
              "SkinThickness": VALID_PAYLOAD["skin_thickness"],
              "Insulin": VALID_PAYLOAD["insulin"], "BMI": VALID_PAYLOAD["bmi"],
              "DiabetesPedigreeFunction": VALID_PAYLOAD["diabetes_pedigree_function"],
              "Age": VALID_PAYLOAD["age"]}]
        )
        expected = float(pipe.predict_proba(frame)[0, 1])
        got = client.post("/api/predict", json=VALID_PAYLOAD).json()["probability"]
        assert got == pytest.approx(expected, abs=1e-12)

    def test_reuses_fitted_preprocessing(self, client):
        """The API must not re-derive imputation/scaling from the request."""
        import joblib
        import pandas as pd

        pipe = joblib.load(PROJECT_ROOT / "models" / "diabetes_model.pkl")
        probe = pd.DataFrame([{"Pregnancies": 0, "Glucose": 100, "BloodPressure": 60,
                               "SkinThickness": 20, "Insulin": 0, "BMI": 25.0,
                               "DiabetesPedigreeFunction": 0.3, "Age": 30}])
        api_resp = client.post("/api/predict", json={
            "pregnancies": 0, "glucose": 100, "blood_pressure": 60, "skin_thickness": 20,
            "insulin": 0, "bmi": 25.0, "diabetes_pedigree_function": 0.3, "age": 30,
        })
        assert api_resp.status_code == 200
        expected = float(pipe.predict_proba(probe)[0, 1])
        assert api_resp.json()["probability"] == pytest.approx(expected, abs=1e-12)


class TestModelUnavailable:
    """The result must include honest per-feature contributions."""

    def test_eight_explanations_returned(self, client):
        body = client.post("/api/predict", json=VALID_PAYLOAD).json()
        exps = body["explanations"]
        assert len(exps) == 8
        assert {e["feature"] for e in exps} == set(
            ["Pregnancies", "Glucose", "BloodPressure", "SkinThickness",
             "Insulin", "BMI", "DiabetesPedigreeFunction", "Age"]
        )

    def test_each_explanation_has_required_fields(self, client):
        body = client.post("/api/predict", json=VALID_PAYLOAD).json()
        for e in body["explanations"]:
            assert set(e) == {"feature", "contribution_log_odds", "direction"}
            assert isinstance(e["contribution_log_odds"], float)
            assert e["direction"] in {"increases_risk", "decreases_risk", "neutral"}

    def test_glucose_is_dominant_for_high_risk_payload(self, client):
        body = client.post("/api/predict", json=VALID_PAYLOAD).json()
        top = body["explanations"][0]
        assert top["feature"] == "Glucose"
        assert top["direction"] == "increases_risk"
        assert top["contribution_log_odds"] > 0

    def test_contributions_reconstruct_total_log_odds_shift(self, client):
        """Sum of contributions must equal the real change in log-odds.

        For a logistic model the per-feature changes are additive in log-odds.
        A large mismatch would mean the features were not evaluated against a
        common reference, which would make the displayed numbers misleading.

        The reference must be the median the fitted imputer actually learned on
        the training split — not a hardcoded number. Using the wrong reference
        makes the contributions fail to sum to the true shift.
        """
        import joblib
        import pandas as pd

        pipe = joblib.load(PROJECT_ROOT / "models" / "diabetes_model.pkl")
        body = client.post("/api/predict", json=VALID_PAYLOAD).json()

        from app.main import _explanation_baseline

        baseline = _explanation_baseline(pipe)
        assert baseline, "no learned baseline available"
        # The reference must differ from a plausible hardcoded fallback for the
        # features where the learned median is known to differ.
        assert baseline["Glucose"] != pytest.approx(120.0, abs=1e-9)
        assert baseline["SkinThickness"] != pytest.approx(23.0, abs=1e-9)
        assert baseline["Insulin"] != pytest.approx(30.0, abs=1e-9)

        def log_odds(**overrides):
            values = dict(VALID_PAYLOAD)
            values.update(overrides)
            frame = pd.DataFrame([{
                "Pregnancies": values["pregnancies"],
                "Glucose": values["glucose"],
                "BloodPressure": values["blood_pressure"],
                "SkinThickness": values["skin_thickness"],
                "Insulin": values["insulin"],
                "BMI": values["bmi"],
                "DiabetesPedigreeFunction": values["diabetes_pedigree_function"],
                "Age": values["age"],
            }])
            return float(pipe.decision_function(frame)[0])

        api_conv = {
            "pregnancies": baseline["Pregnancies"],
            "glucose": baseline["Glucose"],
            "blood_pressure": baseline["BloodPressure"],
            "skin_thickness": baseline["SkinThickness"],
            "insulin": baseline["Insulin"],
            "bmi": baseline["BMI"],
            "diabetes_pedigree_function": baseline["DiabetesPedigreeFunction"],
            "age": baseline["Age"],
        }
        # Reported contributions are positive when the submitted value raised
        # risk relative to the reference: log_odds(submitted) - log_odds(ref).
        total_shift = log_odds(**VALID_PAYLOAD) - log_odds(**api_conv)
        explained = sum(e["contribution_log_odds"] for e in body["explanations"])
        assert abs(explained - total_shift) < 0.01, (explained, total_shift)

    def test_baseline_uses_fitted_imputer_statistics(self, client):
        """The reference must come from the fitted imputer, not hardcoded values.

        The preprocessing is a ColumnTransformer whose numeric branch is a
        Pipeline of [imputer, scaler]. Looking up
        ``preprocess.named_steps["impute"]`` silently misses, so a shallow
        lookup would fall back to hardcoded medians and attribute the
        contributions against the wrong reference. This pins that the learned
        statistics are actually reached.
        """
        import joblib

        from app.main import _explanation_baseline, _imputer_statistics

        pipe = joblib.load(PROJECT_ROOT / "models" / "diabetes_model.pkl")

        learned = _imputer_statistics(pipe)
        assert learned is not None, "expected to find the fitted imputer"
        assert learned["Insulin"] == pytest.approx(125.0, abs=1e-6)
        assert learned["Glucose"] == pytest.approx(117.0, abs=1e-6)
        assert learned["SkinThickness"] == pytest.approx(29.0, abs=1e-6)

        baseline = _explanation_baseline(pipe)
        assert baseline["Insulin"] == pytest.approx(125.0, abs=1e-6)
        assert baseline["Glucose"] == pytest.approx(117.0, abs=1e-6)
        assert baseline["SkinThickness"] == pytest.approx(29.0, abs=1e-6)

    def test_low_glucose_gives_negative_contribution(self, client):
        high = client.post(
            "/api/predict",
            json={**VALID_PAYLOAD, "glucose": 190, "bmi": 45, "age": 60},
        ).json()["explanations"]
        low = client.post(
            "/api/predict",
            json={**VALID_PAYLOAD, "glucose": 80, "bmi": 22, "age": 25},
        ).json()["explanations"]

        def glucose(exps):
            return next(e for e in exps if e["feature"] == "Glucose")

        assert glucose(high)["contribution_log_odds"] > 0
        assert glucose(low)["contribution_log_odds"] < 0

    def test_explanations_do_not_change_the_probability(self, client):
        body = client.post("/api/predict", json=VALID_PAYLOAD).json()
        assert 0.0 <= body["probability"] <= 1.0
        assert body["prediction"] in {"diabetes_recorded", "no_diabetes_recorded"}
