/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  FuelFillUpRecord,
  FuelTrimDiagnosis,
  ScanDiffResult,
  ScanSessionRecord,
} from '../types/obd';

const LITERS_PER_US_GAL = 3.78541;
const KM_PER_MILE = 1.60934;

/**
 * Compares two scan sessions (before -> after) to surface resolved/new/persistent DTCs
 * and voltage/MIL/readiness transitions.
 */
export function diffScanSessions(
  before: ScanSessionRecord,
  after: ScanSessionRecord
): ScanDiffResult {
  const beforeCodes = new Set([
    ...before.activeDtcCodes,
    ...before.pendingDtcCodes,
    ...before.permanentDtcCodes,
  ]);
  const afterCodes = new Set([
    ...after.activeDtcCodes,
    ...after.pendingDtcCodes,
    ...after.permanentDtcCodes,
  ]);

  const resolvedCodes: string[] = [];
  const persistentCodes: string[] = [];
  const newCodes: string[] = [];

  for (const code of beforeCodes) {
    if (afterCodes.has(code)) persistentCodes.push(code);
    else resolvedCodes.push(code);
  }
  for (const code of afterCodes) {
    if (!beforeCodes.has(code)) newCodes.push(code);
  }

  let milTransition: ScanDiffResult['milTransition'];
  if (before.milStatus && !after.milStatus) milTransition = 'cleared';
  else if (!before.milStatus && after.milStatus) milTransition = 'triggered';
  else if (after.milStatus) milTransition = 'unchanged-on';
  else milTransition = 'unchanged-off';

  return {
    beforeId: before.id,
    afterId: after.id,
    resolvedCodes: resolvedCodes.sort(),
    newCodes: newCodes.sort(),
    persistentCodes: persistentCodes.sort(),
    voltageDeltaV: Number((after.batteryVoltage - before.batteryVoltage).toFixed(2)),
    milTransition,
    readinessChanged: (before.readinessVerdict || '') !== (after.readinessVerdict || ''),
  };
}

/**
 * Classifies STFT+LTFT total correction at Idle vs 2,500 RPM held load to isolate
 * intake vacuum leaks from fuel delivery/MAF issues or rich conditions.
 */
export function classifyFuelTrimDiagnosis(
  idleCombinedPct: number,
  loadCombinedPct: number
): FuelTrimDiagnosis {
  const idle = Number(idleCombinedPct.toFixed(1));
  const load = Number(loadCombinedPct.toFixed(1));
  const delta = Number((load - idle).toFixed(1));

  if (Math.abs(idle) <= 8 && Math.abs(load) <= 8) {
    return {
      verdict: 'normal',
      title: 'Stoichiometric Fuel Control Normal',
      summary: 'Both idle and 2,500 RPM combined fuel trims stay well within factory ±8% tolerance.',
      recommendedChecks: ['No fuel/air mixture fault indicated.', 'Re-test only if symptoms return under heavy load.'],
      idleCombinedPct: idle,
      loadCombinedPct: load,
      deltaPct: delta,
    };
  }

  // Classic vacuum leak: high positive trim at idle, improves significantly at 2,500 RPM
  if (idle >= 10 && load < idle - 6) {
    return {
      verdict: 'vacuum-leak',
      title: 'Probable Intake Vacuum Leak (Unmetered Air)',
      summary: 'Positive fuel trim spikes at high idle vacuum and drops toward zero as throttle opens at 2,500 RPM.',
      recommendedChecks: [
        'Smoke-test intake manifold gaskets, PCV hoses, and brake booster line.',
        'Inspect cracked rubber intake boot downstream of the MAF sensor.',
        'Check purge valve stuck slightly open at idle.',
      ],
      idleCombinedPct: idle,
      loadCombinedPct: load,
      deltaPct: delta,
    };
  }

  // Fuel delivery / MAF under-reading: positive trim stays high or climbs at 2,500 RPM
  if (load >= 10 && load >= idle - 5) {
    return {
      verdict: 'fuel-delivery',
      title: 'Fuel Delivery Restriction or MAF Under-Reading',
      summary: 'Lean compensation persists or worsens as airflow rises at 2,500 RPM — pointing away from an idle leak.',
      recommendedChecks: [
        'Verify fuel rail pressure under load (weak pump or clogged filter).',
        'Clean MAF hot-wire element and compare live g/s against engine displacement.',
        'Check upstream O2 sensor exhaust leak near manifold flange.',
      ],
      idleCombinedPct: idle,
      loadCombinedPct: load,
      deltaPct: delta,
    };
  }

  // Rich condition: significantly negative trims
  if (idle <= -10 || load <= -10) {
    return {
      verdict: 'rich-condition',
      title: 'Rich Mixture / Excess Fuel Compensation',
      summary: 'ECU is pulling significant fuel (-10% or worse) to correct an overly rich air-fuel ratio.',
      recommendedChecks: [
        'Check for leaking fuel injector(s) or high fuel pressure regulator.',
        'Inspect saturated EVAP canister purge solenoid stuck open.',
        'Confirm air filter restriction and coolant temp sensor plausibility.',
      ],
      idleCombinedPct: idle,
      loadCombinedPct: load,
      deltaPct: delta,
    };
  }

  return {
    verdict: 'inconclusive',
    title: 'Borderline Fuel Trim Drift',
    summary: 'Combined trims sit between ±8% and ±10%. Monitor Bank 1 vs Bank 2 after reaching full operating temperature.',
    recommendedChecks: [
      'Ensure engine coolant is above 80°C (176°F) in closed-loop mode.',
      'Re-run test holding steady 2,500 RPM for at least 10 seconds.',
    ],
    idleCombinedPct: idle,
    loadCombinedPct: load,
    deltaPct: delta,
  };
}

