/**
 * RESQ AI — Central Frontend State & Clearly Labelled SIMULATED Flood Demo Scenario
 */

export function createSimulatedDemoData() {
  const demoIncidentId = 'DEMO-FLOOD-2026-001';
  const nowIso = new Date().toISOString();

  return {
    incident: {
      id: demoIncidentId,
      title: '[SIMULATED] Kuttanad Canal & Riverside Flood Survey',
      disasterType: 'flood',
      status: 'simulated',
      severity: 'critical',
      locationName: 'Kuttanad Sector 4, Alappuzha, Kerala',
      locationSource: 'uav_telemetry',
      latitude: 9.4981,
      longitude: 76.3388,
      affectedPopulationEstimate: 850,
      incidentTime: nowIso,
      isSimulated: true
    },
    media: {
      beforeImageUrl: '/assets/demo-flood-before.svg',
      afterImageUrl: '/assets/demo-flood-after.svg',
      imageDimensions: { width: 960, height: 540 },
      uavMetadata: {
        latitude: 9.4981,
        longitude: 76.3388,
        altitudeMeters: 120,
        horizontalFovDeg: 78,
        cameraPitchDeg: -90,
        yawDeg: 0
      }
    },
    detections: [
      {
        id: 'sim-det-1',
        incidentId: demoIncidentId,
        objectClass: 'person',
        confidence: 0.91,
        bbox: { x: 136, y: 224, width: 16, height: 16, unit: 'px' },
        latitude: 9.4983,
        longitude: 76.3382,
        coordinateVerified: true,
        coordinateMethod: 'simulated_uav_projection',
        damageStatus: 'unknown',
        modelSource: 'SIMULATED_SAMPLE',
        isSimulated: true,
        detectedAt: nowIso
      },
      {
        id: 'sim-det-2',
        incidentId: demoIncidentId,
        objectClass: 'person',
        confidence: 0.88,
        bbox: { x: 162, y: 228, width: 16, height: 16, unit: 'px' },
        latitude: 9.49829,
        longitude: 76.33828,
        coordinateVerified: true,
        coordinateMethod: 'simulated_uav_projection',
        damageStatus: 'unknown',
        modelSource: 'SIMULATED_SAMPLE',
        isSimulated: true,
        detectedAt: nowIso
      },
      {
        id: 'sim-det-3',
        incidentId: demoIncidentId,
        objectClass: 'person',
        confidence: 0.84,
        bbox: { x: 478, y: 384, width: 16, height: 16, unit: 'px' },
        latitude: 9.4979,
        longitude: 76.33885,
        coordinateVerified: true,
        coordinateMethod: 'simulated_uav_projection',
        damageStatus: 'unknown',
        modelSource: 'SIMULATED_SAMPLE',
        isSimulated: true,
        detectedAt: nowIso
      },
      {
        id: 'sim-det-4',
        incidentId: demoIncidentId,
        objectClass: 'car',
        confidence: 0.94,
        bbox: { x: 245, y: 296, width: 46, height: 22, unit: 'px' },
        latitude: 9.49805,
        longitude: 76.33845,
        coordinateVerified: true,
        coordinateMethod: 'simulated_uav_projection',
        damageStatus: 'moderate',
        modelSource: 'SIMULATED_SAMPLE',
        isSimulated: true,
        detectedAt: nowIso
      },
      {
        id: 'sim-det-5',
        incidentId: demoIncidentId,
        objectClass: 'bus',
        confidence: 0.89,
        bbox: { x: 588, y: 298, width: 68, height: 26, unit: 'px' },
        latitude: 9.49804,
        longitude: 76.33908,
        coordinateVerified: true,
        coordinateMethod: 'simulated_uav_projection',
        damageStatus: 'moderate',
        modelSource: 'SIMULATED_SAMPLE',
        isSimulated: true,
        detectedAt: nowIso
      },
      {
        id: 'sim-det-6',
        incidentId: demoIncidentId,
        objectClass: 'truck',
        confidence: 0.86,
        bbox: { x: 735, y: 396, width: 64, height: 28, unit: 'px' },
        latitude: 9.49782,
        longitude: 76.33935,
        coordinateVerified: true,
        coordinateMethod: 'simulated_uav_projection',
        damageStatus: 'no_visible_damage',
        modelSource: 'SIMULATED_SAMPLE',
        isSimulated: true,
        detectedAt: nowIso
      }
    ],
    geminiAnalysis: {
      detectedDisasterType: 'flood',
      disasterSummary:
        '[SIMULATED] Extensive riverine overflow inundating primary east-west arterial road and surrounding residential structures. Two individuals appear stranded on an elevated rooftop near the western canal bank, with vehicles partially submerged.',
      floodwaterDetected: true,
      detectedVisualElements: ['floodwater', 'buildings', 'roads', 'bridge_approach', 'vehicles', 'people'],
      damageObservations: [
        'Primary east-west road segment appears submerged under standing floodwater.',
        'Bridge southern approach shows visible surface scouring/erosion.',
        'Three western residential blocks surrounded by floodwater.'
      ],
      damageLevel: 'severe',
      severity: 'critical',
      confidence: 0.87,
      warnings: [
        'SIMULATED SAMPLE OUTPUT: Do not treat demonstration figures as live disaster telemetry.',
        'Visual inspection alone cannot conclusively establish structural safety; on-site engineering inspection is required.'
      ],
      missingInformation: [
        'Ground-truth floodwater depth measurements',
        'Verified structural engineering inspection of bridge piers'
      ],
      recommendedImmediateChecks: [
        'Verify passability of north-south bridge before routing heavy ambulances',
        'Confirm rooftop stranded individuals via ground/boat scout'
      ]
    },
    facilities: [
      {
        id: 'fac-hosp-1',
        name: 'General Hospital Alappuzha',
        facilityType: 'hospital',
        latitude: 9.4931,
        longitude: 76.3264,
        capacity: 320
      },
      {
        id: 'fac-shelt-1',
        name: 'SDV School Relief Shelter',
        facilityType: 'shelter',
        latitude: 9.5015,
        longitude: 76.3335,
        capacity: 450
      },
      {
        id: 'fac-road-1',
        name: 'Kuttanad Canal East-West Road',
        facilityType: 'road_segment',
        latitude: 9.4981,
        longitude: 76.3388,
        roadCondition: 'flooded'
      }
    ],
    riskZones: [
      {
        zoneName: 'Kuttanad Sector 4 (Western Canal Bank)',
        riskScore: 87,
        riskLevel: 'critical',
        latitude: 9.4981,
        longitude: 76.3388,
        accessibilityStatus: 'flooded',
        scoreExplanation: [
          { factor: 'Visible Damage Level', value: 'severe', points: 42 },
          { factor: 'Active Floodwater Observed', value: true, points: 18 },
          { factor: 'Human Exposure', value: '3 detected, ~850 area estimate', points: 20 },
          { factor: 'Road Accessibility Status', value: 'flooded', points: 15 }
        ],
        isSimulated: true
      },
      {
        zoneName: 'Southern Bridge Approach',
        riskScore: 68,
        riskLevel: 'high',
        latitude: 9.4995,
        longitude: 76.3386,
        accessibilityStatus: 'unverified',
        scoreExplanation: [
          { factor: 'Visible Damage Level', value: 'moderate', points: 28 },
          { factor: 'Active Floodwater Observed', value: true, points: 18 },
          { factor: 'Road Accessibility Status', value: 'unverified', points: 22 }
        ],
        isSimulated: true
      }
    ],
    floodPolygon: {
      type: 'Feature',
      properties: { name: '[SIMULATED] Estimated Flood Inundation Zone', isSimulated: true },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [76.3365, 9.4995],
            [76.3412, 9.4994],
            [76.3414, 9.4968],
            [76.3363, 9.4969],
            [76.3365, 9.4995]
          ]
        ]
      }
    },
    suggestedRoute: {
      type: 'Feature',
      properties: { name: 'Suggested Boat/Staging Approach (Road Condition Unverified)', roadVerified: false },
      geometry: {
        type: 'LineString',
        coordinates: [
          [76.3335, 9.5015],
          [76.3368, 9.4995],
          [76.3382, 9.4983]
        ]
      }
    },
    resources: [
      { id: 'res-amb', resourceType: 'ambulance', unitName: 'Ambulances', quantityAvailable: 6, quantityAllocated: 0 },
      { id: 'res-team', resourceType: 'rescue_team', unitName: 'Swift Water Rescue Teams', quantityAvailable: 4, quantityAllocated: 0 },
      { id: 'res-boat', resourceType: 'rescue_boat', unitName: 'Inflatable Rescue Boats', quantityAvailable: 5, quantityAllocated: 0 },
      { id: 'res-food', resourceType: 'food_supply', unitName: 'Food & Water Packs', quantityAvailable: 350, quantityAllocated: 0 },
      { id: 'res-med', resourceType: 'medical_kit', unitName: 'Trauma & Medical Kits', quantityAvailable: 45, quantityAllocated: 0 },
      { id: 'res-shelt', resourceType: 'emergency_shelter', unitName: 'Emergency Shelters Open', quantityAvailable: 2, quantityAllocated: 0 }
    ],
    responsePlan: {
      id: 'sim-plan-1',
      approvalStatus: 'pending_review',
      reviewerNotes: '',
      recommendations: [
        {
          priorityRank: 1,
          targetLocation: 'Kuttanad Sector 4 (Western Canal Bank)',
          riskScore: 87,
          riskLevel: 'critical',
          recommendedResources: [
            { resourceType: 'rescue_boat', suggestedQuantity: 2, reason: 'Floodwater blocks ground vehicle access to stranded rooftop persons.' },
            { resourceType: 'rescue_team', suggestedQuantity: 2, reason: 'Critical risk score (87/100) with trapped individuals.' },
            { resourceType: 'ambulance', suggestedQuantity: 2, reason: 'Stage at elevated SDV School Shelter perimeter for triage.' }
          ],
          nearestHospital: 'General Hospital Alappuzha (1.47 km)',
          nearestShelter: 'SDV School Relief Shelter (0.69 km)',
          roadConditionVerified: false,
          roadWarning: 'UNVERIFIED ROAD CONDITION: East-West Canal Road appears flooded; boat deployment recommended until bridge safety is verified.'
        }
      ]
    },
    timeline: [
      { time: nowIso, severity: 'critical', title: '[SIMULATED] Critical flood risk detected in Kuttanad Sector 4 (Score: 87/100)' },
      { time: nowIso, severity: 'high', title: '[SIMULATED] 3 people & 3 vehicles identified in sample UAV frame' },
      { time: nowIso, severity: 'medium', title: '[SIMULATED] Response plan generated — awaiting human commander approval' }
    ]
  };
}

