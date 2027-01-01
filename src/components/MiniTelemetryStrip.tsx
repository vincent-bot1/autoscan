/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppSettings, LiveTelemetryPIDs } from '../types/obd';
import { convertSpeed, convertTempC, speedUnitLabel, tempUnitLabel } from '../utils/units';
import { Activity, AlertTriangle, ArrowRight } from 'lucide-react';

interface MiniTelemetryStripProps {
  telemetry: LiveTelemetryPIDs;
  settings: AppSettings;
  isConnected: boolean;
  alertCount: number;
  onOpenDashboard: () => void;
}

export const MiniTelemetryStrip: React.FC<MiniTelemetryStripProps> = ({
  telemetry,
  settings,
  isConnected,
  alertCount,
  onOpenDashboard,
}) => {
  if (!isConnected) return null;

  const isCoolantHot = telemetry.coolantTemp >= settings.coolantAlertC;
  const isVoltLow = telemetry.batteryVoltage > 0 && telemetry.batteryVoltage < settings.lowVoltageThresholdV;
  const displaySpeed = Math.round(convertSpeed(telemetry.speed, settings.unitSystem));
  const displayTemp = Math.round(convertTempC(telemetry.coolantTemp, settings.unitSystem));

  return (
    <button
      type="button"
      onClick={onOpenDashboard}
      className="w-full mb-4 px-3.5 py-2 rounded-xl bg-[#0d121d] hover:bg-[#121928] border border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs transition-colors text-left"
      aria-label="Return to live telemetry dashboard"
    >
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-cyan-400 font-semibold font-sans">
          <Activity className="w-3.5 h-3.5 shrink-0" />
          <span>Live</span>
        </span>
        <span className="text-slate-100 font-semibold">
          {telemetry.rpm.toLocaleString()} <span className="text-slate-500 font-normal">RPM</span>
        </span>
        <span className="text-slate-600" aria-hidden="true">&middot;</span>
        <span className="text-slate-100 font-semibold">
          {displaySpeed} <span className="text-slate-500 font-normal">{speedUnitLabel(settings.unitSystem)}</span>
        </span>
        <span className="text-slate-600" aria-hidden="true">&middot;</span>
        <span className={isCoolantHot ? 'text-red-400 font-bold' : 'text-slate-200 font-semibold'}>
          {displayTemp}{tempUnitLabel(settings.unitSystem)}
        </span>
        <span className="text-slate-600" aria-hidden="true">&middot;</span>
        <span className={isVoltLow ? 'text-amber-400 font-bold' : 'text-emerald-400 font-semibold'}>
          {telemetry.batteryVoltage.toFixed(1)}V
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {alertCount > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-amber-300">
            <AlertTriangle className="w-3 h-3 text-amber-400" />
            <span>{alertCount}</span>
          </span>
        )}
        <span className="text-[11px] font-medium text-cyan-400 inline-flex items-center gap-1">
          <span className="hidden sm:inline">Gauges</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </button>
  );
};
