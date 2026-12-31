/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BatteryHealthResult,
  DTCFault,
  EmissionsReadinessSummary,
  InspectionAuditMetrics,
  Mode06TestResult,
  VehicleProfile,
} from '../types/obd';

export interface HealthDeduction {
  category: 'Fault Codes' | 'Reset Fraud Audit' | 'Emissions' | 'Mode $06' | 'Electrical' | 'Recalls';
  points: number;
  reason: string;
  severity: 'low' | 'moderate' | 'high';
  estNegotiationUsd?: [number, number];
}

export interface PrePurchaseHealthReport {
  score: number; // 0 - 100
  verdict: 'BUY' | 'CAUTION' | 'WALK AWAY';
  summary: string;
  deductions: HealthDeduction[];
  estNegotiationMinUsd: number;
  estNegotiationMaxUsd: number;
  categoryScores: {
    faults: number;
    audit: number;
    emissions: number;
    mode06: number;
    electrical: number;
    recalls: number;
  };
}

export interface HealthScoreInput {
  activeDTCs: DTCFault[];
  pendingDTCs: DTCFault[];
  permanentDTCs: DTCFault[];
  readiness?: EmissionsReadinessSummary | null;
  inspectionAudit?: InspectionAuditMetrics | null;
  mode06Results?: Mode06TestResult[];
  batteryHealth?: BatteryHealthResult;
  recallCount?: number;
}

