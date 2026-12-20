"""
DenseNet-121 multi-label training scaffold for NIH ChestX-ray14.
Requires local GPU/CPU download of NIH ChestX-ray14 images and Data_Entry_2017.csv.
"""
import argparse
from pathlib import Path

PATHOLOGY_LABELS = [
    "Atelectasis", "Cardiomegaly", "Effusion", "Infiltration", "Mass",
    "Nodule", "Pneumonia", "Pneumothorax", "Consolidation", "Edema",
    "Emphysema", "Fibrosis", "Pleural_Thickening", "Hernia",
]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", required=True, type=Path)
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--out-path", default=Path("ml/artifacts/chestxray_densenet121.pt"), type=Path)
    args = parser.parse_args()

    if not args.data_dir.exists():
        raise SystemExit(
            f"Preprocessed data directory not found: {args.data_dir}. "
            "Download NIH ChestX-ray14 locally and run ml/preprocessing/preprocess_images.py first."
        )

    import torch
    import torch.nn as nn
    from torchvision import models

    model = models.densenet121(weights=models.DenseNet121_Weights.DEFAULT)
    model.classifier = nn.Linear(model.classifier.in_features, len(PATHOLOGY_LABELS))
    print(
        f"Initialized DenseNet-121 ({len(PATHOLOGY_LABELS)} thoracic labels) for {args.epochs} epochs "
        f"on device={'cuda' if torch.cuda.is_available() else 'cpu'}. "
        "Attach your patient-level DataLoader before running full optimization."
    )


if __name__ == "__main__":
    main()
