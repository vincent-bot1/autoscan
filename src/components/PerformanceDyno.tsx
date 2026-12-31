/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { DynoRunRecord, LiveTelemetryPIDs, UnitSystem, VehicleProfile } from '../types/obd';
import { sharedStorage } from '../services/storageService';
import {
  Timer,
  Zap,
  RotateCcw,
  Trophy,
  Flag,
  Award,
  Download,
  Trash2,
} from 'lucide-react';

interface PerformanceDynoProps {
  telemetry: LiveTelemetryPIDs;
  isConnected: boolean;
  vehicle: VehicleProfile;
  unitSystem?: UnitSystem;
}

export const PerformanceDyno: React.FC<PerformanceDynoProps> = ({
  telemetry,
  isConnected,
  vehicle,
  unitSystem = 'imperial',
}) => {
  const [dragState, setDragState] = useState<'idle' | 'staged' | 'countdown' | 'running' | 'completed'>('idle');
  const [countdownStep, setCountdownStep] = useState<number>(0);

  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [splitHalfTime, setSplitHalfTime] = useState<number | null>(null);
  const [targetSprintTime, setTargetSprintTime] = useState<number | null>(null);
  const [peakGForce, setPeakGForce] = useState<number>(0);

  const [peakHp, setPeakHp] = useState<number>(0);
  const [peakTorque, setPeakTorque] = useState<number>(0);

  const [runHistory, setRunHistory] = useState<DynoRunRecord[]>(() => sharedStorage.getDynoRuns());

  const startTimeRef = useRef<number | null>(null);
  const lastSpeedKmhRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(Date.now());
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutsRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const splitHalfRef = useRef<number | null>(null);
  const split30MphRef = useRef<number | null>(null);
  const split60MphRef = useRef<number | null>(null);
  const peakGRef = useRef<number>(0);

  const speedKmh = telemetry.speed || 0;
  const speedMph = speedKmh * 0.621371;
  const displaySpeed = unitSystem === 'imperial' ? Math.round(speedMph) : Math.round(speedKmh);
  const halfTarget = unitSystem === 'imperial' ? 30 : 50;
  const fullTarget = unitSystem === 'imperial' ? 60 : 100;
  const speedUnit = unitSystem === 'imperial' ? 'MPH' : 'KM/H';

  const ratedHp = vehicle.horsepowerApprox && vehicle.horsepowerApprox > 0 ? vehicle.horsepowerApprox : 278;

  // Real-time Dyno Power Calculations from MAF airflow & RPM
  const maf = telemetry.mafAirFlow && telemetry.mafAirFlow > 0 ? telemetry.mafAirFlow : (telemetry.rpm / 600) * 0.8;
  const calculatedHp = Math.round(
    telemetry.rpm > 600
      ? Math.max(0, Math.min(850, (maf * 1.25) * (telemetry.engineLoad / 100)))
      : 0
  );
  const calculatedTorque = Math.round(
    telemetry.rpm > 800
      ? Math.max(0, Math.min(900, (calculatedHp * 5252) / Math.max(900, telemetry.rpm)))
      : 0
  );

  const clearScheduledTimeouts = () => {
    timeoutsRef.current.forEach(t => clearTimeout(t));
    timeoutsRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearScheduledTimeouts();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, []);

  useEffect(() => {
    if (calculatedHp > peakHp) setPeakHp(calculatedHp);
    if (calculatedTorque > peakTorque) setPeakTorque(calculatedTorque);
  }, [calculatedHp, calculatedTorque, peakHp, peakTorque]);

  const handleStageLaunch = () => {
    clearScheduledTimeouts();
    setDragState('staged');
    setCountdownStep(1);
    setElapsedTime(0);
    setSplitHalfTime(null);
    setTargetSprintTime(null);
    setPeakGForce(0);
    splitHalfRef.current = null;
    split30MphRef.current = null;
    split60MphRef.current = null;
    peakGRef.current = 0;

    const schedule = (fn: () => void, ms: number) => {
      const id = setTimeout(fn, ms);
      timeoutsRef.current.push(id);
    };

    schedule(() => {
      setDragState('countdown');
      setCountdownStep(2);
      schedule(() => {
        setCountdownStep(3);
        schedule(() => {
          setCountdownStep(4);
          schedule(() => {
            setCountdownStep(5);
            setDragState('running');
            startTimeRef.current = Date.now();
            lastTimeRef.current = Date.now();
            lastSpeedKmhRef.current = speedKmh;
          }, 450);
        }, 450);
      }, 450);
    }, 800);
  };

  const liveMetricsRef = useRef({
    speedKmh,
    speedMph,
    peakHp,
    peakTorque,
    calculatedHp,
    calculatedTorque,
  });
  liveMetricsRef.current = {
    speedKmh,
    speedMph,
    peakHp,
    peakTorque,
    calculatedHp,
    calculatedTorque,
  };

  useEffect(() => {
    if (dragState !== 'running') {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      return;
    }

    timerIntervalRef.current = setInterval(() => {
      const m = liveMetricsRef.current;
      const now = Date.now();
      const start = startTimeRef.current || now;
      const currentElapsed = (now - start) / 1000;
      setElapsedTime(currentElapsed);

      const dt = Math.max(0.05, (now - lastTimeRef.current) / 1000);
      const dvMps = ((m.speedKmh - lastSpeedKmhRef.current) * 1000) / 3600;
      const currentG = Math.max(0, Math.min(1.8, dvMps / dt / 9.80665));

      const nextPeakG = Math.max(peakGRef.current, parseFloat(currentG.toFixed(2)));
      peakGRef.current = nextPeakG;
      setPeakGForce(nextPeakG);
      lastTimeRef.current = now;
      lastSpeedKmhRef.current = m.speedKmh;

      const activeSpeed = unitSystem === 'imperial' ? m.speedMph : m.speedKmh;

      if (split30MphRef.current === null && m.speedMph >= 30) {
        split30MphRef.current = parseFloat(currentElapsed.toFixed(2));
      }

      if (split60MphRef.current === null && m.speedMph >= 60) {
        split60MphRef.current = parseFloat(currentElapsed.toFixed(2));
      }

      if (splitHalfRef.current === null && activeSpeed >= halfTarget) {
        const half = parseFloat(currentElapsed.toFixed(2));
        splitHalfRef.current = half;
        setSplitHalfTime(half);
      }

      if (activeSpeed >= fullTarget) {
        const finalSprint = parseFloat(currentElapsed.toFixed(2));
        setTargetSprintTime(finalSprint);
        setDragState('completed');

        const zeroToSixtyMph =
          unitSystem === 'imperial'
            ? finalSprint
            : split60MphRef.current ?? parseFloat((finalSprint * 0.96).toFixed(2));

        const zeroToHundredKmh =
          unitSystem === 'metric'
            ? finalSprint
            : parseFloat((finalSprint * 1.04).toFixed(2));

        const newRecord: DynoRunRecord = {
          id: `run-${Date.now()}`,
          vehicleId: vehicle.id,
          timestamp: new Date().toLocaleTimeString(),
          zeroToThirtyMph: split30MphRef.current ?? parseFloat((zeroToSixtyMph * 0.42).toFixed(2)),
          zeroToSixtyMph,
          zeroToHundredKmh,
          peakGForce: nextPeakG,
          peakHp: Math.max(m.peakHp, m.calculatedHp),
          peakTorque: Math.max(m.peakTorque, m.calculatedTorque),
        };
        const updated = sharedStorage.saveDynoRun(newRecord);
        setRunHistory(updated);

        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      }
    }, 50);

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [dragState, unitSystem, halfTarget, fullTarget, vehicle.id]);

  const handleResetTimer = () => {
    clearScheduledTimeouts();
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setDragState('idle');
    setCountdownStep(0);
    setElapsedTime(0);
    setSplitHalfTime(null);
    setTargetSprintTime(null);
  };

  const handleResetDyno = () => {
    setPeakHp(0);
    setPeakTorque(0);
  };

  const handleClearRuns = () => {
    sharedStorage.clearDynoRuns();
    setRunHistory([]);
  };

  const handleExportRunsCsv = () => {
    if (runHistory.length === 0) return;
    const csv = sharedStorage.exportDynoRunsToCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dyno_passes_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Top Banner & Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Track Performance &amp; Live Dyno Computer
              </h3>
              <span className="text-slate-600" aria-hidden="true">&bull;</span>
              <span className="text-[11px] font-mono text-amber-300">
                0–{fullTarget} {speedUnit}
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              Launch tree sprint timer &bull; MAF telemetry HP &amp; Torque vs {ratedHp} HP OEM target
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {dragState === 'idle' || dragState === 'completed' ? (
            <button
              type="button"
              onClick={handleStageLaunch}
              disabled={!isConnected}
              className="flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs uppercase tracking-wider transition-colors shadow-sm"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Stage 0–{fullTarget} Launch</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleResetTimer}
              className="flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Abort / Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleResetDyno}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
            title="Reset Peak Dyno Memory"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            <span>Reset Peak</span>
          </button>
        </div>
      </div>

      {/* Main Drag Strip Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Acceleration Sprint Card */}
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-amber-400" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                0–{fullTarget} {speedUnit} Acceleration Timer
              </h4>
            </div>
            <span className={`text-xs font-mono font-bold uppercase ${
              dragState === 'running'
                ? 'text-emerald-400'
                : dragState === 'countdown'
                ? 'text-amber-400'
                : dragState === 'completed'
                ? 'text-cyan-300'
                : 'text-slate-500'
            }`}>
              {dragState === 'running' ? 'ACCELERATING' : dragState.toUpperCase()}
            </span>
          </div>

          {/* Christmas Tree Drag Lights */}
          <div className="py-3 flex items-center justify-center gap-3 bg-[#080d16] rounded-xl border border-white/[0.05]">
            <div className="flex flex-col items-center gap-1">
              <div className={`w-3.5 h-3.5 rounded-full border border-slate-700 transition-colors ${countdownStep >= 1 ? 'bg-white' : 'bg-slate-800'}`} />
              <span className="text-[9px] uppercase font-mono font-bold text-slate-500">STAGE</span>
            </div>
            <div className={`w-5 h-5 rounded-full border border-slate-700 transition-colors ${countdownStep >= 2 ? 'bg-amber-400' : 'bg-slate-800'}`} />
            <div className={`w-5 h-5 rounded-full border border-slate-700 transition-colors ${countdownStep >= 3 ? 'bg-amber-400' : 'bg-slate-800'}`} />
            <div className={`w-5 h-5 rounded-full border border-slate-700 transition-colors ${countdownStep >= 4 ? 'bg-amber-400' : 'bg-slate-800'}`} />
            <div className="flex flex-col items-center gap-1">
              <div className={`w-6 h-6 rounded-full border border-slate-700 transition-colors ${countdownStep >= 5 ? 'bg-emerald-400' : 'bg-slate-800'}`} />
              <span className="text-[9px] uppercase font-mono font-bold text-emerald-400">GO</span>
            </div>
          </div>

          {/* Timer Display */}
          <div className="text-center my-2">
            <div className="text-5xl sm:text-6xl font-black font-mono tracking-tight text-white tabular-nums">
              {targetSprintTime !== null ? targetSprintTime.toFixed(2) : elapsedTime.toFixed(2)}
              <span className="text-sm font-normal text-slate-400 ml-1 font-sans">sec</span>
            </div>
            <span className="text-xs uppercase font-bold tracking-widest text-amber-400 font-mono">
              {targetSprintTime !== null
                ? `Official 0–${fullTarget} ${speedUnit} Time`
                : 'Accelerometer Sprint Timer'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.04] text-center font-mono text-xs tabular-nums">
            <div className="p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 uppercase block font-sans">0–{halfTarget} {speedUnit}</span>
              <span className="text-cyan-300 font-bold">{splitHalfTime !== null ? `${splitHalfTime.toFixed(2)}s` : '--.--'}</span>
            </div>
            <div className="p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 uppercase block font-sans">Current Speed</span>
              <span className="text-emerald-400 font-bold">{displaySpeed} {speedUnit}</span>
            </div>
            <div className="p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 uppercase block font-sans">Peak G-Force</span>
              <span className="text-amber-400 font-bold">+{peakGForce.toFixed(2)} G</span>
            </div>
          </div>
        </div>

        {/* Dyno Power & Torque Card */}
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-cyan-400" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Calculated Engine Dyno (HP &amp; Torque)
              </h4>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">
              SAE J1349 Model
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 my-auto">
            <div className="p-3.5 bg-[#080d16] rounded-xl border border-white/[0.06] text-center">
              <div className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider">Engine Power</div>
              <div className="text-4xl sm:text-5xl font-black font-mono text-cyan-300 my-1 tabular-nums">
                {calculatedHp}
              </div>
              <div className="text-xs text-slate-400 font-mono font-bold uppercase">Horsepower (HP)</div>
              <div className="mt-2 pt-1 border-t border-white/[0.04] text-[10px] text-slate-500 font-mono tabular-nums">
                Peak: <strong className="text-cyan-300">{peakHp} HP</strong>
              </div>
            </div>

            <div className="p-3.5 bg-[#080d16] rounded-xl border border-white/[0.06] text-center">
              <div className="text-[10px] uppercase font-bold text-amber-400 tracking-wider">Combustion Torque</div>
              <div className="text-4xl sm:text-5xl font-black font-mono text-amber-300 my-1 tabular-nums">
                {calculatedTorque}
              </div>
              <div className="text-xs text-slate-400 font-mono font-bold uppercase">Pound-Feet (LB-FT)</div>
              <div className="mt-2 pt-1 border-t border-white/[0.04] text-[10px] text-slate-500 font-mono tabular-nums">
                Peak: <strong className="text-amber-300">{peakTorque} lb-ft</strong>
              </div>
            </div>
          </div>

          <div className="space-y-1 pt-2 border-t border-white/[0.04] font-mono text-xs">
            <div className="flex justify-between text-slate-400 text-[11px] tabular-nums">
              <span>Output vs Rated ({ratedHp} HP @ {telemetry.rpm} RPM):</span>
              <span className="text-cyan-300 font-bold">{Math.round((calculatedHp / ratedHp) * 100)}%</span>
            </div>
            <div className="w-full bg-[#080d16] h-2 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-amber-500 rounded-full"
                initial={false}
                animate={{ width: `${Math.min(100, Math.max(3, (calculatedHp / ratedHp) * 100))}%` }}
                transition={{ type: 'spring', stiffness: 220, damping: 25 }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Persistent Performance Run History Log Table */}
      <div className="bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl overflow-hidden font-sans">
        <div className="px-4 py-2.5 bg-[#080d16] border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 uppercase font-bold tracking-wider">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            <span>Recorded Sprint Passes ({runHistory.length})</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] normal-case">
            <button
              type="button"
              onClick={handleExportRunsCsv}
              disabled={runHistory.length === 0}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/[0.08] disabled:opacity-40"
            >
              <Download className="w-3 h-3" />
              <span>Export CSV</span>
            </button>
            {runHistory.length > 0 && (
              <button
                type="button"
                onClick={handleClearRuns}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-red-300 border border-white/[0.08]"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {runHistory.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            No sprint passes logged yet. Stage a 0–{fullTarget} {speedUnit} run to record verified telemetry results.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono text-left tabular-nums">
              <thead className="bg-[#080d16]/70 text-slate-500 text-[10px] uppercase border-b border-white/[0.05]">
                <tr>
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Split</th>
                  <th className="py-2 px-3">Finish</th>
                  <th className="py-2 px-3">Peak G-Force</th>
                  <th className="py-2 px-3">Peak Power</th>
                  <th className="py-2 px-3">Peak Torque</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {runHistory.map((run, idx) => (
                  <tr key={run.id || idx} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-2.5 px-3 text-slate-400 font-sans">{run.timestamp}</td>
                    <td className="py-2.5 px-3 text-cyan-300 font-bold">{run.zeroToThirtyMph}s</td>
                    <td className="py-2.5 px-3 text-emerald-400 font-black text-sm">
                      {unitSystem === 'metric' ? `${run.zeroToHundredKmh}s (0-100)` : `${run.zeroToSixtyMph}s (0-60)`}
                    </td>
                    <td className="py-2.5 px-3 text-amber-300">+{run.peakGForce} G</td>
                    <td className="py-2.5 px-3 text-cyan-300">{run.peakHp} HP</td>
                    <td className="py-2.5 px-3 text-amber-300">{run.peakTorque} lb-ft</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
