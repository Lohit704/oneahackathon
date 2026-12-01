import { describe, it, expect } from 'vitest';
import { estimateObjectCoordinates, findNearbyFacilities, haversineDistanceKm } from '../lib/geospatial.js';

describe('Geospatial Coordinate & Missing GPS Logic', () => {
  it('returns null/unverified when only city name or single-point GPS without camera geometry is supplied', () => {
    const res = estimateObjectCoordinates({
      detection: { bbox: { x: 100, y: 100, width: 20, height: 20 } },
      uavTelemetry: { latitude: 9.4981, longitude: 76.3388 } // missing altitude & FOV
    });
    expect(res.coordinateVerified).toBe(false);
    expect(res.latitude).toBeNull();
    expect(res.longitude).toBeNull();
  });

  it('estimates coordinates when full nadir UAV telemetry + image dimensions are supplied', () => {
    const res = estimateObjectCoordinates({
      detection: { bbox: { x: 470, y: 260, width: 20, height: 20 } },
      uavTelemetry: {
        latitude: 9.5,
        longitude: 76.3,
        altitudeMeters: 120,
        horizontalFovDeg: 78,
        cameraPitchDeg: -90,
        yawDeg: 0
      },
      imageDimensions: { width: 960, height: 540 }
    });
    expect(res.coordinateVerified).toBe(true);
    expect(res.latitude).toBeCloseTo(9.5, 2);
    expect(res.longitude).toBeCloseTo(76.3, 2);
  });

  it('handles missing incident GPS gracefully in facility lookup', () => {
    const nearby = findNearbyFacilities(null, [
      { name: 'Test Hospital', facilityType: 'hospital', latitude: 9.5, longitude: 76.3 }
    ]);
    expect(nearby.available).toBe(false);
    expect(nearby.hospitals).toEqual([]);
  });

  it('computes accurate Haversine distance', () => {
    const dist = haversineDistanceKm(9.4981, 76.3388, 9.4931, 76.3264);
    expect(dist).toBeGreaterThan(1.0);
    expect(dist).toBeLessThan(2.5);
  });
});
