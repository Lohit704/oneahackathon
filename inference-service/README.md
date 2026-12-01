# RESQ AI — Python YOLO Object Detection Service

Why is this separate from Vercel?
Vercel Serverless Functions have strict bundle size limits (250 MB) and short execution timeouts. PyTorch + YOLO weights are much larger, so real computer-vision bounding-box detection runs in this dedicated Python FastAPI service.

## Supported Classes
General-purpose COCO YOLO (`yolov8n.pt`) detects:
- `person`
- `car`
- `bus`
- `truck`
- `motorcycle`
- `bicycle`
- `boat`

**Important Limitation:** A general-purpose YOLO model does **not** detect structural building collapse or floodwater depth. RESQ AI uses YOLO strictly for real object bounding boxes and pairs it with Gemini multimodal reasoning for damage context—and explicitly labels when YOLO is offline.

## Setup Instructions (Beginner-Friendly)
1. Ensure Python 3.10–3.12 is installed (note: PyTorch wheels may lag behind brand-new Python 3.15; if `pip install` fails on Python 3.15, install Python 3.11/3.12 from https://www.python.org/downloads/).
2. Open a terminal inside `inference-service/`:
   ```bash
   python -m venv .venv
   # Windows PowerShell:
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
3. Start the server (first run downloads `yolov8n.pt` automatically from Ultralytics):
   ```bash
   uvicorn main:app --host 127.0.0.1 --port 8001
   ```
4. Verify it is running at http://127.0.0.1:8001/health
5. In your root `.env`, ensure:
   ```env
   YOLO_SERVICE_URL=http://127.0.0.1:8001
   ```
