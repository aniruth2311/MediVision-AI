"""
EfficientNet-B0 7-class dermatoscopic lesion training scaffold for HAM10000.
Download HAM10000 locally from Harvard Dataverse after accepting CC BY-NC 4.0 terms.
"""
import argparse
from pathlib import Path

HAM10000_CLASSES = ["akiec", "bcc", "bkl", "df", "mel", "nv", "vasc"]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", required=True, type=Path)
    parser.add_argument("--epochs", type=int, default=15)
    parser.add_argument("--out-path", default=Path("ml/artifacts/ham10000_efficientnet_b0.pt"), type=Path)
    args = parser.parse_args()

    if not args.data_dir.exists():
        raise SystemExit(
            f"Preprocessed data directory not found: {args.data_dir}. "
            "Download HAM10000 locally and run ml/preprocessing/preprocess_images.py first."
        )

    import torch
    import torch.nn as nn
    from torchvision import models

    model = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.DEFAULT)
    in_features = model.classifier[1].in_features
    model.classifier[1] = nn.Linear(in_features, len(HAM10000_CLASSES))
    print(
        f"Initialized EfficientNet-B0 ({len(HAM10000_CLASSES)} classes) for {args.epochs} epochs "
        f"on device={'cuda' if torch.cuda.is_available() else 'cpu'}."
    )


if __name__ == "__main__":
    main()
