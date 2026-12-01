/**
 * RESQ AI — Central 5-Agent Orchestrator
 * Pipeline:
 * Uploaded Media -> Vision Agent -> Damage Assessment Agent -> Geospatial Agent
 * -> Risk Prioritisation Agent -> Emergency Response Agent -> Final Intelligence Report
 *
 * Uses structured JSON between agents and records full execution logs,
 * timestamps, durations, and honest errors/limitations.
 */

import crypto from 'node:crypto';
import { classifyRiskLevel, validateCoordinates } from './validation.js';
import { estimateObjectCoordinates, findNearbyFacilities } from './geospatial.js';
import { runYoloObjectDetection } from './yolo.js';
import { analyzeDisasterWithGemini, generateEmergencyReasoningWithGemini, getGeminiConfigStatus } from './gemini.js';

export const PROTOTYPE_RISK_SCALE = {
  critical: { min: 80, max: 100, label: 'Critical (80–100)' },
  high: { min: 60, max: 79, label: 'High (60–79)' },
  medium: { min: 30, max: 59, label: 'Medium (30–59)' },
  low: { min: 0, max: 29, label: 'Low (0–29)' },
  disclaimer: 'Prototype scoring thresholds for hackathon demonstration only; NOT official disaster-management standards.'
};

function createLogEntry(runId, agentName, status, inputSummary, outputPayload, durationMs, errorMessage = null) {
  return {
    runId,
    agentName,
    status,
    timestamp: new Date().toISOString(),
    durationMs,
    inputSummary,
    outputPayload,
    errorMessage
  };
}

/**
 * Computes an explainable prototype risk score (0-100) from verified assessment factors.
 */
export function computeExplainableRiskScore({
  damageLevel = 'unknown',
  floodwaterDetected = false,
  peopleDetectedCount = 0,
  affectedPopulationEstimate = 0,
  roadAccessibility = 'unverified',
  nearbyHospitalCount = 0
}) {
  const factors = [];
  let score = 0;

  const damageWeights = {
    severe: 42,
    moderate: 28,
    possible: 16,
    unknown: 12,
    no_visible_damage: 4
  };
  const dmgPts = damageWeights[damageLevel] ?? 12;
  score += dmgPts;
  factors.push({ factor: 'Visible Damage Level', value: damageLevel, points: dmgPts });

  if (floodwaterDetected) {
    score += 18;
    factors.push({ factor: 'Active Floodwater Observed', value: true, points: 18 });
  }

  const peoplePts = Math.min(20, peopleDetectedCount * 5 + Math.round(Math.min(1000, affectedPopulationEstimate) / 100));
  if (peoplePts > 0) {
    score += peoplePts;
    factors.push({
      factor: 'Human Exposure (Detected People / Estimated Population)',
      value: `${peopleDetectedCount} detected, ~${affectedPopulationEstimate} area estimate`,
      points: peoplePts
    });
  }

  const accessWeights = {
    flooded: 15,
    damaged: 15,
    partially_blocked: 10,
    unverified: 8,
    passable: 0
  };
  const accessPts = accessWeights[roadAccessibility] ?? 8;
  score += accessPts;
  factors.push({ factor: 'Road Accessibility Status', value: roadAccessibility, points: accessPts });

  const facilityPts = nearbyHospitalCount === 0 ? 5 : 0;
  if (facilityPts > 0) {
    score += facilityPts;
    factors.push({ factor: 'Limited Nearby Medical Coverage', value: `${nearbyHospitalCount} hospitals in range`, points: facilityPts });
  }

  const bounded = Math.max(0, Math.min(100, Math.round(score)));
  return {
    riskScore: bounded,
    riskLevel: classifyRiskLevel(bounded),
    factors,
    scaleNote: PROTOTYPE_RISK_SCALE.disclaimer
  };
}

/**
 * Executes the 5-agent disaster assessment pipeline sequentially using structured JSON.
 */
