/**
 * RESQ AI — Page 2: Disaster Upload & Geolocation Controller
 */

import { appState, notifyStateChange } from './state.js';
import { apiClient } from './api-client.js';
import {
  announce,
  escapeHtml,
  extractExifGpsFromFile,
  fileToBase64,
  formatTimestamp,
  getImageDimensions
} from './utils.js';

let pickerMap = null;
let pickerMarker = null;

const ALLOWED_IMAGE = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/tiff']);
const ALLOWED_VIDEO = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

export function initUploadView() {
  const dropzone = document.getElementById('upload-dropzone');
  const afterInput = document.getElementById('input-after-file');
  const beforeInput = document.getElementById('input-before-file');
  const form = document.getElementById('incident-upload-form');
  const btnAgents = document.getElementById('btn-run-full-agents');

  if (!dropzone || !afterInput || !form) return;

  dropzone.addEventListener('click', () => afterInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      afterInput.click();
    }
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-over');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('drag-over');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    if (e.dataTransfer?.files?.[0]) {
      handleAfterFileSelected(e.dataTransfer.files[0]);
    }
  });

  afterInput.addEventListener('change', () => {
    if (afterInput.files?.[0]) {
      handleAfterFileSelected(afterInput.files[0]);
    }
  });

  beforeInput?.addEventListener('change', async () => {
    const file = beforeInput.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE.has(file.type.toLowerCase()) || file.size > 10 * 1024 * 1024) {
      setFeedback('error', 'Before-disaster reference must be a JPEG/PNG/WebP image under 10 MB.');
      beforeInput.value = '';
      return;
    }
    const b64 = await fileToBase64(file);
    appState.uploadedMedia.beforeFile = file;
    appState.uploadedMedia.beforeDataUrl = b64;
    appState.uploadedMedia.beforeMime = file.type;
    setFeedback('info', `Before-disaster reference "${file.name}" attached for comparison.`);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await submitUploadAndAnalyze({ runFullAgents: false });
  });

  btnAgents?.addEventListener('click', async () => {
    await submitUploadAndAnalyze({ runFullAgents: true });
  });

  renderUploadHistory();
}

export function initLocationPickerMap() {
  const el = document.getElementById('upload-location-picker');
  if (!el || typeof window.maplibregl === 'undefined') return;

  if (!pickerMap) {
    pickerMap = new window.maplibregl.Map({
      container: el,
      style: {
        version: 8,
        sources: {
          osmDark: {
            type: 'raster',
            tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
            tileSize: 256
          }
        },
        layers: [{ id: 'osm-dark', type: 'raster', source: 'osmDark' }]
      },
      center: [76.3388, 9.4981],
      zoom: 5
    });

    pickerMap.on('click', (e) => {
      const lat = Number(e.lngLat.lat.toFixed(6));
      const lon = Number(e.lngLat.lng.toFixed(6));
      document.getElementById('field-latitude').value = lat;
      document.getElementById('field-longitude').value = lon;
      setLocationPickerPin(lat, lon);
      updateGpsStatus(
        'info',
        `Manual incident coordinates selected on map: ${lat}, ${lon}. Note: this locates the incident area, not individual objects.`
      );
    });
  } else {
    pickerMap.resize();
  }
}

function setLocationPickerPin(lat, lon) {
  if (!pickerMap) return;
  if (pickerMarker) pickerMarker.remove();
  pickerMarker = new window.maplibregl.Marker({ color: '#38bdf8' }).setLngLat([lon, lat]).addTo(pickerMap);
  pickerMap.flyTo({ center: [lon, lat], zoom: 13 });
}

async function handleAfterFileSelected(file) {
  const mime = file.type.toLowerCase();
  const isImage = ALLOWED_IMAGE.has(mime);
  const isVideo = ALLOWED_VIDEO.has(mime);

  if (!isImage && !isVideo) {
    setFeedback('error', `Unsupported file type "${file.type || file.name}". Upload JPEG, PNG, WebP, TIFF, MP4, WebM, or MOV.`);
    return;
  }

  if (isImage && file.size > 10 * 1024 * 1024) {
    setFeedback('error', 'Image exceeds 10 MB maximum upload limit.');
    return;
  }

  if (isVideo && file.size > 50 * 1024 * 1024) {
    setFeedback('error', 'Video exceeds 50 MB maximum upload limit.');
    return;
  }

  setProgress(25, 'Reading media & checking EXIF metadata...');
  const previewStage = document.getElementById('upload-preview-stage');

  if (isVideo) {
    const objectUrl = URL.createObjectURL(file);
    appState.uploadedMedia.afterFile = file;
    appState.uploadedMedia.afterDataUrl = null;
    appState.uploadedMedia.afterMime = mime;
    previewStage.innerHTML = `<video src="${objectUrl}" controls aria-label="Uploaded disaster video preview"></video>`;
    updateGpsStatus('warning', 'Video files do not provide JPEG EXIF GPS tags. Please enter the incident location or pick coordinates on the map.');
    setFeedback('info', `Video "${file.name}" (${(file.size / (1024 * 1024)).toFixed(2)} MB) validated. Note: browser video frame capture or server worker is required for frame-by-frame AI.`);
    setProgress(100, 'Video ready');
    return;
  }

  const dataUrl = await fileToBase64(file);
  const dims = await getImageDimensions(dataUrl);
  appState.uploadedMedia.afterFile = file;
  appState.uploadedMedia.afterDataUrl = dataUrl;
  appState.uploadedMedia.afterMime = mime;
  appState.uploadedMedia.imageDimensions = dims;

  previewStage.innerHTML = `<img src="${dataUrl}" alt="Uploaded disaster media preview" />`;

  const exifGps = await extractExifGpsFromFile(file);
  if (exifGps) {
    document.getElementById('field-latitude').value = exifGps.latitude;
    document.getElementById('field-longitude').value = exifGps.longitude;
    setLocationPickerPin(exifGps.latitude, exifGps.longitude);
    updateGpsStatus(
      'success',
      `EXIF GPS found in image: ${exifGps.latitude}, ${exifGps.longitude}. Individual object locations still require UAV altitude, pitch, and FOV.`
    );
  } else {
    updateGpsStatus(
      'warning',
      'No EXIF GPS metadata found in this image (common for web/downloaded images). Please enter the city/location name and optionally click the map.'
    );
  }

  setFeedback('success', `Image "${file.name}" loaded (${dims ? `${dims.width}×${dims.height} px` : 'size unknown'}).`);
  setProgress(100, 'Ready to analyze');
  announce(`Loaded ${file.name} for disaster analysis`);
}

