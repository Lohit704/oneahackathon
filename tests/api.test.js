import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import healthHandler from '../api/health.js';
import incidentsHandler from '../api/incidents.js';
import analyzeHandler from '../api/analyze.js';
import exportHandler from '../api/export.js';

function createMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: '',
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    end(payload) {
      this.body = payload;
    }
  };
}

describe('Serverless API Endpoints & Security', () => {
  const originalToken = process.env.RESQ_API_TOKEN;
  const originalGemini = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    delete process.env.RESQ_API_TOKEN;
  });

  afterEach(() => {
    if (originalToken) process.env.RESQ_API_TOKEN = originalToken;
    else delete process.env.RESQ_API_TOKEN;
    if (originalGemini) process.env.GEMINI_API_KEY = originalGemini;
    else delete process.env.GEMINI_API_KEY;
  });

  it('GET /api/health returns integration status without leaking keys', async () => {
    const res = createMockRes();
    await healthHandler({ method: 'GET', headers: {} }, res);
    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.body);
    expect(data.service).toBe('RESQ AI Backend');
    expect(JSON.stringify(data)).not.toContain('AIza');
  });

  it('blocks unauthorized POST /api/incidents when RESQ_API_TOKEN is set', async () => {
    process.env.RESQ_API_TOKEN = 'super-secret-token';
    const res = createMockRes();
    await incidentsHandler(
      { method: 'POST', headers: {}, body: { title: 'Test', locationName: 'Kochi' } },
      res
    );
    expect(res.statusCode).toBe(401);
  });

  it('returns 503 on POST /api/analyze when GEMINI_API_KEY is missing instead of fabricating AI output', async () => {
    delete process.env.GEMINI_API_KEY;
    const res = createMockRes();
    await analyzeHandler(
      { method: 'POST', headers: {}, body: { afterImageBase64: 'aGVsbG8=' } },
      res
    );
    expect(res.statusCode).toBe(503);
    const data = JSON.parse(res.body);
    expect(data.code).toBe('GEMINI_KEY_MISSING');
    expect(data.gemini).toBeNull();
  });

  it('exports valid GeoJSON from POST /api/export', async () => {
    const res = createMockRes();
    await exportHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          format: 'geojson',
          incidentId: 'INC-TEST',
          detections: [
            { objectClass: 'person', confidence: 0.9, latitude: 9.5, longitude: 76.3, coordinateVerified: true }
          ]
        }
      },
      res
    );
    expect(res.statusCode).toBe(200);
    const gj = JSON.parse(res.body);
    expect(gj.type).toBe('FeatureCollection');
    expect(gj.features).toHaveLength(1);
  });
});