export function computePrePurchaseHealthScore(input: HealthScoreInput): PrePurchaseHealthReport {
  const deductions: HealthDeduction[] = [];

  // 1. Trouble Codes (up to 45 pts)
  let faultsScore = 100;
  for (const dtc of input.activeDTCs) {
    const isCritical = dtc.severity === 'Critical' || dtc.severity === 'Severe';
    const pts = isCritical ? 20 : 12;
    faultsScore -= pts;
    deductions.push({
      category: 'Fault Codes',
      points: pts,
      reason: `Active ${dtc.code}: ${dtc.description}`,
      severity: isCritical ? 'high' : 'moderate',
      estNegotiationUsd: isCritical ? [450, 1200] : [180, 500],
    });
  }
  for (const dtc of input.pendingDTCs) {
    faultsScore -= 8;
    deductions.push({
      category: 'Fault Codes',
      points: 8,
      reason: `Pending ${dtc.code}: ${dtc.description}`,
      severity: 'moderate',
      estNegotiationUsd: [120, 350],
    });
  }
  for (const dtc of input.permanentDTCs) {
    faultsScore -= 10;
    deductions.push({
      category: 'Fault Codes',
      points: 10,
      reason: `Permanent Mode $0A ${dtc.code} still retained by ECU`,
      severity: 'high',
      estNegotiationUsd: [200, 600],
    });
  }
  faultsScore = Math.max(0, faultsScore);

  // 2. Used-Car Reset Audit (up to 25 pts)
  let auditScore = 100;
  if (input.inspectionAudit?.recentResetSuspected) {
    auditScore -= 55;
    deductions.push({
      category: 'Reset Fraud Audit',
      points: 20,
      reason: `Recent code clear detected (${input.inspectionAudit.distanceSinceClearKm} km / ${input.inspectionAudit.warmupsSinceClear} warmups since reset)`,
      severity: 'high',
      estNegotiationUsd: [0, 0],
    });
  }

  // 3. Emissions I/M Readiness
  let emissionsScore = 100;
  if (input.readiness?.emissionsVerdict === 'FAIL') {
    emissionsScore = 25;
    deductions.push({
      category: 'Emissions',
      points: 15,
      reason: input.readiness.verdictReason || 'Emissions I/M test would fail',
      severity: 'high',
    });
  } else if (input.readiness?.emissionsVerdict === 'NOT READY') {
    emissionsScore = 65;
    deductions.push({
      category: 'Emissions',
      points: 8,
      reason: `${input.readiness.incompleteCount} I/M readiness monitor(s) incomplete`,
      severity: 'moderate',
    });
  }

  // 4. Mode $06 On-Board Monitoring Failures
  let mode06Score = 100;
  const failedM06 = (input.mode06Results || []).filter((r) => !r.passed);
  for (const f of failedM06) {
    mode06Score -= 25;
    deductions.push({
      category: 'Mode $06',
      points: 6,
      reason: `${f.name} out of spec (${f.value} ${f.unit}, limit ${f.min}-${f.max})`,
      severity: 'moderate',
      estNegotiationUsd: [150, 450],
    });
  }
  mode06Score = Math.max(0, mode06Score);

  // 5. 12V Battery & Alternator Health
  let electricalScore = 100;
  if (input.batteryHealth) {
    if (input.batteryHealth.alternatorStatus === 'Overcharging' || input.batteryHealth.alternatorStatus === 'Weak Output') {
      electricalScore -= 45;
      deductions.push({
        category: 'Electrical',
        points: 10,
        reason: `Charging system alert: ${input.batteryHealth.alternatorStatus} (${input.batteryHealth.currentVoltage.toFixed(1)}V)`,
        severity: 'high',
        estNegotiationUsd: [300, 750],
      });
    }
    if (input.batteryHealth.crankingVerdict === 'Replace / Load Test') {
      electricalScore -= 35;
      deductions.push({
        category: 'Electrical',
        points: 6,
        reason: `Battery cranking drop to ${input.batteryHealth.minRecordedVoltage.toFixed(1)}V (load test/replace)`,
        severity: 'moderate',
        estNegotiationUsd: [160, 280],
      });
    } else if (input.batteryHealth.crankingVerdict === 'Borderline') {
      electricalScore -= 15;
      deductions.push({
        category: 'Electrical',
        points: 3,
        reason: `Battery cranking voltage borderline (${input.batteryHealth.minRecordedVoltage.toFixed(1)}V)`,
        severity: 'low',
        estNegotiationUsd: [100, 200],
      });
    }
  }
  electricalScore = Math.max(0, electricalScore);

  // 6. Open NHTSA Safety Recalls
  let recallsScore = 100;
  const rc = input.recallCount || 0;
  if (rc > 0) {
    recallsScore = Math.max(40, 100 - rc * 15);
    deductions.push({
      category: 'Recalls',
      points: Math.min(8, rc * 2),
      reason: `${rc} open NHTSA safety recall(s) listed for this model year (verify dealer completion)`,
      severity: 'low',
    });
  }

  const totalDeduction = deductions.reduce((sum, d) => sum + d.points, 0);
  const score = Math.max(0, Math.min(100, 100 - totalDeduction));

  const estNegotiationMinUsd = deductions.reduce((s, d) => s + (d.estNegotiationUsd?.[0] || 0), 0);
  const estNegotiationMaxUsd = deductions.reduce((s, d) => s + (d.estNegotiationUsd?.[1] || 0), 0);

  let verdict: PrePurchaseHealthReport['verdict'] = 'BUY';
  let summary = 'Clean diagnostic scan with ready monitors and healthy electrical metrics.';
  if (score < 55 || input.activeDTCs.some((d) => d.severity === 'Critical')) {
    verdict = 'WALK AWAY';
    summary = 'Major active faults, recent code clearing, or severe system failures detected. Require professional inspection or decline.';
  } else if (score < 82) {
    verdict = 'CAUTION';
    summary = 'Minor-to-moderate issues or incomplete readiness monitors found. Verify repairs and negotiate pricing before purchase.';
  }

  return {
    score,
    verdict,
    summary,
    deductions,
    estNegotiationMinUsd,
    estNegotiationMaxUsd,
    categoryScores: {
      faults: faultsScore,
      audit: auditScore,
      emissions: emissionsScore,
      mode06: mode06Score,
      electrical: electricalScore,
      recalls: recallsScore,
    },
  };
}

export function formatBuyerSummaryText(
  vehicle: VehicleProfile,
  report: PrePurchaseHealthReport,
  protocol: string
): string {
  const lines = [
    `AutoScan Pro Pre-Purchase Inspection Summary`,
    `Vehicle: ${vehicle.year} ${vehicle.make} ${vehicle.model}`,
    `VIN: ${vehicle.vin}`,
    `Protocol: ${protocol}`,
    `Health Score: ${report.score}/100 (${report.verdict})`,
    `Verdict: ${report.summary}`,
  ];
  if (report.estNegotiationMaxUsd > 0) {
    lines.push(
      `Est. Negotiation Range: $${report.estNegotiationMinUsd.toLocaleString()} - $${report.estNegotiationMaxUsd.toLocaleString()}`
    );
  }
  if (report.deductions.length > 0) {
    lines.push('', 'Findings:');
    for (const d of report.deductions) {
      lines.push(`- [${d.category}] (-${d.points} pts) ${d.reason}`);
    }
  } else {
    lines.push('', 'Findings: No deductions recorded.');
  }
  return lines.join('\n');
}
