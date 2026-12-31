/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { LiveTelemetryPIDs } from '../types/obd';
import { BatteryCharging, CheckCircle2, Play, RotateCcw, AlertTriangle } from 'lucide-react';

interface BatteryLoadTestWizardProps {
  telemetry: LiveTelemetryPIDs;
  isEmulator?: boolean;
}

type TestStage = 'idle' | 'resting' | 'cranking' | 'charging' | 'complete';

export const BatteryLoadTestWizard: React.FC<BatteryLoadTestWizardProps> = ({
  telemetry,
  isEmulator = false,
}) => {
  const [stage, setStage] = useState<TestStage>('idle');
  const [restingV, setRestingV] = useState<number | null>(null);
  const [crankMinV, setCrankMinV] = useState<number | null>(null);
  const [chargingAvgV, setChargingAvgV] = useState<number | null>(null);
  const [wave, setWave] = useState<number[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Capture live voltage samples when actively testing on real adapter
  useEffect(() => {
    if (stage === 'idle' || stage === 'complete') return;
    if (isEmulator) return;

    const v = telemetry.batteryVoltage;
    setWave(prev => [...prev.slice(-39), v]);

    if (stage === 'resting') {
      setRestingV(prev => (prev === null ? v : Number(((prev + v) / 2).toFixed(2))));
    } else if (stage === 'cranking') {
      setCrankMinV(prev => (prev === null ? v : Math.min(prev, v)));
    } else if (stage === 'charging') {
      setChargingAvgV(prev => (prev === null ? v : Number(((prev + v) / 2).toFixed(2))));
    }
  }, [telemetry.batteryVoltage, stage, isEmulator]);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const resetTest = () => {
    stopTimer();
    setStage('idle');
    setRestingV(null);
    setCrankMinV(null);
    setChargingAvgV(null);
    setWave([]);
  };

  const runSimulatedTest = () => {
    resetTest();
    setStage('resting');
    const profile: Array<{ s: TestStage; v: number }> = [
      { s: 'resting', v: 12.62 },
      { s: 'resting', v: 12.60 },
      { s: 'resting', v: 12.58 },
      { s: 'resting', v: 12.59 },
      { s: 'cranking', v: 11.40 },
      { s: 'cranking', v: 10.22 },
      { s: 'cranking', v: 9.84 },
      { s: 'cranking', v: 10.35 },
      { s: 'cranking', v: 11.90 },
      { s: 'charging', v: 13.85 },
      { s: 'charging', v: 14.12 },
      { s: 'charging', v: 14.18 },
      { s: 'charging', v: 14.15 },
      { s: 'charging', v: 14.10 },
    ];
    let i = 0;
    timerRef.current = setInterval(() => {
      const sample = profile[i];
      if (!sample) {
        stopTimer();
        setStage('complete');
        return;
      }
      setStage(sample.s);
      setWave(prev => [...prev.slice(-39), sample.v]);
      if (sample.s === 'resting') {
        setRestingV(sample.v);
      } else if (sample.s === 'cranking') {
        setCrankMinV(prev => (prev === null ? sample.v : Math.min(prev, sample.v)));
      } else if (sample.s === 'charging') {
        setChargingAvgV(prev => (prev === null ? sample.v : Number(((prev + sample.v) / 2).toFixed(2))));
      }
      i += 1;
    }, 220);
  };

  const advanceStage = () => {
    if (stage === 'idle') {
      setWave([telemetry.batteryVoltage]);
      setRestingV(telemetry.batteryVoltage);
      setStage('resting');
    } else if (stage === 'resting') {
      setCrankMinV(telemetry.batteryVoltage);
      setStage('cranking');
    } else if (stage === 'cranking') {
      setChargingAvgV(telemetry.batteryVoltage);
      setStage('charging');
    } else if (stage === 'charging') {
      setStage('complete');
    }
  };

  const evaluateStatus = () => {
    if (restingV === null || crankMinV === null || chargingAvgV === null) return null;
    const restOk = restingV >= 12.4;
    const crankOk = crankMinV >= 9.6;
    const chargeOk = chargingAvgV >= 13.7 && chargingAvgV <= 14.8;
    const passed = restOk && crankOk && chargeOk;
    return {
      passed,
      restOk,
      crankOk,
      chargeOk,
      label: passed
        ? 'Battery & Alternator Healthy'
        : !crankOk
        ? 'Weak Cold-Cranking Reserve — Load Test Failed'
        : !chargeOk
        ? 'Charging System Out of Spec (13.7–14.8V)'
        : 'Battery Partially Discharged',
    };
  };

  const result = stage === 'complete' ? evaluateStatus() : null;

  // Build compact SVG waveform path (8.5V to 15.2V range)
  const sparkPath = wave
    .map((v, idx) => {
      const x = wave.length > 1 ? (idx / (wave.length - 1)) * 100 : 0;
      const clamped = Math.max(8.5, Math.min(15.2, v));
      const y = 100 - ((clamped - 8.5) / (15.2 - 8.5)) * 100;
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-3">
      {/* Stage Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-300">
          <BatteryCharging className="w-4 h-4 text-cyan-400" />
          <span className="font-mono">
            Stage:{' '}
            <strong className="text-white uppercase">
              {stage === 'idle' ? 'Ready' : stage}
            </strong>
          </span>
          <span className="text-slate-600">&bull;</span>
          <span className="font-mono text-emerald-400 tabular-nums">
            Live: {telemetry.batteryVoltage.toFixed(2)}V
          </span>
        </div>

        <div className="flex items-center gap-2">
          {stage !== 'idle' && (
            <button
              type="button"
              onClick={resetTest}
              className="flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/[0.08] text-[11px] font-mono"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
          {stage !== 'complete' && (
            <button
              type="button"
              onClick={advanceStage}
              className="flex items-center gap-1 px-3 py-1 min-h-[32px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] font-mono"
            >
              <Play className="w-3 h-3" />
              <span>
                {stage === 'idle'
                  ? 'Start Resting (KOEO)'
                  : stage === 'resting'
                  ? 'Capture Crank Dip'
                  : stage === 'cranking'
                  ? 'Test Alternator (2K RPM)'
                  : 'Finish Test'}
              </span>
            </button>
          )}
          {isEmulator && stage === 'idle' && (
            <button
              type="button"
              onClick={runSimulatedTest}
              className="px-2.5 py-1 min-h-[32px] rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-[11px] font-mono"
            >
              Simulate Crank Sweep
            </button>
          )}
        </div>
      </div>

      {/* 3-Step Reading Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono">
        <div className={`p-3 rounded-xl border ${stage === 'resting' ? 'bg-cyan-950/20 border-cyan-500/40' : 'bg-[#080d16] border-white/[0.05]'}`}>
          <span className="text-[10px] text-slate-400 uppercase block">1. Resting (KOEO)</span>
          <span className="text-lg font-bold text-white tabular-nums">
            {restingV !== null ? `${restingV.toFixed(2)}V` : '—'}
          </span>
          <span className="text-[10px] text-slate-500 block mt-0.5">Target: ≥ 12.40V</span>
        </div>
        <div className={`p-3 rounded-xl border ${stage === 'cranking' ? 'bg-amber-950/20 border-amber-500/40' : 'bg-[#080d16] border-white/[0.05]'}`}>
          <span className="text-[10px] text-slate-400 uppercase block">2. Cranking Min Drop</span>
          <span className={`text-lg font-bold tabular-nums ${crankMinV !== null && crankMinV < 9.6 ? 'text-red-400' : 'text-amber-300'}`}>
            {crankMinV !== null ? `${crankMinV.toFixed(2)}V` : '—'}
          </span>
          <span className="text-[10px] text-slate-500 block mt-0.5">Target: ≥ 9.60V</span>
        </div>
        <div className={`p-3 rounded-xl border ${stage === 'charging' ? 'bg-emerald-950/20 border-emerald-500/40' : 'bg-[#080d16] border-white/[0.05]'}`}>
          <span className="text-[10px] text-slate-400 uppercase block">3. Charging (2K RPM)</span>
          <span className="text-lg font-bold text-emerald-400 tabular-nums">
            {chargingAvgV !== null ? `${chargingAvgV.toFixed(2)}V` : '—'}
          </span>
          <span className="text-[10px] text-slate-500 block mt-0.5">Target: 13.70–14.80V</span>
        </div>
      </div>

      {/* Live Voltage Waveform */}
      <div className="p-3 rounded-xl bg-[#080d16] border border-white/[0.05]">
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 mb-1">
          <span>Voltage Waveform (8.5V – 15.2V)</span>
          <span>9.6V crank floor dashed</span>
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-24 overflow-visible">
          <line x1="0" y1="83.6" x2="100" y2="83.6" stroke="#ef4444" strokeDasharray="2 2" strokeWidth="0.6" opacity="0.6" />
          <line x1="0" y1="22.4" x2="100" y2="22.4" stroke="#10b981" strokeDasharray="2 2" strokeWidth="0.6" opacity="0.5" />
          {sparkPath && (
            <path d={sparkPath} fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinejoin="round" />
          )}
        </svg>
      </div>

      {/* Verdict Banner */}
      {result && (
        <div className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs ${
          result.passed
            ? 'bg-emerald-950/25 border-emerald-500/35 text-emerald-200'
            : 'bg-red-950/25 border-red-500/35 text-red-200'
        }`}>
          {result.passed ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span className="font-semibold">{result.label}</span>
        </div>
      )}
    </div>
  );
};
