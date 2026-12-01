/**
 * RESQ AI — Server-side Google Gemini Integration
 * Uses the official @google/genai SDK.
 * NEVER import this file in frontend browser JavaScript.
 */

import { GoogleGenAI } from '@google/genai';
import { validateGeminiAnalysisPayload } from './validation.js';

export const DEFAULT_GEMINI_MODEL = 'gemini-3-flash-preview';
const FALLBACK_MODELS = ['gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-flash-latest'];

export function getGeminiConfigStatus() {
  const key = process.env.GEMINI_API_KEY;
  const configured = Boolean(key && key !== 'your_gemini_api_key_here' && key.trim().length > 10);
  return {
    configured,
    model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL
  };
}

function createClient() {
  const { configured } = getGeminiConfigStatus();
  if (!configured) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add your key from https://aistudio.google.com/apikey to .env or Vercel Environment Variables.'
    );
    err.code = 'GEMINI_KEY_MISSING';
    err.statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

function extractJsonText(text) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced ? fenced[1].trim() : trimmed;
}

/**
 * Analyzes disaster imagery (after image + optional before image) using Gemini multimodal API.
 * Returns structured JSON validated via validateGeminiAnalysisPayload.
 */
export async function analyzeDisasterWithGemini(
  {
    incidentName,
    disasterType = 'auto',
    locationName,
    afterImageBase64,
    afterImageMime = 'image/jpeg',
    beforeImageBase64 = null,
    beforeImageMime = 'image/jpeg',
    uavMetadata = null,
    yoloDetections = []
  },
  options = {}
) {
  const client = options.client || createClient();
  const model = options.model || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;

  if (!afterImageBase64 || typeof afterImageBase64 !== 'string') {
    const err = new Error('After-disaster image data (base64) is required for Gemini multimodal analysis.');
    err.code = 'MISSING_IMAGE_DATA';
    err.statusCode = 400;
    throw err;
  }

  const prompt = `You are RESQ AI's Disaster Multimodal Analyst.
Analyze the provided disaster imagery carefully and conservatively.
IMPORTANT SCIENTIFIC & SAFETY RULES:
1. Do NOT invent GPS coordinates or claim 10-meter accuracy.
2. Do NOT claim structural safety can be conclusively established from an image.
3. Distinguish clearly between observed visual evidence and missing information.
4. Note that descriptive visual identification is NOT a substitute for calibrated object-detection bounding boxes.

Incident Context:
- Incident Name: ${incidentName || 'Unnamed Incident'}
- Reported Disaster Type: ${disasterType}
- Reported Location: ${locationName || 'Not specified'}
- UAV Metadata Provided: ${uavMetadata ? JSON.stringify(uavMetadata) : 'None'}
- External Object Detector (YOLO) Summary: ${yoloDetections.length ? JSON.stringify(yoloDetections.slice(0, 25)) : 'External YOLO detector unavailable or returned 0 boxes.'}
- Before-Disaster Image Included: ${Boolean(beforeImageBase64)}

Return ONLY valid JSON matching this exact structure:
{
  "detectedDisasterType": "flood" | "earthquake" | "cyclone" | "landslide" | "other",
  "disasterSummary": "2-4 sentence factual visual summary",
  "floodwaterDetected": boolean,
  "detectedVisualElements": ["floodwater", "buildings", "roads", "vehicles", "people", ...],
  "damageObservations": ["specific visible observation 1", ...],
  "damageLevel": "no_visible_damage" | "possible" | "moderate" | "severe" | "unknown",
  "severity": "critical" | "high" | "medium" | "low" | "unknown",
  "confidence": number between 0 and 1,
  "warnings": ["explicit caveats and hazards"],
  "missingInformation": ["missing GPS", "lack of ground-truth depth", ...],
  "recommendedImmediateChecks": ["human verification step 1", ...]
}`;

  const parts = [{ text: prompt }];

  if (beforeImageBase64) {
    parts.push({ text: 'Reference BEFORE-DISASTER image:' });
    parts.push({
      inlineData: {
        mimeType: beforeImageMime,
        data: beforeImageBase64.replace(/^data:[^;]+;base64,/, '')
      }
    });
  }

  parts.push({ text: 'Target AFTER-DISASTER image to assess:' });
  parts.push({
    inlineData: {
      mimeType: afterImageMime,
      data: afterImageBase64.replace(/^data:[^;]+;base64,/, '')
    }
  });

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || 25000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const candidateModels = [model, ...FALLBACK_MODELS.filter((m) => m !== model)];
    let response = null;
    let activeModel = model;
    let lastErr = null;

    for (const candidate of candidateModels) {
      try {
        response = await client.models.generateContent({
          model: candidate,
          contents: [{ role: 'user', parts }],
          config: {
            abortSignal: controller.signal,
            responseMimeType: 'application/json',
            temperature: 0.2
          }
        });
        activeModel = candidate;
        break;
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || '');
        const isTransientOrModelMissing =
          msg.includes('503') || msg.includes('404') || msg.includes('UNAVAILABLE') || msg.includes('NOT_FOUND');
        if (!isTransientOrModelMissing) {
          throw err;
        }
      }
    }

    if (!response) {
      throw lastErr || new Error('All candidate Gemini models failed.');
    }

    const rawText = response?.text;
    const jsonString = extractJsonText(rawText);
    if (!jsonString) {
      throw new Error('Gemini API returned an empty response.');
    }

    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch {
      throw new Error('Gemini API response could not be parsed as valid JSON.');
    }

    const validated = validateGeminiAnalysisPayload(parsed);
    return {
      ok: true,
      modelUsed: activeModel,
      analysis: validated
    };
  } catch (error) {
    const wrapped = new Error(error?.message || 'Gemini API request failed.');
    wrapped.code = error?.code || (error?.name === 'AbortError' ? 'GEMINI_TIMEOUT' : 'GEMINI_API_ERROR');
    wrapped.statusCode = error?.statusCode || 502;
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Uses Gemini to refine explainable emergency response reasoning when API is configured.
 */
export async function generateEmergencyReasoningWithGemini(contextPayload, options = {}) {
  const client = options.client || createClient();
  const model = options.model || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;

  const prompt = `You are RESQ AI's Emergency Response Reasoning Module.
Given the verified risk zones, available resources, and nearby facilities below, produce a concise, explainable emergency response rationale.
Never automatically dispatch teams—state clearly that human commander approval is required.
Flag any unverified road conditions explicitly.

Context JSON:
${JSON.stringify(contextPayload)}

Return valid JSON:
{
  "executiveSummary": "string",
  "humanApprovalNotice": "string",
  "roadVerificationWarnings": ["string"],
  "prioritisedActions": [
    {
      "zoneName": "string",
      "rationale": "string",
      "suggestedResources": ["string"]
    }
  ]
}`;

  const response = await client.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.2
    }
  });

  const jsonString = extractJsonText(response?.text);
  return JSON.parse(jsonString);
}
