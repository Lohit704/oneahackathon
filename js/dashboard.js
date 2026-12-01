/**
 * RESQ AI — Page 1: Command Centre Controller
 */

import { appState } from './state.js';
import { escapeHtml, formatTimestamp, severityBadgeClass } from './utils.js';

let detectionsChart = null;
let previewMap = null;

function createDarkRasterStyle() {
  return {
    version: 8,
    sources: {
      osmDark: {
        type: 'raster',
        tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
      }
    },
    layers: [
      {
        id: 'osm-dark-layer',
        type: 'raster',
        source: 'osmDark',
        minzoom: 0,
        maxzoom: 19
      }
    ]
  };
}

export function renderDashboard() {
  renderKpiGrid();
  renderAgentStatusSummary();
  renderDetectionsChart();
  renderTimeline();
  renderIncidentsTable();
  renderDashboardMapPreview();
}

function renderKpiGrid() {
  const grid = document.getElementById('dashboard-kpi-grid');
  if (!grid) return;

  const detections = appState.detections || [];
  const peopleCount = detections.filter((d) => d.objectClass === 'person').length;
  const vehicleCount = detections.filter((d) => ['car', 'bus', 'truck', 'motorcycle'].includes(d.objectClass)).length;
  const buildingCount =
    (appState.geminiAnalysis?.detectedVisualElements || []).some((el) => el.toLowerCase().includes('building'))
      ? (appState.isDemoMode ? 6 : Math.max(1, appState.geminiAnalysis?.damageObservations?.length || 1))
      : 0;

  const criticalZones = (appState.riskZones || []).filter((z) => z.riskLevel === 'critical').length;
  const highZones = (appState.riskZones || []).filter((z) => z.riskLevel === 'high').length;
  const rescueTeams = appState.resources.find((r) => r.resourceType === 'rescue_team')?.quantityAvailable ?? 0;
  const ambulances = appState.resources.find((r) => r.resourceType === 'ambulance')?.quantityAvailable ?? 0;

  const originTag = appState.isDemoMode ? 'SIMULATED' : 'LIVE';

  const cards = [
    { label: 'Active Incidents', value: appState.incidents.length, meta: `${originTag} incident telemetry`, icon: 'alert-circle' },
    { label: 'People Detected', value: peopleCount, meta: 'From CV detections', icon: 'users' },
    { label: 'Buildings Observed', value: buildingCount, meta: 'Multimodal visual count', icon: 'building-2' },
    { label: 'Vehicles Detected', value: vehicleCount, meta: 'Cars, buses, trucks', icon: 'truck' },
    { label: 'Critical Risk Zones', value: criticalZones, meta: 'Prototype score 80–100', icon: 'flame' },
    { label: 'High-Risk Zones', value: highZones, meta: 'Prototype score 60–79', icon: 'alert-triangle' },
    { label: 'Rescue Teams Ready', value: rescueTeams, meta: 'Configurable inventory', icon: 'life-buoy' },
    { label: 'Ambulances Ready', value: ambulances, meta: 'Medical standby units', icon: 'ambulance' }
  ];

  grid.innerHTML = cards
    .map(
      (c) => `
      <div class="kpi-card">
        <div class="kpi-label">
          <span>${escapeHtml(c.label)}</span>
          <i data-lucide="${c.icon}" style="width:16px;height:16px;color:var(--accent-primary);" aria-hidden="true"></i>
        </div>
        <div class="kpi-value">${escapeHtml(c.value)}</div>
        <div class="kpi-meta">${escapeHtml(c.meta)}</div>
      </div>`
    )
    .join('');

  if (window.lucide) window.lucide.createIcons();
}

