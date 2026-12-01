import { describe, it, expect } from 'vitest';
import { analyzeDisasterWithGemini } from '../lib/gemini.js';

describe('Gemini Integration (Mocked)', () => {
  it('parses and validates structured JSON response from mocked @google/genai client', async () => {
    const mockClient = {
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
            detectedDisasterType: 'flood',
            disasterSummary: 'Floodwater covers primary road.',
            floodwaterDetected: true,
            detectedVisualElements: ['floodwater', 'roads', 'buildings'],
            damageObservations: ['Road submerged'],
            damageLevel: 'moderate',
            severity: 'high',
            confidence: 0.89,
            warnings: ['Standing water depth unknown'],
            missingInformation: ['GPS metadata']
          })
        })
      }
    };

    const result = await analyzeDisasterWithGemini(
      {
        incidentName: 'Mock Flood Test',
        disasterType: 'auto',
        locationName: 'Kochi',
        afterImageBase64: 'aGVsbG8=',
        afterImageMime: 'image/png'
      },
      { client: mockClient, model: 'gemini-4-hydrogen' }
    );

    expect(result.ok).toBe(true);
    expect(result.analysis.detectedDisasterType).toBe('flood');
    expect(result.analysis.damageLevel).toBe('moderate');
    expect(result.analysis.warnings.some((w) => w.includes('structural safety'))).toBe(true);
  });

  it('throws explicit error when Gemini returns invalid JSON instead of fabricating output', async () => {
    const badMockClient = {
      models: {
        generateContent: async () => ({ text: 'not valid json at all' })
      }
    };

    await expect(
      analyzeDisasterWithGemini(
        {
          incidentName: 'Bad JSON Test',
          afterImageBase64: 'aGVsbG8='
        },
        { client: badMockClient }
      )
    ).rejects.toThrow(/valid JSON/i);
  });
});
