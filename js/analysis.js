/**
 * RESQ AI — Page 3: AI Analysis & Bounding-Box Canvas Controller
 */

import { appState, notifyStateChange, switchMode } from './state.js';
import { apiClient } from './api-client.js';
import { escapeHtml, severityBadgeClass } from './utils.js';

export function initAnalysisView() {
  document.getElementById('btn-load-demo-analysis')?.addEventListener('click', () => {
    switchMode(true);
    renderAnalysisView();
  });

  document.getElementById('btn-reanalyze-current')?.addEventListener('click', async () => {
    if (!appState.uploadedMedia.afterDataUrl) {
      appState.analysisError = 'No image loaded. Upload an image in Disaster Upload first.';
      renderAnalysisView();
      return;
    }
    try {
      appState.analysisError = null;
      const res = await apiClient.analyzeMedia({
        incidentId: appState.activeIncident?.id,
        incidentName: appState.activeIncident?.title || 'Live Assessment',
        disasterType: appState.activeIncident?.disasterType || 'auto',
        locationName: appState.activeIncident?.locationName || 'Unspecified',
        afterImageBase64: appState.uploadedMedia.afterDataUrl,
        afterImageMime: appState.uploadedMedia.afterMime || 'image/jpeg',
        beforeImageBase64: appState.uploadedMedia.beforeDataUrl,
        beforeImageMime: appState.uploadedMedia.beforeMime || 'image/jpeg',
        uavMetadata: appState.uploadedMedia.uavMetadata
      });
      appState.detections = res.yolo?.detections || [];
      appState.yoloMeta = res.yolo || {};
      appState.geminiAnalysis = res.gemini?.analysis || null;
      appState.isDemoMode = false;
      notifyStateChange('analysis');
    } catch (err) {
      appState.analysisError = err.message;
      if (err.payload?.yolo) {
        appState.detections = err.payload.yolo.detections || [];
        appState.yoloMeta = err.payload.yolo;
      }
      renderAnalysisView();
    }
  });
}

export function renderAnalysisView() {
  renderErrorBanner();
  renderCanvasWithBoxes();
  renderGeminiSummary();
  renderDetectionsTable();
  renderRawJson();
}

function renderErrorBanner() {
  const el = document.getElementById('analysis-error-banner');
  if (!el) return;
  if (!appState.analysisError) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = `
    <div class="alert alert-danger" role="alert">
      <i data-lucide="alert-octagon" aria-hidden="true"></i>
      <div>
        <strong>AI Analysis Error:</strong> ${escapeHtml(appState.analysisError)}
        <div style="font-size:0.8rem; margin-top:4px;">RESQ AI never invents fake Gemini outputs when the API is unavailable or unconfigured.</div>
      </div>
    </div>`;
  if (window.lucide) window.lucide.createIcons();
}

function renderCanvasWithBoxes() {
  const canvas = document.getElementById('analysis-canvas');
  const badge = document.getElementById('analysis-yolo-badge');
  const note = document.getElementById('analysis-yolo-note');
  if (!canvas) return;

  const yoloMeta = appState.yoloMeta || {};
  if (badge) {
    if (appState.isDemoMode) {
      badge.className = 'badge badge-simulated';
      badge.textContent = 'SIMULATED BOXES';
    } else if (yoloMeta.available) {
      badge.className = 'badge badge-safe';
      badge.textContent = `YOLO (${yoloMeta.modelSource || 'active'})`;
    } else {
      badge.className = 'badge badge-medium';
      badge.textContent = 'YOLO OFFLINE';
    }
  }
  if (note) {
    note.textContent = yoloMeta.limitation || 'Bounding boxes are rendered only from real object detection or clearly labelled simulated sample data.';
  }

  const ctx = canvas.getContext('2d');
  const imgUrl = appState.uploadedMedia.afterDataUrl;

  if (!imgUrl) {
    canvas.width = 640;
    canvas.height = 300;
    ctx.fillStyle = '#050a14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText('No disaster image loaded. Upload an image or load Simulated Demo.', 40, 150);
    return;
  }

  const img = new Image();
  img.onload = () => {
    canvas.width = img.naturalWidth || 960;
    canvas.height = img.naturalHeight || 540;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    for (const det of appState.detections || []) {
      const box = det.bbox;
      if (!box) continue;
      const color = det.objectClass === 'person' ? '#ef4444' : '#f59e0b';
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, Math.round(canvas.width / 380));
      ctx.strokeRect(box.x, box.y, box.width, box.height);

      const label = `${det.objectClass} ${Math.round((det.confidence || 0) * 100)}%`;
      ctx.font = `bold ${Math.max(12, Math.round(canvas.width / 64))}px sans-serif`;
      const textWidth = ctx.measureText(label).width;
      ctx.fillStyle = color;
      ctx.fillRect(box.x, Math.max(0, box.y - 20), textWidth + 10, 20);
      ctx.fillStyle = '#070d1a';
      ctx.fillText(label, box.x + 5, Math.max(14, box.y - 5));
    }
  };
  img.src = imgUrl;
}

