/**
 * RESQ AI — Page 6: Emergency Response & Resource Planner
 * Requires explicit human commander approval before any dispatch decision.
 */

import { appState, notifyStateChange } from './state.js';
import { apiClient } from './api-client.js';
import { escapeHtml, severityBadgeClass } from './utils.js';

export function initPlannerView() {
  // Event delegation handled inside renderPlannerView
}

export function renderPlannerView() {
  renderResourcesEditor();
  renderRecommendationsList();
}

function renderResourcesEditor() {
  const form = document.getElementById('resource-config-form');
  if (!form) return;

  form.innerHTML = appState.resources
    .map(
      (res, idx) => `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px; background:var(--bg-elevated); border-radius:6px; border:1px solid var(--border-subtle);">
        <label for="res-qty-${idx}" style="margin:0; flex:1;">${escapeHtml(res.unitName)}</label>
        <input id="res-qty-${idx}" type="number" min="0" max="9999" value="${res.quantityAvailable}" data-res-index="${idx}" style="width:92px;" />
      </div>`
    )
    .join('') +
    `<button type="submit" class="btn btn-primary" style="margin-top:6px;">Update Resource Inventory</button>`;

  form.onsubmit = (e) => {
    e.preventDefault();
    form.querySelectorAll('input[data-res-index]').forEach((input) => {
      const idx = Number(input.dataset.resIndex);
      const val = Math.max(0, Number(input.value) || 0);
      if (appState.resources[idx]) {
        appState.resources[idx].quantityAvailable = val;
      }
    });
    notifyStateChange('resources');
  };
}

function renderRecommendationsList() {
  const list = document.getElementById('planner-recommendations-list');
  if (!list) return;

  const plan = appState.responsePlan || { approvalStatus: 'pending_review', recommendations: [] };
  const recs = plan.recommendations || [];

  if (!recs.length) {
    list.innerHTML = '<p style="color:var(--text-muted);">No response recommendations generated yet. Run the 5-Agent Pipeline to prioritize sectors.</p>';
    return;
  }

  list.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; padding-bottom:10px; border-bottom:1px solid var(--border-subtle);">
      <div>
        <strong>Plan Status:</strong>
        <span class="badge ${severityBadgeClass(plan.approvalStatus)}">${escapeHtml(plan.approvalStatus.replace('_', ' '))}</span>
      </div>
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn btn-sm btn-success" id="btn-approve-plan">Approve Deployment Plan</button>
        <button type="button" class="btn btn-sm btn-danger" id="btn-reject-plan">Reject / Revise</button>
      </div>
    </div>
    ${recs
      .map(
        (r) => `
        <div style="padding:14px; background:var(--bg-elevated); border-radius:8px; border:1px solid var(--border-subtle); display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
            <strong>Priority #${r.priorityRank}: ${escapeHtml(r.targetLocation)}</strong>
            <span class="badge ${severityBadgeClass(r.riskLevel)}">Risk ${escapeHtml(r.riskScore)}/100 (${escapeHtml(r.riskLevel)})</span>
          </div>
          <p style="font-size:0.85rem; color:var(--text-secondary);">${escapeHtml(r.rationale || 'Prioritized by Risk & Emergency Response Agents.')}</p>
          <div class="alert ${r.roadConditionVerified ? 'alert-info' : 'alert-warning'}" style="padding:8px 10px;">
            <span>${escapeHtml(r.roadWarning || 'Road condition unverified.')}</span>
          </div>
          <div style="font-size:0.83rem;">
            <strong>Recommended Resources:</strong>
            <ul style="margin:4px 0 0 18px;">
              ${(r.recommendedResources || [])
                .map((alloc) => `<li><strong>${escapeHtml(alloc.suggestedQuantity)}&times; ${escapeHtml(alloc.resourceType)}</strong> — ${escapeHtml(alloc.reason)}</li>`)
                .join('') || '<li>Configure available resources to compute allocation</li>'}
            </ul>
          </div>
          <div style="font-size:0.82rem; color:var(--text-muted);">
            Nearest Hospital: <strong style="color:var(--text-primary);">${escapeHtml(r.nearestHospital)}</strong> &bull;
            Nearest Shelter: <strong style="color:var(--text-primary);">${escapeHtml(r.nearestShelter)}</strong>
          </div>
        </div>`
      )
      .join('')}
  `;

  document.getElementById('btn-approve-plan')?.addEventListener('click', () => handlePlanReview('approved'));
  document.getElementById('btn-reject-plan')?.addEventListener('click', () => handlePlanReview('rejected'));
}

async function handlePlanReview(status) {
  try {
    await apiClient.reviewPlan({
      planId: appState.responsePlan?.id,
      approvalStatus: status,
      reviewerNotes: `Commander marked plan as ${status} at ${new Date().toISOString()}`
    });
    appState.responsePlan.approvalStatus = status;
    appState.timeline.unshift({
      time: new Date().toISOString(),
      severity: status === 'approved' ? 'safe' : 'medium',
      title: `Human Commander marked emergency response plan as ${status.toUpperCase()}`
    });
    notifyStateChange('plan');
  } catch (err) {
    alert(`Failed to update plan status: ${err.message}`);
  }
}