async function submitUploadAndAnalyze({ runFullAgents }) {
  const title = document.getElementById('field-incident-name').value.trim();
  const disasterType = document.getElementById('field-disaster-type').value;
  const incidentTime = document.getElementById('field-incident-time').value || new Date().toISOString();
  const locationName = document.getElementById('field-location-name').value.trim();
  const latVal = document.getElementById('field-latitude').value.trim();
  const lonVal = document.getElementById('field-longitude').value.trim();

  if (title.length < 3) {
    setFeedback('error', 'Please enter an Incident Name (at least 3 characters).');
    return;
  }
  if (locationName.length < 2) {
    setFeedback('error', 'Please enter an Incident Location / City name.');
    return;
  }
  if (!appState.uploadedMedia.afterDataUrl && !appState.uploadedMedia.afterFile) {
    setFeedback('error', 'Please upload an after-disaster image first.');
    return;
  }

  const alt = document.getElementById('field-uav-altitude').value;
  const fov = document.getElementById('field-uav-fov').value;
  const pitch = document.getElementById('field-uav-pitch').value;
  const yaw = document.getElementById('field-uav-yaw').value;

  const latitude = latVal !== '' ? Number(latVal) : null;
  const longitude = lonVal !== '' ? Number(lonVal) : null;

  const uavMetadata =
    latitude !== null && longitude !== null && alt && fov
      ? {
          latitude,
          longitude,
          altitudeMeters: Number(alt),
          horizontalFovDeg: Number(fov),
          cameraPitchDeg: pitch !== '' ? Number(pitch) : -90,
          yawDeg: yaw !== '' ? Number(yaw) : 0
        }
      : null;

  appState.isDemoMode = false;
  setProgress(35, 'Validating & creating incident record...');

  try {
    const incidentRes = await apiClient.createIncident({
      title,
      disasterType,
      locationName,
      latitude,
      longitude,
      locationSource: uavMetadata ? 'uav_telemetry' : latitude !== null ? 'manual_map' : 'unknown',
      incidentTime
    });

    const createdIncident = {
      id: incidentRes.incident.id,
      title,
      disasterType,
      locationName,
      latitude,
      longitude,
      locationSource: incidentRes.incident.location_source,
      severity: 'unknown',
      incidentTime,
      isSimulated: false
    };

    appState.activeIncident = createdIncident;
    appState.incidents = [createdIncident, ...appState.incidents.filter((i) => !i.isSimulated)];
    appState.uploadedMedia.uavMetadata = uavMetadata;

    if (appState.uploadedMedia.afterFile && appState.uploadedMedia.afterDataUrl) {
      setProgress(55, 'Uploading media metadata...');
      await apiClient.uploadMedia({
        incidentId: createdIncident.id,
        fileName: appState.uploadedMedia.afterFile.name,
        mimeType: appState.uploadedMedia.afterMime,
        fileSizeBytes: appState.uploadedMedia.afterFile.size,
        exifLatitude: latitude,
        exifLongitude: longitude,
        uavMetadata,
        dataBase64: appState.uploadedMedia.afterDataUrl
      });
    }

    appState.uploadHistory.unshift({
      fileName: appState.uploadedMedia.afterFile?.name || 'uploaded-image',
      incidentName: title,
      mediaType: 'image',
      locationSource: latitude !== null ? `${latitude}, ${longitude}` : 'City text only (no GPS)',
      status: 'analyzing',
      timestamp: new Date().toISOString()
    });
    renderUploadHistory();

    if (runFullAgents) {
      setProgress(75, 'Running 5-Agent Orchestrator (Vision -> Damage -> Geo -> Risk -> Response)...');
      const agentRes = await apiClient.runAgents({
        incident: createdIncident,
        media: {
          afterImageBase64: appState.uploadedMedia.afterDataUrl,
          afterImageMime: appState.uploadedMedia.afterMime,
          beforeImageBase64: appState.uploadedMedia.beforeDataUrl,
          beforeImageMime: appState.uploadedMedia.beforeMime,
          imageDimensions: appState.uploadedMedia.imageDimensions,
          uavMetadata
        },
        facilities: appState.facilities,
        resources: appState.resources
      });

      appState.agentPipelineResult = agentRes;
      appState.detections = agentRes.agents.geospatial.georeferencedDetections || [];
      appState.yoloMeta = {
        available: agentRes.agents.vision.status === 'completed',
        modelSource: agentRes.agents.vision.modelSource,
        limitation: agentRes.agents.vision.limitation
      };
      appState.geminiAnalysis = agentRes.agents.damage.assessment;
      appState.analysisError = agentRes.agents.damage.error || null;
      appState.riskZones = agentRes.agents.risk.prioritizedZones || [];
      appState.responsePlan = {
        id: `plan-${Date.now()}`,
        approvalStatus: 'pending_review',
        reviewerNotes: '',
        recommendations: agentRes.agents.response.recommendations || []
      };
      createdIncident.severity = agentRes.agents.damage.assessment?.severity || 'unknown';
      appState.uploadHistory[0].status = 'completed';
      setProgress(100, '5-Agent pipeline complete');
      notifyStateChange('analysis');
      document.querySelector('.nav-btn[data-view="agents"]')?.click();
    } else {
      setProgress(75, 'Running Gemini multimodal & YOLO object detection...');
      const analysisRes = await apiClient.analyzeMedia({
        incidentId: createdIncident.id,
        incidentName: title,
        disasterType,
        locationName,
        afterImageBase64: appState.uploadedMedia.afterDataUrl,
        afterImageMime: appState.uploadedMedia.afterMime,
        beforeImageBase64: appState.uploadedMedia.beforeDataUrl,
        beforeImageMime: appState.uploadedMedia.beforeMime,
        uavMetadata
      });

      appState.detections = analysisRes.yolo?.detections || [];
      appState.yoloMeta = analysisRes.yolo || { available: false, modelSource: 'unavailable' };
      appState.geminiAnalysis = analysisRes.gemini?.analysis || null;
      appState.analysisError = null;
      createdIncident.severity = appState.geminiAnalysis?.severity || 'unknown';
      appState.uploadHistory[0].status = 'completed';
      setProgress(100, 'AI Analysis complete');
      notifyStateChange('analysis');
      document.querySelector('.nav-btn[data-view="analysis"]')?.click();
    }
  } catch (err) {
    setProgress(0, 'Analysis failed');
    appState.analysisError = err.message;
    if (err.payload?.yolo) {
      appState.detections = err.payload.yolo.detections || [];
      appState.yoloMeta = err.payload.yolo;
    }
    setFeedback('error', `Backend analysis error: ${err.message}`);
    notifyStateChange('analysis');
  }
}

