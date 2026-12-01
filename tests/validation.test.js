import { describe, it, expect } from 'vitest';
import {
  validateIncidentInput,
  validateMediaUpload,
  validateCoordinates,
  validateGeminiAnalysisPayload,
  MAX_IMAGE_BYTES
} from '../lib/validation.js';

describe('Input & File Validation', () => {
  it('accepts valid incident payload with coordinates', () => {
    const res = validateIncidentInput({
      title: 'Kuttanad Flood Sector 4',
      disasterType: 'flood',
      locationName: 'Alappuzha, Kerala',
      latitude: 9.4981,
      longitude: 76.3388
    });
    expect(res.valid).toBe(true);
    expect(res.sanitized.latitude).toBe(9.4981);
    expect(res.sanitized.longitude).toBe(76.3388);
  });

  it('allows missing coordinates without inventing fake GPS', () => {
    const res = validateIncidentInput({
      title: 'Coastal Cyclone Damage',
      disasterType: 'cyclone',
      locationName: 'Puri'
    });
    expect(res.valid).toBe(true);
    expect(res.sanitized.latitude).toBeNull();
    expect(res.sanitized.longitude).toBeNull();
    expect(res.sanitized.locationSource).toBe('unknown');
  });

  it('rejects out-of-range coordinates', () => {
    const check = validateCoordinates(95.1, 200.5);
    expect(check.valid).toBe(false);
  });

  it('rejects invalid incident names and unsupported disaster types', () => {
    const res = validateIncidentInput({
      title: 'Hi',
      disasterType: 'alien_invasion',
      locationName: 'X'
    });
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('validates allowed image and video MIME types and rejects oversized images', () => {
    const ok = validateMediaUpload({ fileName: 'uav.jpg', mimeType: 'image/jpeg', fileSizeBytes: 500000 });
    expect(ok.valid).toBe(true);
    expect(ok.mediaType).toBe('image');

    const badMime = validateMediaUpload({ fileName: 'malware.exe', mimeType: 'application/x-msdownload', fileSizeBytes: 1000 });
    expect(badMime.valid).toBe(false);

    const tooBig = validateMediaUpload({ fileName: 'huge.png', mimeType: 'image/png', fileSizeBytes: MAX_IMAGE_BYTES + 1 });
    expect(tooBig.valid).toBe(false);
  });

  it('normalizes Gemini JSON and enforces structural safety caveat', () => {
    const validated = validateGeminiAnalysisPayload({
      detectedDisasterType: 'flood',
      disasterSummary: 'Standing water observed on road.',
      floodwaterDetected: true,
      damageLevel: 'moderate',
      severity: 'high',
      confidence: 1.5,
      warnings: []
    });
    expect(validated.confidence).toBe(1);
    expect(validated.warnings.some((w) => w.toLowerCase().includes('structural safety'))).toBe(true);
  });
});
