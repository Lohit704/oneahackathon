/**
 * RESQ AI — External Object Detection (YOLO Python Inference Service) Client
 * Connects Node.js backend to the standalone Python YOLO FastAPI server.
 * NEVER fabricates bounding boxes if the service is offline.
 */

export function getYoloServiceUrl() {
  return (process.env.YOLO_SERVICE_URL || '').trim().replace(/\/+$/, '');
}

export async function checkYoloHealth() {
  const url = getYoloServiceUrl();
  if (!url) {
    return {
      configured: false,
      reachable: false,
      message: 'YOLO_SERVICE_URL is not configured. Start inference-service/main.py and set YOLO_SERVICE_URL=http://127.0.0.1:8001.'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${url}/health`, { signal: controller.signal });
    if (!res.ok) {
      return { configured: true, reachable: false, message: `YOLO service returned HTTP ${res.status}` };
    }
    const data = await res.json();
    return { configured: true, reachable: true, ...data };
  } catch (err) {
    return {
      configured: true,
      reachable: false,
      message: `Cannot reach YOLO service at ${url}: ${err.message}`
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends image buffer/base64 to Python YOLO service for real bounding-box object detection.
 * Supports COCO classes relevant to disasters: person, car, bus, truck, motorcycle, bicycle, boat.
 */
export async function runYoloObjectDetection({ imageBase64, mimeType = 'image/jpeg', confidenceThreshold = 0.35 }) {
  const url = getYoloServiceUrl();
  if (!url) {
    return {
      available: false,
      modelSource: 'unavailable',
      detections: [],
      limitation: 'External YOLO inference service is not configured (YOLO_SERVICE_URL missing). Bounding-box object detection was skipped; Gemini visual summary is NOT used to fake bounding boxes.'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.YOLO_API_TOKEN) {
      headers['Authorization'] = `Bearer ${process.env.YOLO_API_TOKEN}`;
    }

    const res = await fetch(`${url}/detect`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        image_base64: imageBase64.replace(/^data:[^;]+;base64,/, ''),
        mime_type: mimeType,
        confidence: confidenceThreshold
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        available: false,
        modelSource: 'yolo_error',
        detections: [],
        limitation: `YOLO inference service returned HTTP ${res.status}: ${errText.slice(0, 200)}`
      };
    }

    const data = await res.json();
    const detections = Array.isArray(data.detections)
      ? data.detections.map((d, idx) => ({
          id: `yolo-${idx + 1}`,
          objectClass: String(d.class || d.label || 'unknown'),
          confidence: Number(d.confidence ?? 0),
          bbox: d.bbox || { x: 0, y: 0, width: 0, height: 0, unit: 'px' },
          damageStatus: 'unknown', // General-purpose YOLO does NOT classify structural damage
          modelSource: data.model || 'yolov8',
          coordinateVerified: false,
          coordinateMethod: 'unavailable',
          latitude: null,
          longitude: null
        }))
      : [];

    return {
      available: true,
      modelSource: data.model || 'yolov8',
      imageDimensions: data.image_dimensions || null,
      detections,
      limitation: 'General-purpose YOLO detects people and vehicles, not structural building damage. Damage classification requires specialist assessment and ground verification.'
    };
  } catch (err) {
    return {
      available: false,
      modelSource: 'yolo_unreachable',
      detections: [],
      limitation: `YOLO inference service unreachable (${err.message}). No bounding boxes generated.`
    };
  } finally {
    clearTimeout(timer);
  }
}
