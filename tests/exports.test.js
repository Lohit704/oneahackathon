import { describe, it, expect } from 'vitest';
import { buildDetectionsCsv, buildDetectionsGeoJson } from '../lib/validation.js';

describe('CSV and GeoJSON Exports', () => {
  const mixedDetections = [
    {
      incidentId: 'INC-1',
      objectClass: 'person',
      confidence: 0.92,
      bbox: { x: 10, y: 20, width: 30, height: 40 },
      latitude: 9.4981,
      longitude: 76.3388,
      coordinateVerified: true,
      detectedAt: '2026-12-01T00:00:00Z',
      damageStatus: 'unknown',
      isSimulated: false
    },
    {
      incidentId: 'INC-1',
      objectClass: 'car',
      confidence: 0.85,
      bbox: { x: 50, y: 60, width: 80, height: 35 },
      latitude: null,
      longitude: null,
      coordinateVerified: false,
      detectedAt: '2026-12-01T00:00:00Z',
      damageStatus: 'moderate',
      isSimulated: false
    }
  ];

  it('builds GeoJSON FeatureCollection excluding detections without verified coordinates', () => {
    const { featureCollection, skippedUnverifiedCount } = buildDetectionsGeoJson('INC-1', mixedDetections);
    expect(featureCollection.type).toBe('FeatureCollection');
    expect(featureCollection.features).toHaveLength(1);
    expect(skippedUnverifiedCount).toBe(1);
    expect(featureCollection.features[0].geometry.coordinates).toEqual([76.3388, 9.4981]);
    expect(featureCollection.features[0].properties.detection_class).toBe('person');
  });

  it('builds CSV containing all detections, leaving unverified lat/lon blank and neutralizing formula injection', () => {
    const csv = buildDetectionsCsv('INC-1', [
      ...mixedDetections,
      {
        incidentId: '=CMD()',
        objectClass: 'bus',
        confidence: 0.77,
        coordinateVerified: false
      }
    ]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain('incident_id,detection_class,confidence,bounding_box,latitude,longitude');
    expect(lines[3].startsWith("'=CMD()")).toBe(true);
  });
});
