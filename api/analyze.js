import { readJsonBody, sendJson } from './_http.js';
import { checkApiAuthorization } from '../lib/validation.js';
import { analyzeDisasterWithGemini, getGeminiConfigStatus } from '../lib/gemini.js';
import { runYoloObjectDetection } from '../lib/yolo.js';
import { getSupabaseAdmin } from '../lib/supabase.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
  }

  const auth = checkApiAuthorization(req);
  if (!auth.authorized) {
    return sendJson(res, 401, { error: auth.error });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { error: err.message });
  }

  if (!body.afterImageBase64) {
    return sendJson(res, 400, { error: 'afterImageBase64 is required for AI disaster analysis.' });
  }

  // Step 1: Run real YOLO object detection (returns honest unavailable status if server not running)
  const yoloResult = await runYoloObjectDetection({
    imageBase64: body.afterImageBase64,
    mimeType: body.afterImageMime || 'image/jpeg'
  });

  // Step 2: Check Gemini configuration before calling
  const geminiStatus = getGeminiConfigStatus();
  if (!geminiStatus.configured) {
    return sendJson(res, 503, {
      error: 'GEMINI_API_KEY is not configured on the server.',
      code: 'GEMINI_KEY_MISSING',
      yolo: yoloResult,
      gemini: null
    });
  }

  try {
    const geminiResult = await analyzeDisasterWithGemini({
      incidentName: body.incidentName,
      disasterType: body.disasterType || 'auto',
      locationName: body.locationName,
      afterImageBase64: body.afterImageBase64,
      afterImageMime: body.afterImageMime || 'image/jpeg',
      beforeImageBase64: body.beforeImageBase64 || null,
      beforeImageMime: body.beforeImageMime || 'image/jpeg',
      uavMetadata: body.uavMetadata || null,
      yoloDetections: yoloResult.detections
    });

    // Optional Supabase persistence if incidentId is a valid UUID
    const supabase = getSupabaseAdmin();
    if (supabase && body.incidentId && /^[0-9a-f-]{36}$/i.test(body.incidentId)) {
      await supabase.from('damage_assessments').insert({
        incident_id: body.incidentId,
        overall_damage_level: geminiResult.analysis.damageLevel,
        floodwater_detected: geminiResult.analysis.floodwaterDetected,
        damaged_structures_count: geminiResult.analysis.damageObservations.length,
        summary: geminiResult.analysis.disasterSummary,
        warnings: geminiResult.analysis.warnings,
        missing_information: geminiResult.analysis.missingInformation,
        raw_structured_output: geminiResult.analysis,
        model_used: geminiResult.modelUsed,
        is_simulated: false
      });
    }

    return sendJson(res, 200, {
      ok: true,
      analyzedAt: new Date().toISOString(),
      yolo: yoloResult,
      gemini: {
        modelUsed: geminiResult.modelUsed,
        analysis: geminiResult.analysis
      }
    });
  } catch (err) {
    return sendJson(res, err.statusCode || 502, {
      error: err.message || 'Gemini analysis failed.',
      code: err.code || 'GEMINI_API_ERROR',
      yolo: yoloResult,
      gemini: null
    });
  }
}
