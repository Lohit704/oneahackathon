/**
 * RESQ AI — Server-side Validation, Risk Scoring & Export Formatting Library
 * Enforces strict schema checks, coordinate honesty (never invent GPS),
 * and prototype risk thresholds.
 */

export const ALLOWED_DISASTER_TYPES = ['flood', 'earthquake', 'cyclone', 'landslide', 'other', 'auto'];

export const ALLOWED_DAMAGE_LEVELS = [
  'no_visible_damage',
  'possible',
  'moderate',
  'severe',
  'unknown'
];

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/tiff'
]);

export const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime'
]);

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB for safe serverless upload
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB metadata/frame cap

/**
 * Prototype risk classification thresholds (explicitly NOT official emergency standards):
 * Critical: 80-100, High: 60-79, Medium: 30-59, Low: 0-29
 */
export function classifyRiskLevel(score) {
  const numeric = Number(score);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 100) {
    throw new Error(`Invalid risk score "${score}": must be a number between 0 and 100.`);
  }
  if (numeric >= 80) return 'critical';
  if (numeric >= 60) return 'high';
  if (numeric >= 30) return 'medium';
  return 'low';
}

/**
 * Validates latitude and longitude pair. Never invents defaults.
 * Returns { valid: true, latitude, longitude } or { valid: false, reason }.
 */
export function validateCoordinates(latitude, longitude) {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
    return { valid: false, reason: 'Coordinates are missing.' };
  }
  if (latitude === '' || longitude === '') {
    return { valid: false, reason: 'Coordinates are empty.' };
  }
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { valid: false, reason: 'Coordinates must be valid numbers.' };
  }
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return { valid: false, reason: 'Coordinates out of WGS84 bounds.' };
  }
  return { valid: true, latitude: Number(lat.toFixed(6)), longitude: Number(lon.toFixed(6)) };
}

/**
 * Validates incoming incident payload before persistence or analysis.
 */
export function validateIncidentInput(payload) {
  const errors = [];
  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['Request body must be a JSON object.'] };
  }

  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  if (title.length < 3 || title.length > 140) {
    errors.push('Incident name must be between 3 and 140 characters.');
  }

  const disasterType = typeof payload.disasterType === 'string' ? payload.disasterType.trim().toLowerCase() : 'auto';
  if (!ALLOWED_DISASTER_TYPES.includes(disasterType)) {
    errors.push(`Unsupported disaster type "${disasterType}".`);
  }

  const locationName = typeof payload.locationName === 'string' ? payload.locationName.trim() : '';
  if (locationName.length < 2 || locationName.length > 160) {
    errors.push('Incident location name must be between 2 and 160 characters.');
  }

  let coords = null;
  if (payload.latitude !== undefined && payload.latitude !== null && payload.latitude !== '' ||
      payload.longitude !== undefined && payload.longitude !== null && payload.longitude !== '') {
    const check = validateCoordinates(payload.latitude, payload.longitude);
    if (!check.valid) {
      errors.push(check.reason);
    } else {
      coords = { latitude: check.latitude, longitude: check.longitude };
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      title,
      disasterType,
      locationName,
      latitude: coords ? coords.latitude : null,
      longitude: coords ? coords.longitude : null,
      locationSource: coords ? (payload.locationSource || 'manual_map') : 'unknown',
      incidentTime: payload.incidentTime || new Date().toISOString(),
      description: typeof payload.description === 'string' ? payload.description.trim().slice(0, 1000) : ''
    }
  };
}

/**
 * Validates uploaded media file metadata and size constraints.
 */
export function validateMediaUpload({ fileName, mimeType, fileSizeBytes }) {
  const errors = [];
  if (!fileName || typeof fileName !== 'string') {
    errors.push('File name is required.');
  }
  const normalizedMime = typeof mimeType === 'string' ? mimeType.toLowerCase().trim() : '';
  const isImage = ALLOWED_IMAGE_MIMES.has(normalizedMime);
  const isVideo = ALLOWED_VIDEO_MIMES.has(normalizedMime);

  if (!isImage && !isVideo) {
    errors.push(`Unsupported file type "${normalizedMime || 'unknown'}". Allowed: JPEG, PNG, WebP, TIFF, MP4, WebM, MOV.`);
  }

  const size = Number(fileSizeBytes);
  if (!Number.isFinite(size) || size <= 0) {
    errors.push('File size must be greater than 0 bytes.');
  } else if (isImage && size > MAX_IMAGE_BYTES) {
    errors.push(`Image exceeds ${MAX_IMAGE_BYTES / (1024 * 1024)} MB upload limit.`);
  } else if (isVideo && size > MAX_VIDEO_BYTES) {
    errors.push(`Video exceeds ${MAX_VIDEO_BYTES / (1024 * 1024)} MB upload limit.`);
  }

  return {
    valid: errors.length === 0,
    mediaType: isImage ? 'image' : (isVideo ? 'video' : 'unknown'),
    errors
  };
}

/**
 * Validates and normalizes Gemini JSON analysis output so malformed AI text
 * cannot break UI or corrupt database records.
 */