export function renderUploadHistory() {
  const tbody = document.getElementById('upload-history-tbody');
  if (!tbody) return;

  tbody.innerHTML = appState.uploadHistory
    .map(
      (item) => `
      <tr>
        <td><code>${escapeHtml(item.fileName)}</code></td>
        <td>${escapeHtml(item.incidentName)}</td>
        <td>${escapeHtml(item.mediaType)}</td>
        <td>${escapeHtml(item.locationSource)}</td>
        <td><span class="badge ${item.status === 'completed' ? 'badge-safe' : item.status === 'simulated_ready' ? 'badge-simulated' : 'badge-info'}">${escapeHtml(item.status)}</span></td>
        <td>${escapeHtml(formatTimestamp(item.timestamp))}</td>
      </tr>`
    )
    .join('');
}

function setFeedback(type, msg) {
  const box = document.getElementById('upload-feedback');
  if (!box) return;
  const cls = type === 'error' ? 'alert-danger' : type === 'success' ? 'alert-success' : 'alert-info';
  box.innerHTML = `<div class="alert ${cls}" role="alert">${escapeHtml(msg)}</div>`;
}

function updateGpsStatus(type, msg) {
  const box = document.getElementById('gps-status-box');
  if (!box) return;
  const cls = type === 'warning' ? 'alert-warning' : type === 'success' ? 'alert-success' : 'alert-info';
  box.className = `alert ${cls}`;
  box.innerHTML = `<i data-lucide="info" aria-hidden="true"></i><span>${escapeHtml(msg)}</span>`;
  if (window.lucide) window.lucide.createIcons();
}

function setProgress(pct, label) {
  const fill = document.getElementById('upload-progress-fill');
  const pctEl = document.getElementById('upload-progress-pct');
  const labelEl = document.getElementById('upload-progress-label');
  const bar = document.getElementById('upload-progress-bar');
  if (fill) fill.style.width = `${pct}%`;
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (labelEl) labelEl.textContent = label;
  if (bar) bar.setAttribute('aria-valuenow', String(pct));
}
