/**
 * RESQ AI — Main Frontend Entrypoint
 * Pure Vanilla JS SPA orchestrating navigation, accessibility, health checks, and view updates.
 */

import { appState, subscribeState, switchMode } from './state.js';
import { apiClient } from './api-client.js';
import { announce } from './utils.js';
import { renderDashboard, resizeDashboardPreviewMap } from './dashboard.js';
import { initLocationPickerMap, initUploadView, renderUploadHistory } from './upload.js';
import { initAnalysisView, renderAnalysisView } from './analysis.js';
import { initAgentsView, renderAgentsView } from './agents.js';
import { initMapView, renderMainMap, resizeMainMap } from './map.js';
import { initPlannerView, renderPlannerView } from './planner.js';
import { initReportsView } from './reports.js';

const VIEW_TITLES = {
  dashboard: 'Command Centre',
  upload: 'Disaster Upload & Geolocation',
  analysis: 'Multimodal AI Analysis & Object Detection',
  agents: 'Five Specialised AI Agents',
  map: 'Geospatial Operations Map',
  planner: 'Emergency Response Planner',
  reports: 'Exports & Assessment Reports'
};

function switchView(viewId) {
  appState.currentView = viewId;

  document.querySelectorAll('.view-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `view-${viewId}`);
  });

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    if (btn.dataset.view === viewId) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  const titleEl = document.getElementById('topbar-view-title');
  if (titleEl) titleEl.textContent = VIEW_TITLES[viewId] || 'RESQ AI';

  // Close mobile sidebar drawer on navigation
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('mobile-menu-toggle')?.setAttribute('aria-expanded', 'false');

  if (viewId === 'dashboard') {
    renderDashboard();
    setTimeout(resizeDashboardPreviewMap, 50);
  } else if (viewId === 'upload') {
    setTimeout(initLocationPickerMap, 50);
    renderUploadHistory();
  } else if (viewId === 'analysis') {
    renderAnalysisView();
  } else if (viewId === 'agents') {
    renderAgentsView();
  } else if (viewId === 'map') {
    renderMainMap();
    setTimeout(resizeMainMap, 50);
  } else if (viewId === 'planner') {
    renderPlannerView();
  }

  announce(`Switched to ${VIEW_TITLES[viewId] || viewId}`);
}

function updateModeBanner() {
  const badge = document.getElementById('mode-indicator-badge');
  const toggleBtn = document.getElementById('btn-toggle-demo');
  const banner = document.getElementById('global-mode-banner');

  if (appState.isDemoMode) {
    if (badge) {
      badge.className = 'badge badge-simulated';
      badge.textContent = 'SIMULATED DEMO MODE';
    }
    if (toggleBtn) toggleBtn.textContent = 'Switch to Live Mode';
    if (banner) {
      banner.className = 'alert alert-warning';
      banner.innerHTML = `<i data-lucide="alert-triangle" aria-hidden="true"></i><div><strong>SIMULATED DEMONSTRATION SCENARIO ACTIVE:</strong> Displaying clearly labelled sample flood incident data so every module can be tested without external APIs. Click <strong>Switch to Live Mode</strong> or upload real imagery for live AI inference.</div>`;
    }
  } else {
    if (badge) {
      badge.className = 'badge badge-safe';
      badge.textContent = 'LIVE ASSESSMENT MODE';
    }
    if (toggleBtn) toggleBtn.textContent = 'Load Simulated Demo';
    if (banner) {
      banner.className = 'alert alert-info';
      banner.innerHTML = `<i data-lucide="radio" aria-hidden="true"></i><div><strong>LIVE MODE ACTIVE:</strong> Only real uploaded imagery, verified EXIF/UAV coordinates, and live backend API results are displayed. No simulated data is shown.</div>`;
    }
  }
  if (window.lucide) window.lucide.createIcons();
}

async function refreshSystemHealth() {
  try {
    const health = await apiClient.getHealth();
    appState.systemHealth = health.integrations;

    const gEl = document.getElementById('status-gemini');
    const yEl = document.getElementById('status-yolo');
    const sEl = document.getElementById('status-supabase');

    if (gEl) {
      gEl.innerHTML = health.integrations.gemini.configured
        ? `<span class="dot dot-green"></span> Ready (${health.integrations.gemini.model})`
        : `<span class="dot dot-red"></span> Key Missing`;
    }
    if (yEl) {
      yEl.innerHTML = health.integrations.yolo.reachable
        ? `<span class="dot dot-green"></span> Online`
        : `<span class="dot dot-amber"></span> Offline`;
    }
    if (sEl) {
      sEl.innerHTML = health.integrations.supabase.connected
        ? `<span class="dot dot-green"></span> Connected`
        : health.integrations.supabase.configured
          ? `<span class="dot dot-red"></span> Error`
          : `<span class="dot dot-amber"></span> Not Set`;
    }
  } catch {
    // Graceful when offline
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (window.lucide) window.lucide.createIcons();

  // Sidebar navigation
  document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.querySelectorAll('[data-nav-jump]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.navJump));
  });

  document.getElementById('btn-quick-upload')?.addEventListener('click', () => switchView('upload'));
  document.getElementById('btn-refresh-health')?.addEventListener('click', refreshSystemHealth);

  document.getElementById('btn-toggle-demo')?.addEventListener('click', () => {
    switchMode(!appState.isDemoMode);
  });

  // Mobile menu drawer
  const mobileBtn = document.getElementById('mobile-menu-toggle');
  const sidebar = document.getElementById('sidebar');
  mobileBtn?.addEventListener('click', () => {
    const open = sidebar?.classList.toggle('open');
    mobileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  initUploadView();
  initAnalysisView();
  initAgentsView();
  initMapView();
  initPlannerView();
  initReportsView();

  subscribeState(() => {
    updateModeBanner();
    switchView(appState.currentView);
  });

  updateModeBanner();
  renderDashboard();
  refreshSystemHealth();
});
