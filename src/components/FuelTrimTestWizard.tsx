/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { LiveTelemetryPIDs } from '../types/obd';
import { classifyFuelTrimDiagnosis } from '../utils/diagnosticWizards';
import { AlertTriangle, CheckCircle2, Flame, RotateCcw } from 'lucide-react';

interface FuelTrimTestWizardProps {
  telemetry: LiveTelemetryPIDs;
  isEmulator?: boolean;
}

export const FuelTrimTestWizard: React.FC<FuelTrimTestWizardProps> = ({
  telemetry,
  isEmulator = false,
}) => {
  const [idleCombined, setIdleCombined] = useState<number | null>(null);
  const [loadCombined, setLoadCombined] = useState<number | null>(null);

  const liveCombined = Number((telemetry.stft1 + telemetry.ltft1).toFixed(1));
  const diagnosis =
    idleCombined !== null && loadCombined !== null
      ? classifyFuelTrimDiagnosis(idleCombined, loadCombined)
      : null;

  const formatTrim = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;

  const simulateVacuumLeak = () => {
    setIdleCombined(18.4);
    setLoadCombined(4.2);
  };

  const simulateWeakPump = () => {
    setIdleCombined(13.2);
    setLoadCombined(19.8);
  };

  return (
    <div className="space-y-3">
      {/* Live Fuel Trim Strip */}
      <div className="grid grid-cols-3 gap-2 text-xs font-mono">
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Live STFT B1</span>
          <span className="text-amber-300 font-bold tabular-nums">{formatTrim(telemetry.stft1)}</span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Live LTFT B1</span>
          <span className="text-cyan-300 font-bold tabular-nums">{formatTrim(telemetry.ltft1)}</span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Total Trim (Live)</span>
          <span className={`font-bold tabular-nums ${Math.abs(liveCombined) >= 10 ? 'text-red-400' : 'text-emerald-400'}`}>
            {formatTrim(liveCombined)}
          </span>
        </div>
      </div>

      {/* Capture Step Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="p-3 rounded-xl bg-[#080d16] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Step 1: Warm Idle (650–900 RPM)</span>
            <span className="text-xs font-mono font-bold text-cyan-400 tabular-nums">
              {idleCombined !== null ? formatTrim(idleCombined) : 'Pending'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Let engine warm up in Park/Neutral with A/C off, then capture combined STFT + LTFT.
          </p>
          <button
            type="button"
            onClick={() => setIdleCombined(liveCombined)}
            className="w-full py-1.5 min-h-[34px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition-colors"
          >
            Capture Idle Trim ({formatTrim(liveCombined)})
          </button>
        </div>

        <div className="p-3 rounded-xl bg-[#080d16] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Step 2: Hold 2,500 RPM Load</span>
            <span className="text-xs font-mono font-bold text-cyan-400 tabular-nums">
              {loadCombined !== null ? formatTrim(loadCombined) : 'Pending'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Hold steady 2,500 RPM for 10 seconds to reduce intake vacuum, then capture combined trim.
          </p>
          <button
            type="button"
            onClick={() => setLoadCombined(liveCombined)}
            className="w-full py-1.5 min-h-[34px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition-colors"
          >
            Capture 2,500 RPM Trim ({formatTrim(liveCombined)})
          </button>
        </div>
      </div>

      {/* Quick Demo Presets (Simulator only) + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-2">
          {isEmulator && (
            <>
              <button
                type="button"
                onClick={simulateVacuumLeak}
                className="px-2.5 py-1 min-h-[30px] rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300"
              >
                Demo: Vacuum Leak
              </button>
              <button
                type="button"
                onClick={simulateWeakPump}
                className="px-2.5 py-1 min-h-[30px] rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300"
              >
                Demo: Weak Fuel Pump
              </button>
            </>
          )}
        </div>
        {(idleCombined !== null || loadCombined !== null) && (
          <button
            type="button"
            onClick={() => {
              setIdleCombined(null);
              setLoadCombined(null);
            }}
            className="flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/[0.08]"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Automated Diagnosis Output */}
      {diagnosis && (
        <div
          className={`p-3.5 rounded-xl border space-y-2 text-xs ${
            diagnosis.verdict === 'normal'
              ? 'bg-emerald-950/25 border-emerald-500/35 text-emerald-100'
              : diagnosis.verdict === 'inconclusive'
              ? 'bg-amber-950/20 border-amber-500/30 text-amber-100'
              : 'bg-red-950/25 border-red-500/35 text-red-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              {diagnosis.verdict === 'normal' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : diagnosis.verdict === 'vacuum-leak' ? (
                <Flame className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              )}
              <span>{diagnosis.title}</span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-300">
              Idle {formatTrim(diagnosis.idleCombinedPct)} &rarr; 2.5K {formatTrim(diagnosis.loadCombinedPct)} (Δ {formatTrim(diagnosis.deltaPct)})
            </span>
          </div>
          <p className="text-slate-300 leading-relaxed">{diagnosis.summary}</p>
          <ul className="space-y-1 text-[11px] text-slate-300 list-disc pl-5">
            {diagnosis.recommendedChecks.map((check, i) => (
              <li key={i}>{check}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