export function validateGeminiAnalysisPayload(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Gemini output is not a JSON object.');
  }

  const severity = ['critical', 'high', 'medium', 'low', 'unknown'].includes(String(raw.severity || '').toLowerCase())
    ? String(raw.severity).toLowerCase()
    : 'unknown';

  const damageLevel = ALLOWED_DAMAGE_LEVELS.includes(String(raw.damageLevel || '').toLowerCase())
    ? String(raw.damageLevel).toLowerCase()
    : 'unknown';

  const confidence = typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
    ? Math.max(0, Math.min(1, raw.confidence))
    : null;

  const detectedVisualElements = Array.isArray(raw.detectedVisualElements)
    ? raw.detectedVisualElements.map((item) => String(item)).slice(0, 30)
    : [];

  const damageObservations = Array.isArray(raw.damageObservations)
    ? raw.damageObservations.map((item) => String(item)).slice(0, 20)
    : [];

  const warnings = Array.isArray(raw.warnings)
    ? raw.warnings.map((item) => String(item)).slice(0, 15)
    : [];

  // Always enforce structural safety caveat
  const safetyCaveat = 'Visual inspection alone cannot conclusively establish structural safety; on-site engineering inspection is required.';
  if (!warnings.some((w) => w.toLowerCase().includes('structural safety'))) {
    warnings.push(safetyCaveat);
  }

  const missingInformation = Array.isArray(raw.missingInformation)
    ? raw.missingInformation.map((item) => String(item)).slice(0, 15)
    : [];

  const summary = typeof raw.disasterSummary === 'string' && raw.disasterSummary.trim()
    ? raw.disasterSummary.trim()
    : 'No disaster summary returned by model.';

  return {
    detectedDisasterType: ALLOWED_DISASTER_TYPES.includes(String(raw.detectedDisasterType || '').toLowerCase())
      ? String(raw.detectedDisasterType).toLowerCase()
      : 'other',
    disasterSummary: summary,
    floodwaterDetected: Boolean(raw.floodwaterDetected),
    detectedVisualElements,
    damageObservations,
    damageLevel,
    severity,
    confidence,
    warnings,
    missingInformation,
    recommendedImmediateChecks: Array.isArray(raw.recommendedImmediateChecks)
      ? raw.recommendedImmediateChecks.map((item) => String(item)).slice(0, 10)
      : []
  };
}

/**
 * Escapes a single CSV field safely against commas, quotes, newlines, and CSV formula injection.
 */
export function escapeCsvField(value) {
  if (value === null || value === undefined) return '';
  let str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  // Neutralize formula injection (=, +, -, @) for Excel/Sheets safety
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds CSV export containing required detection & damage fields.
 * Leaves latitude/longitude blank when coordinates are unverified.
 */
export function buildDetectionsCsv(incidentId, detections = []) {
  const headers = [
    'incident_id',
    'detection_class',
    'confidence',
    'bounding_box',
    'latitude',
    'longitude',
    'coordinate_verified',
    'timestamp',
    'damage_classification',
    'is_simulated'
  ];

  const rows = detections.map((det) => {
    const hasCoords = det.coordinateVerified && validateCoordinates(det.latitude, det.longitude).valid;
    return [
      escapeCsvField(det.incidentId || incidentId || ''),
      escapeCsvField(det.objectClass || det.class || 'unknown'),
      escapeCsvField(det.confidence ?? ''),
      escapeCsvField(det.bbox ? JSON.stringify(det.bbox) : ''),
      escapeCsvField(hasCoords ? det.latitude : ''),
      escapeCsvField(hasCoords ? det.longitude : ''),
      escapeCsvField(Boolean(hasCoords)),
      escapeCsvField(det.detectedAt || det.timestamp || new Date().toISOString()),
      escapeCsvField(det.damageStatus || 'unknown'),
      escapeCsvField(Boolean(det.isSimulated))
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Builds GeoJSON FeatureCollection ONLY from detections that have verified geographic coordinates.
 * Never invents coordinates for unverified detections; reports skippedCount honestly.
 */
export function buildDetectionsGeoJson(incidentId, detections = []) {
  const features = [];
  let skippedUnverifiedCount = 0;

  for (const det of detections) {
    const check = validateCoordinates(det.latitude, det.longitude);
    if (!det.coordinateVerified || !check.valid) {
      skippedUnverifiedCount += 1;
      continue;
    }

    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [check.longitude, check.latitude]
      },
      properties: {
        incident_id: det.incidentId || incidentId || null,
        detection_class: det.objectClass || det.class || 'unknown',
        confidence: det.confidence ?? null,
        bounding_box: det.bbox || null,
        timestamp: det.detectedAt || det.timestamp || null,
        damage_status: det.damageStatus || 'unknown',
        coordinate_method: det.coordinateMethod || 'verified',
        is_simulated: Boolean(det.isSimulated)
      }
    });
  }

  return {
    featureCollection: {
      type: 'FeatureCollection',
      metadata: {
        generated_at: new Date().toISOString(),
        incident_id: incidentId || null,
        included_features: features.length,
        skipped_unverified_detections: skippedUnverifiedCount
      },
      features
    },
    skippedUnverifiedCount
  };
}

/**
 * Checks optional API bearer token when RESQ_API_TOKEN is configured in env.
 */
export function checkApiAuthorization(req) {
  const configuredToken = process.env.RESQ_API_TOKEN;
  if (!configuredToken) {
    return { authorized: true, mode: 'open_local_or_unprotected' };
  }
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || token !== configuredToken) {
    return { authorized: false, error: 'Unauthorized: valid Bearer token required.' };
  }
  return { authorized: true, mode: 'bearer_token' };
}
