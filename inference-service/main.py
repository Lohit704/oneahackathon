"""
RESQ AI — Standalone Python YOLO Object Detection Inference Service
Provides real bounding-box object detection via Ultralytics YOLO.
Run separately from Vercel Serverless Functions because large ML models
and PyTorch exceed serverless bundle size and execution limits.
"""

import base64
import io
import os
from typing import List, Optional

from fastapi import FastAPI, Header, HTTPException
from PIL import Image
from pydantic import BaseModel

try:
    from ultralytics import YOLO
    ULTRALYTICS_AVAILABLE = True
except ImportError:
    YOLO = None
    ULTRALYTICS_AVAILABLE = False

app = FastAPI(title="RESQ AI Object Detection Service", version="1.0.0")

MODEL_WEIGHTS = os.getenv("YOLO_WEIGHTS", "yolov8n.pt")
API_TOKEN = os.getenv("YOLO_API_TOKEN", "")
DISASTER_RELEVANT_CLASSES = {
    "person",
    "bicycle",
    "car",
    "motorcycle",
    "bus",
    "truck",
    "boat",
}

_model = None


def get_model():
    global _model
    if not ULTRALYTICS_AVAILABLE:
        raise RuntimeError("ultralytics package is not installed. Run: pip install -r requirements.txt")
    if _model is None:
        _model = YOLO(MODEL_WEIGHTS)
    return _model


class DetectRequest(BaseModel):
    image_base64: str
    mime_type: Optional[str] = "image/jpeg"
    confidence: float = 0.35


@app.get("/health")
def health():
    return {
        "status": "ok" if ULTRALYTICS_AVAILABLE else "missing_ultralytics",
        "ultralytics_installed": ULTRALYTICS_AVAILABLE,
        "weights": MODEL_WEIGHTS,
        "supported_classes": sorted(DISASTER_RELEVANT_CLASSES),
    }


@app.post("/detect")
def detect_objects(payload: DetectRequest, authorization: Optional[str] = Header(default=None)):
    if API_TOKEN:
        expected = f"Bearer {API_TOKEN}"
        if authorization != expected:
            raise HTTPException(status_code=401, detail="Unauthorized")

    if not ULTRALYTICS_AVAILABLE:
        raise HTTPException(status_code=503, detail="Ultralytics YOLO is not installed in this Python environment.")

    try:
        raw_bytes = base64.b64decode(payload.image_base64)
        image = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image payload: {exc}") from exc

    model = get_model()
    results = model.predict(source=image, conf=payload.confidence, verbose=False)

    detections: List[dict] = []
    if results:
        res = results[0]
        names = res.names
        for box in res.boxes:
            cls_id = int(box.cls[0].item())
            cls_name = str(names.get(cls_id, cls_id))
            conf = float(box.conf[0].item())
            x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
            detections.append(
                {
                    "class": cls_name,
                    "disaster_relevant": cls_name in DISASTER_RELEVANT_CLASSES,
                    "confidence": round(conf, 4),
                    "bbox": {
                        "x": round(x1, 2),
                        "y": round(y1, 2),
                        "width": round(x2 - x1, 2),
                        "height": round(y2 - y1, 2),
                        "unit": "px",
                    },
                }
            )

    return {
        "model": MODEL_WEIGHTS,
        "image_dimensions": {"width": image.width, "height": image.height},
        "detections": detections,
        "note": "General-purpose YOLO detects people and vehicles. It does not classify structural building damage.",
    }
