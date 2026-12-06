"""Project setup and reproducibility helper for DiaPredict.

Usage (Windows, from the project root DiaPredict):

    .venv\\Scripts\\python.exe setup.py install-deps
    .venv\\Scripts\\python.exe setup.py run-phase1
    .venv\\Scripts\\python.exe setup.py status

This keeps the environment setup and the Phase 1 entry point in one place so
the analysis is reproducible without long ad-hoc shell commands.
"""

from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV_PYTHON = ROOT / ".venv" / "Scripts" / "python.exe"
DATASET_URL = (
    "https://raw.githubusercontent.com/jbrownlee/Datasets/master/"
    "pima-indians-diabetes.data.csv"
)
DATASET_PATH = ROOT / "ml" / "dataset" / "pima-indians-diabetes.data.csv"


def run(cmd: list[str], cwd: str | None = None) -> int:
    print("+", " ".join(cmd))
    return subprocess.call(cmd, cwd=cwd)


def install_deps() -> int:
    if not VENV_PYTHON.exists():
        print(f"Virtual environment not found at {VENV_PYTHON}.")
        print("Create it first with: .venv\\Scripts\\python.exe -m venv .venv")
        return 1
    steps = [
        [str(VENV_PYTHON), "-m", "pip", "install", "--upgrade", "pip"],
        [
            str(VENV_PYTHON),
            "-m",
            "pip",
            "install",
            "numpy",
            "pandas",
            "matplotlib",
            "seaborn",
            "scikit-learn",
            "xgboost",
            "shap",
            "joblib",
            "fastapi",
            "uvicorn",
            "pydantic",
            "httpx",
            "pytest",
            "python-multipart",
        ],
    ]
    return run([s for step in steps for s in step])


def ensure_dataset() -> int:
    if DATASET_PATH.exists():
        print(f"Dataset already present: {DATASET_PATH}")
        return 0
    DATASET_PATH.parent.mkdir(parents=True, exist_ok=True)
    print(f"Downloading dataset from {DATASET_URL}")
    return run(
        [
            sys.executable,
            "-c",
            "import urllib.request; urllib.request.urlretrieve("
            f"{DATASET_URL!r}, {DATASET_PATH.as_posix()!r})",
        ]
    )


def run_phase1() -> int:
    ensure_dataset()
    return run([str(VENV_PYTHON), str(ROOT / "ml" / "phase1_eda.py")])


def run_phase2() -> int:
    ensure_dataset()
    return run([str(VENV_PYTHON), str(ROOT / "ml" / "phase2_preprocess.py")])


def run_all_phases() -> int:
    """Run Phase 1 then Phase 2 in order and stop at the first failure."""
    for step in (run_phase1, run_phase2, run_phase3, run_phase4):
        code = step()
        if code != 0:
            print(f"Stopped: step returned {code}")
            return code
    return 0



def run_phase3() -> int:
    ensure_dataset()
    return run([str(VENV_PYTHON), str(ROOT / "ml" / "phase3_compare.py")])


def _npm_command() -> list[str]:
    """Return an executable command for npm.

    On Windows ``npm`` is a ``.cmd`` shim which ``subprocess`` cannot execute
    directly without a shell, so resolve the real launcher explicitly.
    """
    for name in ("npm.cmd", "npm.exe", "npm"):
        candidate = shutil.which(name)
        if candidate:
            return [candidate]
    raise FileNotFoundError("npm was not found on PATH.")


def install_frontend() -> int:
    """Install frontend dependencies with npm."""
    frontend = ROOT / "frontend"
    if not (frontend / "package.json").exists():
        print(f"No frontend package.json at {frontend}.")
        return 1
    return run(_npm_command() + ["install"], cwd=str(frontend))


def dev_frontend() -> int:
    """Run the Vite dev server (hot reload, /api proxied to port 8000)."""
    frontend = ROOT / "frontend"
    if not (frontend / "package.json").exists():
        print(f"No frontend package.json at {frontend}.")
        return 1
    if not (frontend / "node_modules").exists():
        print("Frontend dependencies not installed; running install first...")
        code = install_frontend()
        if code != 0:
            return code
    return run(_npm_command() + ["run", "dev"], cwd=str(frontend))

def build_frontend() -> int:
    """Build the production frontend bundle."""
    frontend = ROOT / "frontend"
    if not (frontend / "package.json").exists():
        print(f"No frontend package.json at {frontend}.")
        return 1
    return run(_npm_command() + ["run", "build"], cwd=str(frontend))


def run_backend_tests() -> int:
    """Run the FastAPI integration tests against the real model."""
    return run(
        [
            str(VENV_PYTHON), "-m", "pytest",
            str(ROOT / "backend" / "tests"), "-q",
        ]
    )


def run_phase4() -> int:
    ensure_dataset()
    return run([str(VENV_PYTHON), str(ROOT / "ml" / "phase4_train_explain_export.py")])


def status() -> int:
    print(f"Project root: {ROOT}")
    print(f"Virtualenv python: {VENV_PYTHON} (exists={VENV_PYTHON.exists()})")
    print(f"Dataset: {DATASET_PATH} (exists={DATASET_PATH.exists()})")
    if VENV_PYTHON.exists():
        print(VENV_PYTHON, "exists")
    outputs = ROOT / "ml" / "outputs" / "phase1"
    print(f"Phase 1 outputs: {outputs} (exists={outputs.exists()})")
    if outputs.exists():
        for f in sorted(outputs.iterdir()):
            print(f"  - {f.name} ({f.stat().st_size} bytes)")
    return 0


def main() -> int:
    command = sys.argv[1] if len(sys.argv) > 1 else "status"
    actions = {
        "install-deps": install_deps,
        "run-phase1": run_phase1,
        "run-phase2": run_phase2,
        "run-phase3": run_phase3,
        "run-phase4": run_phase4,
        "test-backend": run_backend_tests,
        "install-frontend": install_frontend,
        "dev-frontend": dev_frontend,
        "build-frontend": build_frontend,
        "run-all": run_all_phases,
        "status": status,
    }
    if command not in actions:
        print(f"Unknown command: {command}")
        print("Choose from: install-deps, run-phase1, run-phase2, run-phase3, run-phase4, test-backend, run-all, install-frontend, build-frontend, dev-frontend, status")
        return 2
    return actions[command]()


if __name__ == "__main__":
    raise SystemExit(main())

