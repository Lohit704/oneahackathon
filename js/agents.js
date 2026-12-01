/**
 * RESQ AI — Page 4: Five Specialised AI Agents & Central Orchestrator View
 */

import { appState, notifyStateChange } from './state.js';
import { apiClient } from './api-client.js';
import { escapeHtml, formatTimestamp, severityBadgeClass } from './utils.js';

export function initAgentsView() {
  document.getElementById('btn-trigger-orchestrator')?.addEventListener('click', async () => {
    if (!appState.activeIncident) {
      alert('No active incident loaded. Upload an image or switch to Simulated Demo Mode.');
      return;
    }

    const btn = document.getElementById('btn-trigger-orchestrator');
    if (btn) btn.disabled = true;

    try {
      const result = await apiClient.runAgents({
        incident: appState.activeIncident,
        media: {
          afterImageBase64: appState.isDemoMode ? null : appState.uploadedMedia.afterDataUrl,
          afterImageMime: appState.uploadedMedia.afterMime,
          beforeImageBase64: appState.isDemoMode ? null : appState.uploadedMedia.beforeDataUrl,
          imageDimensions: appState.uploadedMedia.imageDimensions,
          uavMetadata: appState.uploadedMedia.uavMetadata
        },
        precomputedDetections: appState.detections,
        precomputedGeminiAnalysis: appState.geminiAnalysis,
        yoloAvailable: appState.yoloMeta?.available,
        visionModelSource: appState.yoloMeta?.modelSource,
        facilities: appState.facilities,
        resources: appState.resources
      });

      appState.agentPipelineResult = result;
      appState.riskZones = result.agents.risk.prioritizedZones || appState.riskZones;
      appState.responsePlan = {
        ...appState.responsePlan,
        recommendations: result.agents.response.recommendations || []
      };
      notifyStateChange('agents');
    } catch (err) {
      alert(`Agent orchestrator failed: ${err.message}`);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

export function renderAgentsView() {
  const stepper = document.getElementById('agent-stepper-grid');
  const logsTbody = document.getElementById('agents-logs-tbody');
  const jsonPre = document.getElementById('agents-report-json');
  if (!stepper || !logsTbody || !jsonPre) return;

  const pipeline = appState.agentPipelineResult;
  const g = appState.geminiAnalysis;
  const dets = appState.detections || [];
  const topRisk = (appState.riskZones || [])[0];
  const rec = appState.responsePlan?.recommendations?.[0];

  const cards = [
    {
      title: '1. Vision Agent',
      status: pipeline ? pipeline.agents.vision.status : appState.isDemoMode ? 'simulated' : 'idle',
      summary: `${dets.length} object(s) detected (${appState.yoloMeta?.modelSource || 'YOLO'}).`
    },
    {
      title: '2. Damage Agent',
      status: pipeline ? pipeline.agents.damage.status : appState.isDemoMode ? 'simulated' : 'idle',
      summary: g ? `Damage: ${g.damageLevel} | Severity: ${g.severity}. Cannot verify structural safety conclusively.` : 'Pending assessment.'
    },
    {
      title: '3. Geospatial Agent',
      status: pipeline ? pipeline.agents.geospatial.status : appState.isDemoMode ? 'simulated' : 'idle',
      summary: `${dets.filter((d) => d.coordinateVerified).length}/${dets.length} detections georeferenced; ${(appState.facilities || []).length} facilities mapped.`
    },
    {
      title: '4. Risk Prioritisation',
      status: pipeline ? pipeline.agents.risk.status : appState.isDemoMode ? 'simulated' : 'idle',
      summary: topRisk ? `Top Zone Score: ${topRisk.riskScore}/100 (${topRisk.riskLevel}). Prototype scale.` : 'Pending risk calculation.'
    },
    {
      title: '5. Emergency Response',
      status: pipeline ? pipeline.agents.response.status : appState.isDemoMode ? 'simulated' : 'idle',
      summary: rec ? `Plan ready for ${rec.targetLocation}. Human approval required.` : 'Pending response plan.'
    }
  ];

  stepper.innerHTML = cards
    .map(
      (c) => `
      <div class="agent-step-card status-${escapeHtml(c.status)}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <strong style="font-size:0.86rem;">${escapeHtml(c.title)}</strong>
          <span class="badge ${c.status === 'completed' ? 'badge-safe' : c.status === 'simulated' ? 'badge-simulated' : c.status === 'failed' ? 'badge-critical' : 'badge-neutral'}">${escapeHtml(c.status)}</span>
        </div>
        <p style="font-size:0.8rem; color:var(--text-secondary);">${escapeHtml(c.summary)}</p>
      </div>`
    )
    .join('');

  const logs = pipeline?.logs || [];
  if (!logs.length) {
    logsTbody.innerHTML = '<tr><td colspan="5" style="color:var(--text-muted);">Click "Execute 5-Agent Pipeline" to run the live structured-JSON orchestrator and inspect agent logs.</td></tr>';
  } else {
    logsTbody.innerHTML = logs
      .map(
        (l) => `
        <tr>
          <td><code>${escapeHtml(l.agentName)}</code></td>
          <td><span class="badge ${severityBadgeClass(l.status === 'completed' ? 'safe' : l.status === 'failed' ? 'critical' : 'medium')}">${escapeHtml(l.status)}</span></td>
          <td>${escapeHtml(l.durationMs)} ms</td>
          <td>${escapeHtml(l.errorMessage || JSON.stringify(l.outputPayload))}</td>
          <td>${escapeHtml(formatTimestamp(l.timestamp))}</td>
        </tr>`
      )
      .join('');
  }

  jsonPre.textContent = JSON.stringify(
    pipeline || {
      note: 'Execute 5-Agent Pipeline to generate live orchestrator JSON output.',
      currentSnapshot: {
        isSimulated: appState.isDemoMode,
        incident: appState.activeIncident,
        riskZones: appState.riskZones,
        responsePlan: appState.responsePlan
      }
    },
    null,
    2
  );
}
