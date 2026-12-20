# MediVision AI — Local AI/ML Pipeline

MediVision AI integrates **in-process self-contained ML dataset management, validation, training, and evaluation** inside `server/mlDatasets.ts`, `server/mlTrainer.ts`, and `server/mlStore.ts`, alongside companion Python research scripts in `ml/preprocessing/` and `ml/training/`.

## Runtime Architecture
- **No External Inference Server**: Tabular risk training and inference execute natively inside the Node.js backend against versioned JSON checkpoints saved in `data/ml/models/`.
- **Medical Imaging CNN Status**: Deep-learning CNN training scripts (`train_chestxray_cnn.py`, `train_ham10000_cnn.py`) are preserved for dedicated GPU environments with downloaded image archives; inside the CPU-only 4 GB RAM container without PyTorch/CUDA, imaging training jobs are honestly marked **blocked** rather than fabricated.
- **Clinical Safety Boundary**: All 13 transparent rule-based calculators in `src/lib/clinicalAssessments.ts` remain active as the primary educational baseline. Only explicitly trained, test-evaluated, and Admin-activated tabular models appear as a secondary educational supplement.

## Local Storage Layout
- `data/ml-store.json` — Dataset download/validation metadata, training job logs, evaluation splits, and model activation registry.
- `data/ml/datasets/` — Downloaded/imported and SHA-256 verified open-access tabular CSV cohorts.
- `data/ml/models/` — Versioned, checksummed JSON model artifacts (imputed medians/modes, train-fitted scalers, trained weights/trees).
