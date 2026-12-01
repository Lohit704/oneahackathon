import { describe, it, expect } from 'vitest';
import { classifyRiskLevel } from '../lib/validation.js';
import { computeExplainableRiskScore } from '../lib/orchestrator.js';

describe('Risk Scoring Engine (Prototype Thresholds)', () => {
  it('classifies prototype thresholds accurately', () => {
    expect(classifyRiskLevel(95)).toBe('critical');
    expect(classifyRiskLevel(80)).toBe('critical');
    expect(classifyRiskLevel(79)).toBe('high');
    expect(classifyRiskLevel(60)).toBe('high');
    expect(classifyRiskLevel(59)).toBe('medium');
    expect(classifyRiskLevel(30)).toBe('medium');
    expect(classifyRiskLevel(29)).toBe('low');
    expect(classifyRiskLevel(0)).toBe('low');
  });

  it('throws on invalid risk score', () => {
    expect(() => classifyRiskLevel(-1)).toThrow();
    expect(() => classifyRiskLevel(101)).toThrow();
  });

  it('produces explainable factors for severe flood with trapped people', () => {
    const evalRes = computeExplainableRiskScore({
      damageLevel: 'severe',
      floodwaterDetected: true,
      peopleDetectedCount: 4,
      affectedPopulationEstimate: 500,
      roadAccessibility: 'flooded',
      nearbyHospitalCount: 1
    });
    expect(evalRes.riskScore).toBeGreaterThanOrEqual(80);
    expect(evalRes.riskLevel).toBe('critical');
    expect(evalRes.factors.length).toBeGreaterThanOrEqual(3);
  });
});
