"""
Preprocessing utility for NIH ChestX-ray14 and HAM10000 images.
Resizes images to 224x224 RGB PNG tensors ready for PyTorch training.
"""
import argparse
from pathlib import Path
from PIL import Image


def preprocess_directory(input_dir: Path, output_dir: Path, size: int = 224) -> int:
    output_dir.mkdir(parents=True, exist_ok=True)
    processed = 0
    for img_path in sorted(input_dir.rglob("*")):
        if img_path.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"}:
            continue
        with Image.open(img_path) as im:
            rgb = im.convert("RGB").resize((size, size), Image.Resampling.BILINEAR)
            rel = img_path.relative_to(input_dir).with_suffix(".png")
            dest = output_dir / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            rgb.save(dest)
            processed += 1
    return processed


def main() -> None:
    parser = argparse.ArgumentParser(description="Preprocess medical images for MediVision AI")
    parser.add_argument("--dataset", required=True, choices=["nih_cxr14", "ham10000"])
    parser.add_argument("--input-dir", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--size", type=int, default=224)
    args = parser.parse_args()

    if not args.input_dir.exists():
        raise SystemExit(f"Input directory not found: {args.input_dir}. Download {args.dataset} first.")

    count = preprocess_directory(args.input_dir, args.output_dir, size=args.size)
    print(f"Preprocessed {count} images for {args.dataset} -> {args.output_dir}")


if __name__ == "__main__":
    main()