const demo = createSimulatedDemoData();

export const appState = {
  isDemoMode: true,
  currentView: 'dashboard',
  systemHealth: {
    gemini: { configured: false, model: 'gemini-3-flash-preview' },
    yolo: { configured: false, reachable: false },
    supabase: { configured: false, connected: false }
  },
  activeIncident: demo.incident,
  incidents: [demo.incident],
  uploadedMedia: {
    afterFile: null,
    afterDataUrl: demo.media.afterImageUrl,
    afterMime: 'image/svg+xml',
    beforeFile: null,
    beforeDataUrl: demo.media.beforeImageUrl,
    beforeMime: 'image/svg+xml',
    imageDimensions: demo.media.imageDimensions,
    uavMetadata: demo.media.uavMetadata
  },
  uploadHistory: [
    {
      fileName: 'demo-flood-after.svg',
      incidentName: demo.incident.title,
      mediaType: 'image',
      locationSource: 'SIMULATED UAV Telemetry',
      status: 'simulated_ready',
      timestamp: demo.incident.incidentTime
    }
  ],
  detections: demo.detections,
  yoloMeta: {
    available: false,
    modelSource: 'SIMULATED_SAMPLE',
    limitation: 'Showing clearly labelled SIMULATED sample detections. Upload an image and start the Python YOLO server for live detection.'
  },
  geminiAnalysis: demo.geminiAnalysis,
  analysisError: null,
  agentPipelineResult: null,
  facilities: demo.facilities,
  riskZones: demo.riskZones,
  floodPolygon: demo.floodPolygon,
  suggestedRoute: demo.suggestedRoute,
  resources: demo.resources,
  responsePlan: demo.responsePlan,
  timeline: demo.timeline,
  listeners: new Set()
};