function renderAgentStatusSummary() {
  const container = document.getElementById('dashboard-agent-status');
  if (!container) return;

  const pipeline = appState.agentPipelineResult;
  const agents = [
    { key: 'vision', name: '1. Vision Agent', desc: 'YOLO bounding-box object detection' },
    { key: 'damage', name: '2. Damage Assessment Agent', desc: 'Gemini multimodal & before/after damage review' },
    { key: 'geospatial', name: '3. Geospatial Agent', desc: 'GPS/UAV projection & facility proximity' },
    { key: 'risk', name: '4. Risk Prioritisation Agent', desc: 'Explainable prototype risk scoring' },
    { key: 'response', name: '5. Emergency Response Agent', desc: 'Human-approved resource & route suggestions' }
  ];

  container.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:10px;">
      ${agents
        .map((ag) => {
          const status = pipeline
            ? pipeline.agents[ag.key]?.status || 'completed'
            : appState.isDemoMode
              ? 'simulated'
              : 'idle';
          const badgeClass =
            status === 'completed'
              ? 'badge-safe'
              : status === 'simulated'
                ? 'badge-simulated'
                : status === 'failed'
                  ? 'badge-critical'
                  : 'badge-neutral';
          return `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:9px 12px; background:var(--bg-elevated); border-radius:6px; border:1px solid var(--border-subtle);">
              <div>
                <div style="font-weight:700; font-size:0.86rem;">${escapeHtml(ag.name)}</div>
                <div style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(ag.desc)}</div>
              </div>
              <span class="badge ${badgeClass}">${escapeHtml(status)}</span>
            </div>`;
        })
        .join('')}
    </div>
  `;
}

function renderDetectionsChart() {
  const canvas = document.getElementById('chart-detections');
  if (!canvas || typeof window.Chart === 'undefined') return;

  const counts = {};
  for (const d of appState.detections || []) {
    const cls = d.objectClass || 'unknown';
    counts[cls] = (counts[cls] || 0) + 1;
  }

  const labels = Object.keys(counts).length ? Object.keys(counts) : ['No Detections'];
  const values = Object.keys(counts).length ? Object.values(counts) : [0];

  if (detectionsChart) {
    detectionsChart.destroy();
  }

  detectionsChart = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: appState.isDemoMode ? 'Simulated Detections' : 'Live Detections',
          data: values,
          backgroundColor: ['#38bdf8', '#f59e0b', '#f97316', '#10b981', '#ef4444'],
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#cbd5e1' } }
      },
      scales: {
        x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } },
        y: { beginAtZero: true, ticks: { stepSize: 1, color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } }
      }
    }
  });
}

function renderTimeline() {
  const list = document.getElementById('dashboard-timeline');
  if (!list) return;

  const items = appState.timeline || [];
  if (!items.length) {
    list.innerHTML = '<li class="timeline-item">No recent activity recorded yet.</li>';
    return;
  }

  list.innerHTML = items
    .slice(0, 8)
    .map(
      (item) => `
      <li class="timeline-item severity-${escapeHtml(item.severity || 'info')}">
        <strong style="font-size:0.86rem;">${escapeHtml(item.title)}</strong>
        <span style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(formatTimestamp(item.time))}</span>
      </li>`
    )
    .join('');
}

function renderIncidentsTable() {
  const tbody = document.getElementById('dashboard-incidents-tbody');
  if (!tbody) return;

  if (!appState.incidents.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="color:var(--text-muted);">No live incidents yet. Upload imagery in Disaster Upload to create one.</td></tr>';
    return;
  }

  tbody.innerHTML = appState.incidents
    .map(
      (inc) => `
      <tr>
        <td><strong>${escapeHtml(inc.title)}</strong></td>
        <td>${escapeHtml(inc.disasterType || inc.disaster_type || 'unknown')}</td>
        <td>${escapeHtml(inc.locationName || inc.location_name || 'Unknown')}</td>
        <td><span class="badge ${severityBadgeClass(inc.severity)}">${escapeHtml(inc.severity || 'unknown')}</span></td>
        <td><span class="badge ${inc.isSimulated || inc.is_simulated ? 'badge-simulated' : 'badge-safe'}">${inc.isSimulated || inc.is_simulated ? 'SIMULATED' : 'LIVE'}</span></td>
        <td>${escapeHtml(formatTimestamp(inc.incidentTime || inc.created_at))}</td>
      </tr>`
    )
    .join('');
}

export function renderDashboardMapPreview() {
  const el = document.getElementById('dashboard-map-preview');
  if (!el || typeof window.maplibregl === 'undefined') return;

  const inc = appState.activeIncident;
  const center =
    inc && Number.isFinite(Number(inc.longitude)) && Number.isFinite(Number(inc.latitude))
      ? [Number(inc.longitude), Number(inc.latitude)]
      : [76.3388, 9.4981];

  if (!previewMap) {
    previewMap = new window.maplibregl.Map({
      container: el,
      style: createDarkRasterStyle(),
      center,
      zoom: 13
    });
    previewMap.addControl(new window.maplibregl.NavigationControl(), 'top-right');
  } else {
    previewMap.setCenter(center);
  }

  // Clear old markers tracked on instance
  if (previewMap._resqMarkers) {
    previewMap._resqMarkers.forEach((m) => m.remove());
  }
  previewMap._resqMarkers = [];

  if (inc && Number.isFinite(Number(inc.latitude)) && Number.isFinite(Number(inc.longitude))) {
    const marker = new window.maplibregl.Marker({ color: '#ef4444' })
      .setLngLat([Number(inc.longitude), Number(inc.latitude)])
      .setPopup(new window.maplibregl.Popup().setHTML(`<strong>${escapeHtml(inc.title)}</strong><br/>${escapeHtml(inc.locationName)}`))
      .addTo(previewMap);
    previewMap._resqMarkers.push(marker);
  }

  for (const fac of appState.facilities || []) {
    if (fac.facilityType === 'hospital' || fac.facilityType === 'shelter') {
      const marker = new window.maplibregl.Marker({ color: '#10b981' })
        .setLngLat([fac.longitude, fac.latitude])
        .setPopup(new window.maplibregl.Popup().setHTML(`<strong>${escapeHtml(fac.name)}</strong><br/>Type: ${escapeHtml(fac.facilityType)}`))
        .addTo(previewMap);
      previewMap._resqMarkers.push(marker);
    }
  }
}

export function resizeDashboardPreviewMap() {
  if (previewMap) previewMap.resize();
}
