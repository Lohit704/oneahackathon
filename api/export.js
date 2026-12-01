import { readJsonBody, sendJson } from './_http.js';
import { buildDetectionsCsv, buildDetectionsGeoJson } from '../lib/validation.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { error: err.message });
  }

  const format = String(body.format || 'geojson').toLowerCase();
  const incidentId = body.incidentId || 'RESQ-INCIDENT';
  const detections = Array.isArray(body.detections) ? body.detections : [];

  if (format === 'csv') {
    const csv = buildDetectionsCsv(incidentId, detections);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${incidentId}_detections.csv"`);
    return res.end(csv);
  }

  if (format === 'geojson') {
    const { featureCollection } = buildDetectionsGeoJson(incidentId, detections);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${incidentId}_detections.geojson"`);
    return res.end(JSON.stringify(featureCollection, null, 2));
  }

  return sendJson(res, 400, { error: `Unsupported export format "${format}". Use csv or geojson.` });
}
