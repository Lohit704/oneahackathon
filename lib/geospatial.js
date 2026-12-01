/**
 * RESQ AI — Geospatial Processing & Facility Lookup Module
 * Scientific Honesty Rules:
 * - Never invent GPS coordinates.
 * - Never assume drone GPS alone gives exact coordinates for every detected object.
 * - Never claim 10-meter accuracy without ground-truth validation.
 */

import { validateCoordinates } from './validation.js';

const EARTH_RADIUS_KM = 6371;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Calculates Haversine great-circle distance in kilometers between two WGS84 points.
 */
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const c1 = validateCoordinates(lat1, lon1);
  const c2 = validateCoordinates(lat2, lon2);
  if (!c1.valid || !c2.valid) return null;

  const dLat = toRadians(c2.latitude - c1.latitude);
  const dLon = toRadians(c2.longitude - c1.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(c1.latitude)) * Math.cos(toRadians(c2.latitude)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

/**
 * Attempts to estimate ground coordinates for a detected object ONLY when sufficient
 * UAV telemetry + camera geometry (altitude, nadir/pitch, horizontal FOV, image size)
 * is explicitly provided. Otherwise returns unverified/null coordinates.
 */
export function estimateObjectCoordinates({
  detection,
  uavTelemetry = null,
  imageDimensions = null,
  georeferencedBounds = null
}) {
  // Case 1: Georeferenced satellite image bounds provided ([west, south, east, north])
  if (
    georeferencedBounds &&
    Number.isFinite(georeferencedBounds.west) &&
    Number.isFinite(georeferencedBounds.east) &&
    Number.isFinite(georeferencedBounds.south) &&
    Number.isFinite(georeferencedBounds.north) &&
    imageDimensions?.width > 0 &&
    imageDimensions?.height > 0 &&
    detection?.bbox
  ) {
    const cx = detection.bbox.x + detection.bbox.width / 2;
    const cy = detection.bbox.y + detection.bbox.height / 2;
    const normX = Math.max(0, Math.min(1, cx / imageDimensions.width));
    const normY = Math.max(0, Math.min(1, cy / imageDimensions.height));

    const lon = georeferencedBounds.west + normX * (georeferencedBounds.east - georeferencedBounds.west);
    const lat = georeferencedBounds.north - normY * (georeferencedBounds.north - georeferencedBounds.south);
    const check = validateCoordinates(lat, lon);

    if (check.valid) {
      return {
        latitude: check.latitude,
        longitude: check.longitude,
        coordinateVerified: true,
        coordinateMethod: 'georeferenced_raster_interpolation',
        uncertaintyNote: 'Interpolated from supplied georeferenced bounds; accuracy depends on orthorectification quality.'
      };
    }
  }

  // Case 2: UAV GPS + altitude + camera FOV + near-nadir orientation
  if (uavTelemetry) {
    const gpsCheck = validateCoordinates(uavTelemetry.latitude, uavTelemetry.longitude);
    const altitudeM = Number(uavTelemetry.altitudeMeters);
    const fovDeg = Number(uavTelemetry.horizontalFovDeg);
    const pitchDeg = Number(uavTelemetry.cameraPitchDeg ?? -90); // -90 = straight down (nadir)

    const hasRequiredCameraParams =
      gpsCheck.valid &&
      Number.isFinite(altitudeM) &&
      altitudeM > 0 &&
      Number.isFinite(fovDeg) &&
      fovDeg > 0 &&
      fovDeg < 170 &&
      Math.abs(pitchDeg + 90) <= 15 && // Only approximate flat-earth nadir projection within 15 deg
      imageDimensions?.width > 0 &&
      imageDimensions?.height > 0 &&
      detection?.bbox;

    if (hasRequiredCameraParams) {
      const groundWidthM = 2 * altitudeM * Math.tan(toRadians(fovDeg / 2));
      const aspectRatio = imageDimensions.height / imageDimensions.width;
      const groundHeightM = groundWidthM * aspectRatio;

      const normOffsetX = (detection.bbox.x + detection.bbox.width / 2) / imageDimensions.width - 0.5;
      const normOffsetY = 0.5 - (detection.bbox.y + detection.bbox.height / 2) / imageDimensions.height;

      const eastOffsetM = normOffsetX * groundWidthM;
      const northOffsetM = normOffsetY * groundHeightM;

      // Rotate by UAV yaw/heading if supplied (0 deg = North)
      const yawRad = toRadians(Number(uavTelemetry.yawDeg || 0));
      const rotEastM = eastOffsetM * Math.cos(yawRad) + northOffsetM * Math.sin(yawRad);
      const rotNorthM = -eastOffsetM * Math.sin(yawRad) + northOffsetM * Math.cos(yawRad);

      const dLat = rotNorthM / 111320;
      const dLon = rotEastM / (111320 * Math.cos(toRadians(gpsCheck.latitude)));

      const est = validateCoordinates(gpsCheck.latitude + dLat, gpsCheck.longitude + dLon);
      if (est.valid) {
        return {
          latitude: est.latitude,
          longitude: est.longitude,
          coordinateVerified: true,
          coordinateMethod: 'uav_nadir_pinhole_projection',
          uncertaintyNote:
            'Estimated via flat-terrain UAV pinhole projection without DEM or ground control points; positional error may exceed 10 meters.'
        };
      }
    }
  }

  // Insufficient metadata: NEVER invent coordinates
  return {
    latitude: null,
    longitude: null,
    coordinateVerified: false,
    coordinateMethod: 'unavailable_insufficient_metadata',
    uncertaintyNote:
      'Exact object coordinates cannot be determined. City name or single-point GPS without camera orientation, altitude, and FOV is insufficient.'
  };
}

/**
 * Finds nearest critical facilities (hospitals, shelters, road nodes) sorted by Haversine distance.
 */
export function findNearbyFacilities(incidentCoords, facilities = [], maxDistanceKm = 50) {
  const check = validateCoordinates(incidentCoords?.latitude, incidentCoords?.longitude);
  if (!check.valid) {
    return {
      available: false,
      reason: 'Incident coordinates are missing; cannot compute spatial proximity to hospitals or shelters.',
      hospitals: [],
      shelters: [],
      roads: []
    };
  }

  const enriched = facilities
    .map((fac) => {
      const dist = haversineDistanceKm(check.latitude, check.longitude, fac.latitude, fac.longitude);
      return dist !== null && dist <= maxDistanceKm ? { ...fac, distanceKm: dist } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return {
    available: true,
    hospitals: enriched.filter((f) => f.facilityType === 'hospital'),
    shelters: enriched.filter((f) => f.facilityType === 'shelter'),
    roads: enriched.filter((f) => f.facilityType === 'road_segment')
  };
}