export function subscribeState(fn) {
  appState.listeners.add(fn);
  return () => appState.listeners.delete(fn);
}

export function notifyStateChange(topic = 'all') {
  for (const fn of appState.listeners) {
    try {
      fn(appState, topic);
    } catch (err) {
      console.error('State subscriber error:', err);
    }
  }
}

export function switchMode(useDemoMode) {
  appState.isDemoMode = Boolean(useDemoMode);
  if (appState.isDemoMode) {
    const fresh = createSimulatedDemoData();
    appState.activeIncident = fresh.incident;
    appState.incidents = [fresh.incident];
    appState.uploadedMedia.afterDataUrl = fresh.media.afterImageUrl;
    appState.uploadedMedia.beforeDataUrl = fresh.media.beforeImageUrl;
    appState.uploadedMedia.imageDimensions = fresh.media.imageDimensions;
    appState.uploadedMedia.uavMetadata = fresh.media.uavMetadata;
    appState.detections = fresh.detections;
    appState.yoloMeta = {
      available: false,
      modelSource: 'SIMULATED_SAMPLE',
      limitation: 'Showing clearly labelled SIMULATED sample detections.'
    };
    appState.geminiAnalysis = fresh.geminiAnalysis;
    appState.analysisError = null;
    appState.riskZones = fresh.riskZones;
    appState.floodPolygon = fresh.floodPolygon;
    appState.suggestedRoute = fresh.suggestedRoute;
    appState.responsePlan = fresh.responsePlan;
    appState.timeline = fresh.timeline;
  } else {
    appState.activeIncident = null;
    appState.incidents = [];
    appState.uploadedMedia.afterFile = null;
    appState.uploadedMedia.afterDataUrl = null;
    appState.uploadedMedia.beforeFile = null;
    appState.uploadedMedia.beforeDataUrl = null;
    appState.uploadedMedia.uavMetadata = null;
    appState.detections = [];
    appState.yoloMeta = { available: false, modelSource: 'idle', limitation: 'Upload an image to run live detection.' };
    appState.geminiAnalysis = null;
    appState.analysisError = null;
    appState.agentPipelineResult = null;
    appState.riskZones = [];
    appState.floodPolygon = null;
    appState.suggestedRoute = null;
    appState.responsePlan = { id: 'live-pending', approvalStatus: 'pending_review', reviewerNotes: '', recommendations: [] };
    appState.timeline = [
      { time: new Date().toISOString(), severity: 'info', title: 'Switched to Live Mode — ready for real incident upload.' }
    ];
  }
  notifyStateChange('mode');
}
