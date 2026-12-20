"""
Standalone local diagnostic utility inspecting saved tabular JSON checkpoints in data/ml/models/.
MediVision AI executes tabular dataset validation, training, and inference natively inside the Node.js backend
with no external inference server or environment URL configuration required.
"""
import json
from pathlib import Path

MODELS_DIR = Path("data/ml/models")
STORE_PATH = Path("data/ml-store.json")


def list_local_artifacts() -> dict:
    if not STORE_PATH.exists():
        return {"status": "empty", "models": []}
    data = json.loads(STORE_PATH.read_text(encoding="utf-8"))
    models = []
    for m in data.get("models", []):
        artifact_exists = Path(m.get("artifactPath", "")).exists()
        models.append(
            {
                "id": m.get("id"),
                "name": m.get("name"),
                "algorithm": m.get("algorithm"),
                "validated": bool(m.get("validated")),
                "active": bool(m.get("active")),
                "artifactExists": artifact_exists,
                "testMetrics": m.get("metrics", {}).get("test", {}),
            }
        )
    return {"status": "ok", "modelsDir": str(MODELS_DIR), "models": models}


if __name__ == "__main__":
    print(json.dumps(list_local_artifacts(), indent=2))
