import { describe, it, expect } from 'vitest';
import { runAgentPipeline } from '../lib/orchestrator.js';

describe('5-Agent Orchestrator Pipeline', () => {
  it('coordinates all 5 agents using structured JSON and enforces human approval', async () => {
    const result = await runAgentPipeline(
      {
        incident: {
          title: 'Test Landslide Incident',
          disasterType: 'landslide',
          locationName: 'Idukki Sector 2',
          latitude: 9.849,
          longitude: 76.968,
          affectedPopulationEstimate: 250
        },
        media: {
          afterImageBase64: 'aGVsbG8=',
          afterImageMime: 'image/jpeg',
          imageDimensions: { width: 800, height: 600 }
        },
        facilities: [
          { name: 'District Hospital Idukki', facilityType: 'hospital', latitude: 9.855, longitude: 76.972 }
        ],
        resources: [
          { resourceType: 'rescue_team', quantityAvailable: 3 },
          { resourceType: 'ambulance', quantityAvailable: 2 }
        ]
      },
      {
        geminiStatus: { configured: true, model: 'gemini-4-hydrogen' },
        skipGeminiReasoning: true,
        runYoloObjectDetection: async () => ({
          available: true,
          modelSource: 'yolov8n-mock',
          imageDimensions: { width: 800, height: 600 },
          detections: [
            {
              id: 'd1',
              objectClass: 'person',
              confidence: 0.9,
              bbox: { x: 100, y: 100, width: 20, height: 40 },
              damageStatus: 'unknown',
              coordinateVerified: false
            }
          ],
          limitation: 'Mocked YOLO'
        }),
        analyzeDisasterWithGemini: async () => ({
          modelUsed: 'gemini-4-hydrogen',
          analysis: {
            detectedDisasterType: 'landslide',
            disasterSummary: 'Slope failure blocking mountain road.',
            floodwaterDetected: false,
            detectedVisualElements: ['roads', 'debris'],
            damageObservations: ['Roadway obstructed'],
            damageLevel: 'severe',
            severity: 'critical',
            confidence: 0.85,
            warnings: ['Visual inspection alone cannot conclusively establish structural safety.'],
            missingInformation: []
          }
        })
      }
    );

    expect(result.logs).toHaveLength(5);
    expect(result.agents.vision.totalDetections).toBe(1);
    expect(result.agents.damage.assessment.damageLevel).toBe('severe');
    expect(result.agents.geospatial.verifiedObjectCoordinatesCount).toBe(0);
    expect(result.agents.risk.prioritizedZones[0].riskScore).toBe(58);
    expect(result.agents.risk.prioritizedZones[0].riskLevel).toBe('medium');
    expect(result.agents.response.requiresHumanApproval).toBe(true);
    expect(result.agents.response.approvalStatus).toBe('pending_review');
  });
});
