/**
 * RESQ AI — Page 5: Full Interactive MapLibre GL JS Controller
 * Strictly plots ONLY verified geographic coordinates. Never invents fake markers.
 */

import { appState } from './state.js';
import { escapeHtml, formatTimestamp } from './utils.js';

let mainMap = null;
let mapMarkers = [];

export function initMapView() {
  document.getElementById('map-class-filter')?.addEventListener('change', renderMainMap);
  document.getElementById('layer-toggle-flood')?.addEventListener('change', renderMainMap);
  document.getElementById('layer-toggle-facilities')?.addEventListener('change', renderMainMap);
  document.getElementById('layer-toggle-routes')?.addEventListener('change', renderMainMap);
}

export function resizeMainMap() {
  if (mainMap) mainMap.resize();
}

export function renderMainMap() {
  const container = document.getElementById('main-map');
  const noticeBox = document.getElementById('map-unverified-notice');
  if (!container || typeof window.maplibregl === 'undefined') return;

  const inc = appState.activeIncident;
  const hasIncidentCoords =
    inc && Number.isFinite(Number(inc.latitude)) && Number.isFinite(Number(inc.longitude));
  const center = hasIncidentCoords ? [Number(inc.longitude), Number(inc.latitude)] : [76.3388, 9.4981];

  if (!mainMap) {
    mainMap = new window.maplibregl.Map({
      container,
      style: {
        version: 8,
        sources: {
          osmDark: {
            type: 'raster',
            tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap &copy; CARTO'
          }
        },
        layers: [{ id: 'osm-dark', type: 'raster', source: 'osmDark' }]
      },
      center,
      zoom: hasIncidentCoords ? 15 : 5
    });
    mainMap.addControl(new window.maplibregl.NavigationControl(), 'top-right');
    mainMap.on('load', () => syncGeoJsonLayers());
  } else {
    mainMap.flyTo({ center, zoom: hasIncidentCoords ? 15 : 5 });
    if (mainMap.loaded()) syncGeoJsonLayers();
  }

  // Clear existing markers
  mapMarkers.forEach((m) => m.remove());
  mapMarkers = [];

  // 1. Incident Marker (only if real/verified coords exist)
  if (hasIncidentCoords) {
    const m = new window.maplibregl.Marker({ color: '#ef4444' })
      .setLngLat([Number(inc.longitude), Number(inc.latitude)])
      .setPopup(
        new window.maplibregl.Popup().setHTML(
          `<strong>${escapeHtml(inc.title)}</strong><br/>
           Location: ${escapeHtml(inc.locationName)}<br/>
           Coords: ${inc.latitude}, ${inc.longitude}<br/>
           Source: ${escapeHtml(inc.locationSource || 'manual')}`
        )
      )
      .addTo(mainMap);
    mapMarkers.push(m);
  }

  // 2. Filtered Detection Markers (ONLY verified coordinates!)
  const classFilter = document.getElementById('map-class-filter')?.value || 'all';
  const allDetections = appState.detections || [];
  let skippedUnverified = 0;

  for (const det of allDetections) {
    if (classFilter !== 'all' && det.objectClass !== classFilter) continue;

    if (!det.coordinateVerified || !Number.isFinite(Number(det.latitude)) || !Number.isFinite(Number(det.longitude))) {
      skippedUnverified += 1;
      continue;
    }

    const color = det.objectClass === 'person' ? '#ef4444' : '#f59e0b';
    const popupHtml = `
      <div>
        <strong>Class: ${escapeHtml(det.objectClass)}</strong> ${det.isSimulated ? '<span class="badge badge-simulated">SIMULATED</span>' : ''}<br/>
        Confidence: ${Math.round((det.confidence || 0) * 100)}%<br/>
        BBox: <code>${escapeHtml(JSON.stringify(det.bbox))}</code><br/>
        Verified Lat/Lon: ${det.latitude}, ${det.longitude}<br/>
        Method: ${escapeHtml(det.coordinateMethod || 'verified')}<br/>
        Damage: ${escapeHtml(det.damageStatus || 'unknown')}<br/>
        Time: ${escapeHtml(formatTimestamp(det.detectedAt))}
      </div>`;

    const m = new window.maplibregl.Marker({ color })
      .setLngLat([Number(det.longitude), Number(det.latitude)])
      .setPopup(new window.maplibregl.Popup().setHTML(popupHtml))
      .addTo(mainMap);
    mapMarkers.push(m);
  }

  // 3. Facilities (Hospitals & Shelters)
  const showFacilities = document.getElementById('layer-toggle-facilities')?.checked ?? true;
  if (showFacilities) {
    for (const fac of appState.facilities || []) {
      if (fac.facilityType !== 'hospital' && fac.facilityType !== 'shelter') continue;
      const m = new window.maplibregl.Marker({ color: '#10b981' })
        .setLngLat([fac.longitude, fac.latitude])
        .setPopup(
          new window.maplibregl.Popup().setHTML(
            `<strong>${escapeHtml(fac.name)}</strong><br/>Type: ${escapeHtml(fac.facilityType)}<br/>Capacity: ${fac.capacity ?? 'N/A'}`
          )
        )
        .addTo(mainMap);
      mapMarkers.push(m);
    }
  }

  if (noticeBox) {
    if (skippedUnverified > 0 || !hasIncidentCoords) {
      noticeBox.innerHTML = `
        <div class="alert alert-warning">
          <i data-lucide="alert-triangle" aria-hidden="true"></i>
          <span>
            ${!hasIncidentCoords ? 'Incident coordinates are missing. ' : ''}
            ${skippedUnverified > 0 ? `${skippedUnverified} detected object(s) omitted from the map because exact GPS/georeferenced coordinates could not be verified (RESQ AI never places fake markers).` : ''}
          </span>
        </div>`;
      if (window.lucide) window.lucide.createIcons();
    } else {
      noticeBox.innerHTML = '';
    }
  }
}

function syncGeoJsonLayers() {
  if (!mainMap) return;

  const showFlood = document.getElementById('layer-toggle-flood')?.checked ?? true;
  const showRoutes = document.getElementById('layer-toggle-routes')?.checked ?? true;

  // Flood polygon layer
  const floodSource = mainMap.getSource('resq-flood');
  const floodData = showFlood && appState.floodPolygon
    ? appState.floodPolygon
    : { type: 'FeatureCollection', features: [] };

  if (floodSource) {
    floodSource.setData(floodData);
  } else {
    mainMap.addSource('resq-flood', { type: 'geojson', data: floodData });
    mainMap.addLayer({
      id: 'resq-flood-fill',
      type: 'fill',
      source: 'resq-flood',
      paint: { 'fill-color': '#ef4444', 'fill-opacity': 0.25 }
    });
    mainMap.addLayer({
      id: 'resq-flood-line',
      type: 'line',
      source: 'resq-flood',
      paint: { 'line-color': '#ef4444', 'line-width': 2 }
    });
  }

  // Suggested route layer
  const routeSource = mainMap.getSource('resq-route');
  const routeData = showRoutes && appState.suggestedRoute
    ? appState.suggestedRoute
    : { type: 'FeatureCollection', features: [] };

  if (routeSource) {
    routeSource.setData(routeData);
  } else {
    mainMap.addSource('resq-route', { type: 'geojson', data: routeData });
    mainMap.addLayer({
      id: 'resq-route-line',
      type: 'line',
      source: 'resq-route',
      paint: {
        'line-color': '#38bdf8',
        'line-width': 3.5,
        'line-dasharray': [2, 2]
      }
    });
  }
}
