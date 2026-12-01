/**
 * RESQ AI — Page 7: Exports & Disaster Assessment Reports
 * Never fabricates geographic features from unverified coordinates.
 */

import { appState } from './state.js';
import { triggerDownload } from './utils.js';

function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  let str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (/^[=+\-@]/.test(str)) str = `'${str}`;
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function buildClientCsv() {
  const incidentId = appState.activeIncident?.id || 'RESQ-INCIDENT';
  const headers = [
    'incident_id',
    'detection_class',
    'confidence',
    'bounding_box',
    'latitude',
    'longitude',
    'coordinate_verified',
    'timestamp',
    'damage_classification',
    'is_simulated'
  ];

  const rows = (appState.detections || []).map((det) => {
    const verified = Boolean(det.coordinateVerified && Number.isFinite(Number(det.latitude)) && Number.isFinite(Number(det.longitude)));
    return [
      escapeCsvCell(det.incidentId || incidentId),
      escapeCsvCell(det.objectClass),
      escapeCsvCell(det.confidence ?? ''),
      escapeCsvCell(det.bbox ? JSON.stringify(det.bbox) : ''),
      escapeCsvCell(verified ? det.latitude : ''),
      escapeCsvCell(verified ? det.longitude : ''),
      escapeCsvCell(verified),
      escapeCsvCell(det.detectedAt || new Date().toISOString()),
      escapeCsvCell(det.damageStatus || 'unknown'),
      escapeCsvCell(Boolean(det.isSimulated))
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function buildClientGeoJson() {
  const incidentId = appState.activeIncident?.id || 'RESQ-INCIDENT';
  const features = [];
  let skippedUnverified = 0;

  for (const det of appState.detections || []) {
    const verified = Boolean(det.coordinateVerified && Number.isFinite(Number(det.latitude)) && Number.isFinite(Number(det.longitude)));
    if (!verified) {
      skippedUnverified += 1;
      continue;
    }

    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [Number(det.longitude), Number(det.latitude)]
      },
      properties: {
        incident_id: det.incidentId || incidentId,
        detection_class: det.objectClass,
        confidence: det.confidence ?? null,
        bounding_box: det.bbox || null,
        timestamp: det.detectedAt || null,
        damage_status: det.damageStatus || 'unknown',
        is_simulated: Boolean(det.isSimulated)
      }
    });
  }

  return {
    type: 'FeatureCollection',
    metadata: {
      generated_at: new Date().toISOString(),
      incident_id: incidentId,
      included_features: features.length,
      skipped_unverified_detections: skippedUnverified
    },
    features
  };
}

export function buildAssessmentReportMarkdown() {
  const inc = appState.activeIncident || {};
  const g = appState.geminiAnalysis || {};
  const zones = appState.riskZones || [];
  const plan = appState.responsePlan || {};

  return `# RESQ AI — Disaster Assessment & Emergency Response Report
Generated: ${new Date().toISOString()}
Data Origin: ${appState.isDemoMode ? 'SIMULATED DEMONSTRATION DATA' : 'LIVE ASSESSMENT'}

## 1. Incident Overview
- **Incident ID:** ${inc.id || 'N/A'}
- **Title:** ${inc.title || 'N/A'}
- **Disaster Type:** ${g.detectedDisasterType || inc.disasterType || 'unknown'}
- **Location:** ${inc.locationName || 'Not provided'}
- **Incident Coordinates:** ${inc.latitude ?? 'Unavailable'}, ${inc.longitude ?? 'Unavailable'} (Source: ${inc.locationSource || 'unknown'})

## 2. Multimodal Damage Assessment
- **Damage Level:** ${g.damageLevel || 'unknown'}
- **Severity:** ${g.severity || 'unknown'}
- **Floodwater Detected:** ${g.floodwaterDetected ? 'Yes' : 'No / Unknown'}
- **Summary:** ${g.disasterSummary || 'No summary generated.'}

### Safety Caveats & Missing Information
${(g.warnings || ['Visual inspection cannot conclusively establish structural safety.']).map((w) => `- WARNING: ${w}`).join('\n')}
${(g.missingInformation || []).map((m) => `- MISSING: ${m}`).join('\n')}

## 3. Object Detections Summary
- **Total Detections:** ${(appState.detections || []).length}
- **Verified Geo-located Detections:** ${(appState.detections || []).filter((d) => d.coordinateVerified).length}
- **Detector Source:** ${appState.yoloMeta?.modelSource || 'N/A'}

## 4. Risk Prioritisation (Prototype Thresholds)
${zones.map((z) => `- **${z.zoneName}**: Score ${z.riskScore}/100 (${z.riskLevel}) | Access: ${z.accessibilityStatus}`).join('\n') || '- None'}

## 5. Emergency Response Plan (Human Approval Status: ${plan.approvalStatus || 'pending_review'})
${(plan.recommendations || [])
  .map(
    (r) =>
      `- **${r.targetLocation}**: ${r.roadWarning}\n  - Hospital: ${r.nearestHospital}\n  - Shelter: ${r.nearestShelter}`
  )
  .join('\n') || '- None'}
`;
}

export function initReportsView() {
  const preview = document.getElementById('reports-preview');

  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    const csv = buildClientCsv();
    if (preview) preview.textContent = csv;
    triggerDownload(`${appState.activeIncident?.id || 'resq'}_detections.csv`, csv, 'text/csv;charset=utf-8');
  });

  document.getElementById('btn-export-geojson')?.addEventListener('click', () => {
    const geojson = JSON.stringify(buildClientGeoJson(), null, 2);
    if (preview) preview.textContent = geojson;
    triggerDownload(`${appState.activeIncident?.id || 'resq'}_detections.geojson`, geojson, 'application/geo+json;charset=utf-8');
  });

  document.getElementById('btn-export-report')?.addEventListener('click', () => {
    const md = buildAssessmentReportMarkdown();
    if (preview) preview.textContent = md;
    triggerDownload(`${appState.activeIncident?.id || 'resq'}_assessment_report.md`, md, 'text/markdown;charset=utf-8');
  });
}
