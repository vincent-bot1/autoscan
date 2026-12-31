/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { AppSettings, LiveTelemetryPIDs } from '../types/obd';
import { convertSpeed, convertTempC, speedUnitLabel, tempUnitLabel } from '../utils/units';
import {
  lockScreenOrientation,
  releaseScreenWakeLock,
  requestScreenWakeLock,
  triggerHapticFeedback,
  unlockScreenOrientation,
} from '../services/nativeAndroidBridge';
import {
  AlertTriangle,
  FlipHorizontal2,
  Maximize2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface WindshieldHudModalProps {
  isOpen: boolean;
  onClose: () => void;
  telemetry: LiveTelemetryPIDs;
  settings: AppSettings;
  isConnected: boolean;
}

function playAlertTone(kind: 'thermal' | 'voltage' | 'redline') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'thermal' ? 'sawtooth' : 'sine';
    osc.frequency.value = kind === 'redline' ? 1080 : kind === 'thermal' ? 880 : 620;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
    setTimeout(() => {
      void ctx.close();
    }, 300);
  } catch {
    // Non-fatal if autoplay policy blocks audio before user interaction
  }
}

export const WindshieldHudModal: React.FC<WindshieldHudModalProps> = ({
  isOpen,
  onClose,
  telemetry,
  settings,
  isConnected,
}) => {
  const [mirrored, setMirrored] = useState(true);
  const [audioAlerts, setAudioAlerts] = useState(true);
  const [hudColor, setHudColor] = useState<'cyan' | 'emerald' | 'amber'>('emerald');
  const [wakeActive, setWakeActive] = useState(false);
  const lastAlertRef = useRef<number>(0);

  const isOverheating = telemetry.coolantTemp >= settings.coolantAlertC;
  const isLowVoltage = telemetry.rpm > 450 && telemetry.batteryVoltage <= settings.lowVoltageThresholdV;
  const isRedline = telemetry.rpm >= settings.redlineRpm;
  const hasCriticalAlert = isConnected && (isOverheating || isLowVoltage || isRedline);

  // Manage Screen Wake Lock + optional landscape orientation while HUD is open
  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    requestScreenWakeLock().then((ok) => {
      if (mounted) setWakeActive(ok);
    });
    void lockScreenOrientation('landscape');

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      mounted = false;
      window.removeEventListener('keydown', handleKey);
      void releaseScreenWakeLock();
      unlockScreenOrientation();
    };
  }, [isOpen, onClose]);

  // Audible & haptic threshold alerts with 4-second cooldown
  useEffect(() => {
    if (!isOpen || !hasCriticalAlert) return;
    const now = Date.now();
    if (now - lastAlertRef.current < 4000) return;
    lastAlertRef.current = now;
    triggerHapticFeedback([60, 40, 60]);
    if (audioAlerts) {
      playAlertTone(isOverheating ? 'thermal' : isLowVoltage ? 'voltage' : 'redline');
    }
  }, [isOpen, hasCriticalAlert, audioAlerts, isOverheating, isLowVoltage, isRedline]);

  if (!isOpen) return null;

  const speedVal = Math.round(convertSpeed(telemetry.speed, settings.unitSystem));
  const coolantVal = Math.round(convertTempC(telemetry.coolantTemp, settings.unitSystem));
  const rpmRatio = Math.min(1, Math.max(0, telemetry.rpm / Math.max(1000, settings.redlineRpm)));
  const segmentCount = 24;
  const activeSegments = Math.round(rpmRatio * segmentCount);

  const primaryText =
    hudColor === 'cyan'
      ? 'text-cyan-400'
      : hudColor === 'amber'
      ? 'text-amber-400'
      : 'text-emerald-400';

  const activeAlertLabels: string[] = [];
  if (isOverheating) activeAlertLabels.push(`OVERHEAT ${coolantVal}${tempUnitLabel(settings.unitSystem)}`);
  if (isLowVoltage) activeAlertLabels.push(`LOW BATT ${telemetry.batteryVoltage.toFixed(1)}V`);
  if (isRedline) activeAlertLabels.push(`SHIFT ${telemetry.rpm} RPM`);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Windshield HUD Mode"
      className="fixed inset-0 z-50 bg-black flex flex-col justify-between p-4 sm:p-6 select-none"
    >
      {/* Top Unmirrored Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 z-10 border-b border-white/[0.08] pb-3">
        <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
          <Maximize2 className="w-4 h-4 text-emerald-400" />
          <span className="font-semibold text-white uppercase tracking-wider">Windshield HUD</span>
          {wakeActive && (
            <span className="text-[11px] text-emerald-400 hidden sm:inline">Screen Awake</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {(['emerald', 'cyan', 'amber'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setHudColor(c);
                triggerHapticFeedback(10);
              }}
              aria-label={`HUD color ${c}`}
              className={`w-7 h-7 rounded-md border transition-colors ${
                c === 'emerald'
                  ? 'bg-emerald-500'
                  : c === 'cyan'
                  ? 'bg-cyan-400'
                  : 'bg-amber-400'
              } ${hudColor === c ? 'border-white ring-2 ring-white/40' : 'border-transparent opacity-60'}`}
            />
          ))}

          <button
            type="button"
            onClick={() => {
              setMirrored((v) => !v);
              triggerHapticFeedback(12);
            }}
            className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              mirrored
                ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                : 'bg-slate-900 border-white/[0.1] text-slate-300'
            }`}
          >
            <FlipHorizontal2 className="w-4 h-4" />
            <span className="hidden sm:inline">{mirrored ? 'Mirrored' : 'Normal'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAudioAlerts((v) => !v);
              triggerHapticFeedback(12);
            }}
            className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              audioAlerts
                ? 'bg-slate-900 border-white/[0.12] text-emerald-300'
                : 'bg-slate-900 border-white/[0.1] text-slate-500'
            }`}
            aria-label={audioAlerts ? 'Mute HUD audio alerts' : 'Enable HUD audio alerts'}
          >
            {audioAlerts ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/[0.12] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <X className="w-4 h-4" />
            <span>Exit</span>
          </button>
        </div>
      </div>

      {/* Main HUD Projection Surface (Horizontally Flipped when Mirrored) */}
      <div
        className={`flex-1 flex flex-col items-center justify-center gap-6 sm:gap-8 transition-transform duration-200 ${
          mirrored ? '-scale-x-100' : ''
        }`}
      >
        {/* Shift Light / RPM Segmented Bar */}
        <div className="w-full max-w-3xl space-y-2">
          <div className="grid grid-cols-24 gap-1 sm:gap-1.5 h-6 sm:h-8" style={{ gridTemplateColumns: `repeat(${segmentCount}, minmax(0, 1fr))` }}>
            {Array.from({ length: segmentCount }).map((_, idx) => {
              const lit = idx < activeSegments;
              const isDanger = idx >= segmentCount - 5;
              const isWarn = idx >= segmentCount - 10 && !isDanger;
              const colorClass = lit
                ? isDanger
                  ? 'bg-red-500'
                  : isWarn
                  ? 'bg-amber-400'
                  : hudColor === 'cyan'
                  ? 'bg-cyan-400'
                  : hudColor === 'amber'
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
                : 'bg-white/[0.08]';
              return <div key={idx} className={`rounded-sm ${colorClass}`} />;
            })}
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm font-mono text-slate-400 tabular-nums">
            <span>0</span>
            <span className={`font-bold text-base sm:text-xl ${isRedline ? 'text-red-400' : primaryText}`}>
              {telemetry.rpm.toLocaleString()} RPM
            </span>
            <span className="text-red-400/90">{settings.redlineRpm.toLocaleString()}</span>
          </div>
        </div>

        {/* Center Oversized Velocity Readout */}
        <div className="text-center">
          <div
            className={`text-[7rem] sm:text-[10rem] md:text-[12rem] font-black leading-none tracking-tight font-mono tabular-nums ${
              hasCriticalAlert && isRedline ? 'text-red-500' : primaryText
            }`}
          >
            {speedVal}
          </div>
          <div className="text-lg sm:text-2xl font-mono font-bold tracking-[0.25em] uppercase text-white/80 mt-1">
            {speedUnitLabel(settings.unitSystem)}
          </div>
        </div>

        {/* Critical Alert Banner */}
        {activeAlertLabels.length > 0 && (
          <div className="px-5 py-2.5 rounded-xl bg-red-600/25 border-2 border-red-500 flex items-center gap-3 text-red-300 font-mono font-bold text-base sm:text-xl tracking-wider">
            <AlertTriangle className="w-6 h-6 text-red-400 shrink-0" />
            <span>{activeAlertLabels.join('  •  ')}</span>
          </div>
        )}

        {/* Secondary Thermal & Electrical Readouts */}
        <div className="w-full max-w-3xl grid grid-cols-3 gap-4 sm:gap-8 text-center font-mono tabular-nums pt-2 border-t border-white/[0.12]">
          <div>
            <div className="text-xs uppercase tracking-widest text-slate-500">Coolant</div>
            <div
              className={`text-2xl sm:text-4xl font-bold mt-1 ${
                isOverheating ? 'text-red-500' : primaryText
              }`}
            >
              {coolantVal}&deg;{tempUnitLabel(settings.unitSystem)}
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-widest text-slate-500">Battery</div>
            <div
              className={`text-2xl sm:text-4xl font-bold mt-1 ${
                isLowVoltage ? 'text-amber-400' : primaryText
              }`}
            >
              {telemetry.batteryVoltage.toFixed(1)}V
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-widest text-slate-500">Load</div>
            <div className={`text-2xl sm:text-4xl font-bold mt-1 ${primaryText}`}>
              {telemetry.engineLoad}%
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
