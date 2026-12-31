/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { EmissionsReadinessSummary, LiveTelemetryPIDs, UnitSystem } from '../types/obd';
import { convertSpeed, convertTempC, speedUnitLabel, tempUnitLabel } from '../utils/units';
import { CheckCircle2, Circle, Gauge, Play, RotateCcw, Route } from 'lucide-react';

interface DriveCycleCoachProps {
  readiness?: EmissionsReadinessSummary | null;
  telemetry: LiveTelemetryPIDs;
  unitSystem: UnitSystem;
  isEmulator?: boolean;
  onCompleteDriveCycle?: () => Promise<void>;
}

interface CyclePhase {
  id: string;
  title: string;
  target: string;
  monitorsTargeted: string;
  check: (t: LiveTelemetryPIDs) => boolean;
}

const DRIVE_CYCLE_PHASES: CyclePhase[] = [
  {
    id: 'warmup',
    title: '1. Cold Start & Closed-Loop Warm-Up',
    target: 'Idle 2–3 min until coolant ≥ 75°C (167°F) & fuel tank 25–75%',
    monitorsTargeted: 'O2 Heater, Secondary Air, Fuel System',
    check: t => t.coolantTemp >= 75,
  },
  {
    id: 'accel',
    title: '2. Smooth Acceleration to Highway Speed',
    target: 'Accelerate gently to 88 km/h (55 MPH) at 25–50% throttle',
    monitorsTargeted: 'O2 Sensor, Misfire',
    check: t => t.speed >= 80 && t.throttle >= 20,
  },
  {
    id: 'cruise',
    title: '3. Steady-State 55 MPH Cruise',
    target: 'Hold 85–95 km/h (53–60 MPH) smoothly for 3 minutes',
    monitorsTargeted: 'Catalyst Efficiency (CAT), EVAP Purge',
    check: t => t.speed >= 82 && t.speed <= 102 && t.rpm >= 1500 && t.rpm <= 3000,
  },
  {
    id: 'decel',
    title: '4. Closed-Throttle Coastdown & Stop',
    target: 'Release throttle down to 32 km/h (20 MPH) without braking hard',
    monitorsTargeted: 'EGR / VVT Flow, Decel Fuel Cut',
    check: t => t.speed >= 20 && t.speed <= 45 && t.throttle <= 16,
  },
];

export const DriveCycleCoach: React.FC<DriveCycleCoachProps> = ({
  readiness,
  telemetry,
  unitSystem,
  isEmulator = false,
  onCompleteDriveCycle,
}) => {
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [isSimulating, setIsSimulating] = useState(false);

  // Auto-mark phases when live telemetry satisfies the target window
  useEffect(() => {
    setCompletedIds(prev => {
      let changed = false;
      const next = [...prev];
      for (const phase of DRIVE_CYCLE_PHASES) {
        if (!next.includes(phase.id) && phase.check(telemetry)) {
          next.push(phase.id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [telemetry]);

  const toggleManualPhase = (id: string) => {
    setCompletedIds(prev =>
      prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
    );
  };

  const handleSimulate = async () => {
    if (!onCompleteDriveCycle) return;
    setIsSimulating(true);
    try {
      await onCompleteDriveCycle();
      setCompletedIds(DRIVE_CYCLE_PHASES.map(p => p.id));
    } finally {
      setIsSimulating(false);
    }
  };

  const incompleteMonitors = readiness?.monitors.filter(m => m.supported && !m.ready) || [];
  const fuelLevelOk = telemetry.fuelLevel >= 15 && telemetry.fuelLevel <= 85;
  const pctComplete = Math.round((completedIds.length / DRIVE_CYCLE_PHASES.length) * 100);

  return (
    <div className="space-y-3">
      {/* Live telemetry strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Speed</span>
          <span className="text-white font-bold tabular-nums">
            {Math.round(convertSpeed(telemetry.speed, unitSystem))} {speedUnitLabel(unitSystem)}
          </span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Coolant</span>
          <span className={`font-bold tabular-nums ${telemetry.coolantTemp >= 75 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {Math.round(convertTempC(telemetry.coolantTemp, unitSystem))} {tempUnitLabel(unitSystem)}
          </span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Fuel Tank (EVAP)</span>
          <span className={`font-bold tabular-nums ${fuelLevelOk ? 'text-emerald-400' : 'text-amber-400'}`}>
            {Math.round(telemetry.fuelLevel)}% {fuelLevelOk ? 'OK' : '15–85% req'}
          </span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Cycle Progress</span>
          <span className="text-cyan-400 font-bold tabular-nums">{pctComplete}%</span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 rounded-full bg-[#080d16] border border-white/[0.05] overflow-hidden">
        <div
          className="h-full bg-cyan-400 transition-all duration-300"
          style={{ width: `${pctComplete}%` }}
        />
      </div>

      {/* Incomplete Monitors Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-300">
          <Route className="w-3.5 h-3.5 text-cyan-400" />
          {incompleteMonitors.length > 0 ? (
            <span>
              Monitors awaiting cycle:{' '}
              <strong className="font-mono text-amber-300">
                {incompleteMonitors.map(m => m.name).join(', ')}
              </strong>
            </span>
          ) : (
            <span className="text-emerald-400 font-medium">
              All supported emissions readiness monitors are Ready.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCompletedIds([])}
            className="flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/[0.08] text-[11px] font-mono"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          {isEmulator && onCompleteDriveCycle && (
            <button
              type="button"
              disabled={isSimulating}
              onClick={handleSimulate}
              className="flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] font-mono disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              <span>{isSimulating ? 'Running...' : 'Simulate Cycle'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Step Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {DRIVE_CYCLE_PHASES.map(phase => {
          const done = completedIds.includes(phase.id);
          return (
            <button
              key={phase.id}
              type="button"
              onClick={() => toggleManualPhase(phase.id)}
              className={`text-left p-3 rounded-xl border transition-colors ${
                done
                  ? 'bg-emerald-950/20 border-emerald-500/35'
                  : 'bg-[#080d16] border-white/[0.06] hover:border-cyan-500/30'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                  <span className={`text-xs font-semibold ${done ? 'text-emerald-300' : 'text-white'}`}>
                    {phase.title}
                  </span>
                </div>
                <Gauge className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 pl-6">{phase.target}</p>
              <div className="text-[10px] font-mono text-cyan-400/90 mt-1 pl-6">
                Targets: {phase.monitorsTargeted}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