export async function runAgentPipeline(input, deps = {}) {
  const runId = crypto.randomUUID();
  const pipelineStart = Date.now();
  const logs = [];

  const yoloRunner = deps.runYoloObjectDetection || runYoloObjectDetection;
  const geminiAnalyzer = deps.analyzeDisasterWithGemini || analyzeDisasterWithGemini;
  const geminiReasoner = deps.generateEmergencyReasoningWithGemini || generateEmergencyReasoningWithGemini;
  const geminiStatus = deps.geminiStatus || getGeminiConfigStatus();

  const incident = input.incident || {};
  const media = input.media || {};
  const facilities = Array.isArray(input.facilities) ? input.facilities : [];
  const availableResources = Array.isArray(input.resources) ? input.resources : [];

  // ---------------------------------------------------------------------------
  // AGENT 1: VISION AGENT
  // ---------------------------------------------------------------------------
  const a1Start = Date.now();
  let visionOutput;
  if (Array.isArray(input.precomputedDetections) && input.precomputedDetections.length > 0 && !media.afterImageBase64) {
    visionOutput = {
      available: Boolean(input.yoloAvailable),
      modelSource: input.visionModelSource || 'precomputed',
      detections: input.precomputedDetections,
      imageDimensions: media.imageDimensions || null,
      limitation: input.visionLimitation || 'Using previously extracted detections.'
    };
  } else if (media.afterImageBase64) {
    visionOutput = await yoloRunner({
      imageBase64: media.afterImageBase64,
      mimeType: media.afterImageMime || 'image/jpeg'
    });
  } else {
    visionOutput = {
      available: false,
      modelSource: 'no_image_supplied',
      detections: [],
      imageDimensions: null,
      limitation: 'No raster image provided to Vision Agent.'
    };
  }

  const classCounts = visionOutput.detections.reduce((acc, d) => {
    const cls = d.objectClass || 'unknown';
    acc[cls] = (acc[cls] || 0) + 1;
    return acc;
  }, {});

  const agent1Result = {
    agent: 'Vision Agent',
    status: visionOutput.available ? 'completed' : 'partial',
    modelSource: visionOutput.modelSource,
    totalDetections: visionOutput.detections.length,
    classCounts,
    detections: visionOutput.detections,
    limitation: visionOutput.limitation
  };

  logs.push(
    createLogEntry(
      runId,
      'vision_agent',
      agent1Result.status,
      { hasImage: Boolean(media.afterImageBase64) },
      { totalDetections: agent1Result.totalDetections, classCounts, modelSource: agent1Result.modelSource },
      Date.now() - a1Start,
      visionOutput.available ? null : visionOutput.limitation
    )
  );

  // ---------------------------------------------------------------------------
  // AGENT 2: DAMAGE ASSESSMENT AGENT
  // ---------------------------------------------------------------------------
  const a2Start = Date.now();
  let agent2Result;
  if (input.precomputedGeminiAnalysis) {
    agent2Result = {
      agent: 'Damage Assessment Agent',
      status: 'completed',
      source: input.precomputedModel || 'provided_analysis',
      assessment: input.precomputedGeminiAnalysis,
      beforeAfterCompared: Boolean(media.beforeImageBase64)
    };
    logs.push(
      createLogEntry(
        runId,
        'damage_assessment_agent',
        'completed',
        { reusedAnalysis: true },
        { damageLevel: agent2Result.assessment.damageLevel, severity: agent2Result.assessment.severity },
        Date.now() - a2Start
      )
    );
  } else if (media.afterImageBase64 && geminiStatus.configured) {
    try {
      const geminiRes = await geminiAnalyzer({
        incidentName: incident.title,
        disasterType: incident.disasterType || 'auto',
        locationName: incident.locationName,
        afterImageBase64: media.afterImageBase64,
        afterImageMime: media.afterImageMime || 'image/jpeg',
        beforeImageBase64: media.beforeImageBase64 || null,
        beforeImageMime: media.beforeImageMime || 'image/jpeg',
        uavMetadata: media.uavMetadata || null,
        yoloDetections: agent1Result.detections
      });
      agent2Result = {
        agent: 'Damage Assessment Agent',
        status: 'completed',
        source: geminiRes.modelUsed,
        assessment: geminiRes.analysis,
        beforeAfterCompared: Boolean(media.beforeImageBase64)
      };
      logs.push(
        createLogEntry(
          runId,
          'damage_assessment_agent',
          'completed',
          { model: geminiRes.modelUsed, beforeAfter: Boolean(media.beforeImageBase64) },
          { damageLevel: geminiRes.analysis.damageLevel, severity: geminiRes.analysis.severity },
          Date.now() - a2Start
        )
      );
    } catch (err) {
      agent2Result = {
        agent: 'Damage Assessment Agent',
        status: 'failed',
        error: err.message,
        assessment: {
          detectedDisasterType: incident.disasterType || 'other',
          disasterSummary: 'Gemini damage assessment failed; manual human review required.',
          floodwaterDetected: false,
          detectedVisualElements: [],
          damageObservations: [],
          damageLevel: 'unknown',
          severity: 'unknown',
          confidence: null,
          warnings: [
            err.message,
            'Visual inspection alone cannot conclusively establish structural safety; on-site engineering inspection is required.'
          ],
          missingInformation: ['Automated multimodal damage assessment unavailable']
        }
      };
      logs.push(
        createLogEntry(
          runId,
          'damage_assessment_agent',
          'failed',
          { hasImage: true },
          null,
          Date.now() - a2Start,
          err.message
        )
      );
    }
  } else {
    const reason = !media.afterImageBase64
      ? 'No image supplied for damage assessment.'
      : 'GEMINI_API_KEY is not configured on the server.';
    agent2Result = {
      agent: 'Damage Assessment Agent',
      status: 'partial',
      error: reason,
      assessment: {
        detectedDisasterType: incident.disasterType || 'other',
        disasterSummary: `Damage assessment could not run live AI inference: ${reason}`,
        floodwaterDetected: incident.disasterType === 'flood',
        detectedVisualElements: [],
        damageObservations: [],
        damageLevel: 'unknown',
        severity: 'unknown',
        confidence: null,
        warnings: [
          reason,
          'Visual inspection alone cannot conclusively establish structural safety; on-site engineering inspection is required.'
        ],
        missingInformation: [reason]
      }
    };
    logs.push(
      createLogEntry(runId, 'damage_assessment_agent', 'partial', {}, { reason }, Date.now() - a2Start, reason)
    );
  }

  // ---------------------------------------------------------------------------
  // AGENT 3: GEOSPATIAL AGENT
  // ---------------------------------------------------------------------------
  const a3Start = Date.now();
  const incidentCoordCheck = validateCoordinates(incident.latitude, incident.longitude);
  const incidentCoords = incidentCoordCheck.valid
    ? { latitude: incidentCoordCheck.latitude, longitude: incidentCoordCheck.longitude }
    : null;

  const georeferencedDetections = agent1Result.detections.map((det) => {
    // Keep already-verified coordinates if supplied, else attempt geometric estimation
    if (det.coordinateVerified && validateCoordinates(det.latitude, det.longitude).valid) {
      return det;
    }
    const geo = estimateObjectCoordinates({
      detection: det,
      uavTelemetry: media.uavMetadata || null,
      imageDimensions: visionOutput.imageDimensions || media.imageDimensions || null,
      georeferencedBounds: media.georeferencedBounds || null
    });
    return {
      ...det,
      latitude: geo.latitude,
      longitude: geo.longitude,
      coordinateVerified: geo.coordinateVerified,
      coordinateMethod: geo.coordinateMethod,
      uncertaintyNote: geo.uncertaintyNote
    };
  });

  const verifiedObjectsCount = georeferencedDetections.filter((d) => d.coordinateVerified).length;
  const nearby = findNearbyFacilities(incidentCoords, facilities);

  const agent3Result = {
    agent: 'Geospatial Agent',
    status: incidentCoords ? 'completed' : 'partial',
    incidentCoordinates: incidentCoords,
    locationSource: incident.locationSource || (incidentCoords ? 'manual_map' : 'unknown'),
    verifiedObjectCoordinatesCount: verifiedObjectsCount,
    unverifiedObjectCoordinatesCount: georeferencedDetections.length - verifiedObjectsCount,
    georeferencedDetections,
    nearbyFacilities: nearby,
    geospatialDisclaimer:
      'Drone GPS alone cannot establish exact coordinates for individual detected objects without calibrated camera orientation, altitude, FOV, and DEM/ground-control validation. Never claim 10-meter accuracy without ground truth.'
  };

  logs.push(
    createLogEntry(
      runId,
      'geospatial_agent',
      agent3Result.status,
      { hasIncidentCoords: Boolean(incidentCoords), hasUavMetadata: Boolean(media.uavMetadata) },
      {
        verifiedObjectsCount,
        hospitalsFound: nearby.hospitals.length,
        sheltersFound: nearby.shelters.length
      },
      Date.now() - a3Start,
      incidentCoords ? null : 'Incident GPS coordinates missing; spatial proximity unavailable.'
    )
  );

  // ---------------------------------------------------------------------------
  // AGENT 4: RISK PRIORITISATION AGENT
  // ---------------------------------------------------------------------------
  const a4Start = Date.now();
  const peopleCount = (classCounts.person || 0) + (classCounts.people || 0);
  const nearestRoad = nearby.roads[0];
  const roadCondition = nearestRoad?.roadCondition || (agent2Result.assessment.floodwaterDetected ? 'flooded' : 'unverified');

  const riskEval = computeExplainableRiskScore({
    damageLevel: agent2Result.assessment.damageLevel,
    floodwaterDetected: agent2Result.assessment.floodwaterDetected,
    peopleDetectedCount: peopleCount,
    affectedPopulationEstimate: Number(incident.affectedPopulationEstimate || 0),
    roadAccessibility: roadCondition,
    nearbyHospitalCount: nearby.hospitals.length
  });

  const prioritizedZones = [
    {
      zoneName: incident.locationName || 'Primary Incident Sector',
      riskScore: riskEval.riskScore,
      riskLevel: riskEval.riskLevel,
      latitude: incidentCoords?.latitude ?? null,
      longitude: incidentCoords?.longitude ?? null,
      accessibilityStatus: roadCondition,
      scoreExplanation: riskEval.factors,
      prototypeScaleNote: PROTOTYPE_RISK_SCALE.disclaimer
    }
  ];

  const agent4Result = {
    agent: 'Risk Prioritisation Agent',
    status: 'completed',
    thresholds: PROTOTYPE_RISK_SCALE,
    prioritizedZones
  };

  logs.push(
    createLogEntry(
      runId,
      'risk_prioritisation_agent',
      'completed',
      { damageLevel: agent2Result.assessment.damageLevel, peopleCount },
      { topRiskScore: riskEval.riskScore, riskLevel: riskEval.riskLevel },
      Date.now() - a4Start
    )
  );

  // ---------------------------------------------------------------------------
  // AGENT 5: EMERGENCY RESPONSE AGENT
  // ---------------------------------------------------------------------------
  const a5Start = Date.now();
  const topZone = prioritizedZones[0];
  const recommendedAllocations = [];

  const findRes = (type) => availableResources.find((r) => r.resourceType === type && r.quantityAvailable > 0);
  if (agent2Result.assessment.floodwaterDetected && findRes('rescue_boat')) {
    recommendedAllocations.push({
      resourceType: 'rescue_boat',
      suggestedQuantity: Math.min(2, findRes('rescue_boat').quantityAvailable),
      reason: 'Floodwater observed in assessment; water rescue capability prioritized.'
    });
  }
  if (peopleCount > 0 || topZone.riskScore >= 60) {
    if (findRes('rescue_team')) {
      recommendedAllocations.push({
        resourceType: 'rescue_team',
        suggestedQuantity: Math.min(2, findRes('rescue_team').quantityAvailable),
        reason: `Risk score ${topZone.riskScore}/100 (${topZone.riskLevel}) requires search & rescue standby.`
      });
    }
    if (findRes('ambulance')) {
      recommendedAllocations.push({
        resourceType: 'ambulance',
        suggestedQuantity: Math.min(2, findRes('ambulance').quantityAvailable),
        reason: 'Medical evacuation standby recommended near accessible staging point.'
      });
    }
  }
  if (findRes('medical_kit')) {
    recommendedAllocations.push({
      resourceType: 'medical_kit',
      suggestedQuantity: Math.min(10, findRes('medical_kit').quantityAvailable),
      reason: 'Pre-stage trauma and first-aid kits.'
    });
  }

  let aiReasoning = null;
  if (geminiStatus.configured && !deps.skipGeminiReasoning && input.useGeminiReasoning) {
    try {
      aiReasoning = await geminiReasoner({
        topZone,
        nearbyHospitals: nearby.hospitals.slice(0, 3),
        nearbyShelters: nearby.shelters.slice(0, 3),
        recommendedAllocations
      });
    } catch {
      aiReasoning = null;
    }
  }

  const nearestHospital = nearby.hospitals[0] || null;
  const nearestShelter = nearby.shelters[0] || null;
  const roadVerified = nearestRoad ? nearestRoad.roadCondition !== 'unverified' : false;

  const agent5Result = {
    agent: 'Emergency Response Agent',
    status: 'completed',
    requiresHumanApproval: true,
    approvalStatus: 'pending_review',
    safetyNotice:
      'HUMAN APPROVAL REQUIRED: RESQ AI never dispatches emergency services automatically. A human incident commander must verify road conditions and approve deployment.',
    recommendations: [
      {
        priorityRank: 1,
        targetLocation: topZone.zoneName,
        riskScore: topZone.riskScore,
        riskLevel: topZone.riskLevel,
        recommendedResources: recommendedAllocations,
        nearestHospital: nearestHospital ? `${nearestHospital.name} (${nearestHospital.distanceKm} km)` : 'No verified hospital in proximity database',
        nearestShelter: nearestShelter ? `${nearestShelter.name} (${nearestShelter.distanceKm} km)` : 'No verified shelter in proximity database',
        roadConditionVerified: roadVerified,
        roadWarning: roadVerified
          ? `Road condition reported as: ${nearestRoad.roadCondition}`
          : 'UNVERIFIED ROAD CONDITION: Route passability has not been ground-verified; scout clearance required before heavy vehicle transit.',
        rationale:
          aiReasoning?.executiveSummary ||
          `Zone prioritized at score ${topZone.riskScore}/100 (${topZone.riskLevel}) due to ${agent2Result.assessment.damageLevel} visible damage, ${peopleCount} detected person(s), and ${roadCondition} access status.`
      }
    ],
    aiReasoning
  };

  logs.push(
    createLogEntry(
      runId,
      'emergency_response_agent',
      'completed',
      { riskScore: topZone.riskScore },
      { recommendationsCount: agent5Result.recommendations.length, requiresHumanApproval: true },
      Date.now() - a5Start
    )
  );

  return {
    runId,
    completedAt: new Date().toISOString(),
    totalDurationMs: Date.now() - pipelineStart,
    agents: {
      vision: agent1Result,
      damage: agent2Result,
      geospatial: agent3Result,
      risk: agent4Result,
      response: agent5Result
    },
    logs,
    finalIntelligenceReport: {
      incidentName: incident.title || 'Unnamed Incident',
      disasterType: agent2Result.assessment.detectedDisasterType || incident.disasterType || 'unknown',
      summary: agent2Result.assessment.disasterSummary,
      topRiskZone: topZone,
      requiresHumanApproval: true
    }
  };
}
