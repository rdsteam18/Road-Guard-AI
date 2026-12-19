"""Optional: convert the ORIGINAL repository's YOLO11n weights to browser ONNX."""
from pathlib import Path
import argparse
import shutil

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--weights", type=Path, default=ROOT / "two whiller safety" / "yolo11n.pt")
args = parser.parse_args()
weights = args.weights.expanduser().resolve()
if not weights.is_file():
    parser.error("YOLO11n weights not found. Supply --weights PATH to your trusted local .pt file.")
from ultralytics import YOLO
# Do not load .pt files from untrusted sources.
model = YOLO(str(weights))
exported = Path(model.export(format="onnx", imgsz=320, dynamic=False, simplify=False, opset=17, nms=False, device="cpu"))
destination = ROOT / "web" / "model" / "yolo11n.onnx"
destination.parent.mkdir(parents=True, exist_ok=True)
if exported.resolve() != destination.resolve():
    shutil.copy2(exported, destination)
print(f"Exported model to {destination}")