function renderGeminiSummary() {
  const container = document.getElementById('analysis-gemini-summary');
  const badge = document.getElementById('analysis-severity-badge');
  if (!container) return;

  const g = appState.geminiAnalysis;
  if (!g) {
    if (badge) {
      badge.className = 'badge badge-neutral';
      badge.textContent = 'No Analysis';
    }
    container.innerHTML = '<p style="color:var(--text-muted);">No Gemini multimodal assessment available yet. Upload an image when the server Gemini API key is configured, or load the Simulated Demo.</p>';
    return;
  }

  if (badge) {
    badge.className = `badge ${severityBadgeClass(g.severity)}`;
    badge.textContent = `${g.severity || 'unknown'} • ${appState.isDemoMode ? 'SIMULATED' : 'GEMINI'}`;
  }

  container.innerHTML = `
    <div>
      <div style="font-size:0.78rem; color:var(--text-muted); text-transform:uppercase;">Disaster Summary</div>
      <p style="margin-top:4px;">${escapeHtml(g.disasterSummary)}</p>
    </div>
    <div style="display:flex; gap:10px; flex-wrap:wrap;">
      <span class="badge badge-info">Detected Type: ${escapeHtml(g.detectedDisasterType)}</span>
      <span class="badge ${severityBadgeClass(g.damageLevel)}">Damage: ${escapeHtml(g.damageLevel)}</span>
      <span class="badge badge-neutral">Floodwater: ${g.floodwaterDetected ? 'Observed' : 'Not observed'}</span>
      <span class="badge badge-neutral">Confidence: ${g.confidence !== null && g.confidence !== undefined ? `${Math.round(g.confidence * 100)}%` : 'N/A'}</span>
    </div>
    <div>
      <div style="font-size:0.78rem; color:var(--text-muted); text-transform:uppercase;">Visible Damage Observations</div>
      <ul style="margin:6px 0 0 18px; padding:0;">
        ${(g.damageObservations || []).map((o) => `<li>${escapeHtml(o)}</li>`).join('') || '<li>None recorded</li>'}
      </ul>
    </div>
    <div>
      <div style="font-size:0.78rem; color:var(--text-muted); text-transform:uppercase;">Important Warnings &amp; Missing Information</div>
      <ul style="margin:6px 0 0 18px; padding:0; color:#fde68a;">
        ${(g.warnings || []).map((w) => `<li>${escapeHtml(w)}</li>`).join('')}
        ${(g.missingInformation || []).map((m) => `<li style="color:#94a3b8;">Missing: ${escapeHtml(m)}</li>`).join('')}
      </ul>
    </div>
  `;
}

function renderDetectionsTable() {
  const tbody = document.getElementById('analysis-detections-tbody');
  if (!tbody) return;

  const list = appState.detections || [];
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="color:var(--text-muted);">No bounding-box detections available.</td></tr>';
    return;
  }

  tbody.innerHTML = list
    .map(
      (d) => `
      <tr>
        <td><strong>${escapeHtml(d.objectClass)}</strong></td>
        <td>${Math.round((d.confidence || 0) * 100)}%</td>
        <td><code>${escapeHtml(JSON.stringify(d.bbox))}</code></td>
        <td>${d.coordinateVerified ? `<span class="badge badge-safe">${d.latitude}, ${d.longitude}</span>` : '<span class="badge badge-neutral">Unverified</span>'}</td>
        <td><span class="badge ${d.isSimulated ? 'badge-simulated' : 'badge-info'}">${d.isSimulated ? 'SIMULATED' : escapeHtml(d.modelSource || 'YOLO')}</span></td>
      </tr>`
    )
    .join('');
}

function renderRawJson() {
  const pre = document.getElementById('analysis-raw-json');
  if (!pre) return;
  pre.textContent = JSON.stringify(
    {
      isSimulated: appState.isDemoMode,
      yolo: appState.yoloMeta,
      geminiAnalysis: appState.geminiAnalysis,
      detectionsCount: (appState.detections || []).length
    },
    null,
    2
  );
}