export interface FuelEconomyStats {
  totalCost: number;
  totalLiters: number;
  totalDistanceKm: number;
  avgMpg: number | null;
  avgLPer100Km: number | null;
  costPerMile: number | null;
  costPerKm: number | null;
  segments: Array<{
    fillUpId: string;
    date: string;
    distanceKm: number;
    liters: number;
    mpg: number;
    lPer100Km: number;
  }>;
}

/**
 * Computes true pump-to-pump fuel economy strictly between consecutive full-tank fill-ups.
 */
export function computeFuelEconomyStats(entries: FuelFillUpRecord[]): FuelEconomyStats {
  const chronological = [...entries].sort(
    (a, b) => a.odometerKm - b.odometerKm || a.date.localeCompare(b.date)
  );

  let totalCost = 0;
  let totalLiters = 0;
  for (const e of chronological) {
    totalCost += e.totalCost;
    totalLiters += e.liters;
  }

  const segments: FuelEconomyStats['segments'] = [];
  let pendingLiters = 0;
  let lastFull: FuelFillUpRecord | null = null;
  let totalDistanceKm = 0;
  let fullCycleLiters = 0;

  for (const e of chronological) {
    if (!lastFull) {
      if (e.fullTank) {
        lastFull = e;
        pendingLiters = 0;
      }
      continue;
    }

    pendingLiters += e.liters;
    if (e.fullTank && e.odometerKm > lastFull.odometerKm && pendingLiters > 0) {
      const distKm = e.odometerKm - lastFull.odometerKm;
      const miles = distKm / KM_PER_MILE;
      const gallons = pendingLiters / LITERS_PER_US_GAL;
      const mpg = miles / gallons;
      const lPer100Km = (pendingLiters / distKm) * 100;

      segments.push({
        fillUpId: e.id,
        date: e.date,
        distanceKm: distKm,
        liters: pendingLiters,
        mpg: Number(mpg.toFixed(1)),
        lPer100Km: Number(lPer100Km.toFixed(1)),
      });

      totalDistanceKm += distKm;
      fullCycleLiters += pendingLiters;
      lastFull = e;
      pendingLiters = 0;
    }
  }

  const avgMpg =
    totalDistanceKm > 0 && fullCycleLiters > 0
      ? Number(((totalDistanceKm / KM_PER_MILE) / (fullCycleLiters / LITERS_PER_US_GAL)).toFixed(1))
      : null;
  const avgLPer100Km =
    totalDistanceKm > 0 && fullCycleLiters > 0
      ? Number(((fullCycleLiters / totalDistanceKm) * 100).toFixed(1))
      : null;

  const costSpanKm =
    chronological.length >= 2
      ? chronological[chronological.length - 1].odometerKm - chronological[0].odometerKm
      : 0;
  const costWithoutFirst =
    chronological.length >= 2
      ? chronological.slice(1).reduce((acc, e) => acc + e.totalCost, 0)
      : 0;

  return {
    totalCost: Number(totalCost.toFixed(2)),
    totalLiters: Number(totalLiters.toFixed(2)),
    totalDistanceKm: Math.round(totalDistanceKm),
    avgMpg,
    avgLPer100Km,
    costPerKm: costSpanKm > 0 ? Number((costWithoutFirst / costSpanKm).toFixed(3)) : null,
    costPerMile: costSpanKm > 0 ? Number((costWithoutFirst / (costSpanKm / KM_PER_MILE)).toFixed(3)) : null,
    segments: segments.reverse(),
  };
}
