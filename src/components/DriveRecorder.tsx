/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { DriveLogFrame, DriveLogSession, LiveTelemetryPIDs, UnitSystem } from '../types/obd';
import { sharedStorage } from '../services/storageService';
import { convertSpeed, convertTempC, speedUnitLabel, tempUnitLabel } from '../utils/units';
import { triggerHapticFeedback } from '../services/nativeAndroidBridge';
import {
  CircleDot,
  Download,
  Pause,
  Play,
  Square,
  Trash2,
  Clock,
  Activity,
} from 'lucide-react';

interface DriveRecorderProps {
  telemetry: LiveTelemetryPIDs;
  isConnected: boolean;
  vehicleId: string;
  unitSystem: UnitSystem;
}

const MAX_RING_FRAMES = 600;

export const DriveRecorder: React.FC<DriveRecorderProps> = ({
  telemetry,
  isConnected,
  vehicleId,
  unitSystem,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [sessionLabel, setSessionLabel] = useState('');
  const [liveFrames, setLiveFrames] = useState<DriveLogFrame[]>([]);
  const [savedLogs, setSavedLogs] = useState<DriveLogSession[]>(() =>
    sharedStorage.getDriveLogs(vehicleId)
  );
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [replayIndex, setReplayIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    setSavedLogs(sharedStorage.getDriveLogs(vehicleId));
  }, [vehicleId]);

  // Append telemetry sample while recording (ring buffer capped at MAX_RING_FRAMES)
  useEffect(() => {
    if (!isRecording || !isConnected) return;
    const frame: DriveLogFrame = {
      t: Date.now() - startTimeRef.current,
      rpm: telemetry.rpm,
      speed: telemetry.speed,
      coolantTemp: telemetry.coolantTemp,
      engineLoad: telemetry.engineLoad,
      throttle: telemetry.throttle,
      stft1: telemetry.stft1,
      ltft1: telemetry.ltft1,
      batteryVoltage: telemetry.batteryVoltage,
      mafAirFlow: telemetry.mafAirFlow,
    };
    setLiveFrames((prev) => {
      const next = [...prev, frame];
      return next.length > MAX_RING_FRAMES ? next.slice(next.length - MAX_RING_FRAMES) : next;
    });
  }, [telemetry, isRecording, isConnected]);

  const activeReplayLog = savedLogs.find((s) => s.id === selectedLogId) || savedLogs[0] || null;

  // Replay scrubber playback timer
  useEffect(() => {
    if (!isPlaying || !activeReplayLog || activeReplayLog.frames.length < 2) return;
    const timer = setInterval(() => {
      setReplayIndex((idx) => {
        if (idx + 1 >= activeReplayLog.frames.length) {
          setIsPlaying(false);
          return idx;
        }
        return idx + 1;
      });
    }, 220);
    return () => clearInterval(timer);
  }, [isPlaying, activeReplayLog]);

  const handleStart = () => {
    triggerHapticFeedback(20);
    startTimeRef.current = Date.now();
    setLiveFrames([]);
    setIsPlaying(false);
    setIsRecording(true);
  };

  const handleStopAndSave = () => {
    triggerHapticFeedback([15, 25, 15]);
    setIsRecording(false);
    if (liveFrames.length === 0) return;

    const peakRpm = Math.max(...liveFrames.map((f) => f.rpm));
    const peakSpeedKmh = Math.max(...liveFrames.map((f) => f.speed));
    const peakCoolantC = Math.max(...liveFrames.map((f) => f.coolantTemp));
    const avgLoadPct = Math.round(
      liveFrames.reduce((acc, f) => acc + f.engineLoad, 0) / liveFrames.length
    );
    const minVoltage = Math.min(...liveFrames.map((f) => f.batteryVoltage));
    const durationMs = liveFrames[liveFrames.length - 1].t;

    const label =
      sessionLabel.trim() ||
      `Drive Log ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

    const session: DriveLogSession = {
      id: `drive-${Date.now()}`,
      vehicleId,
      label,
      startedAt: new Date(startTimeRef.current).toISOString(),
      durationMs,
      frameCount: liveFrames.length,
      peakRpm,
      peakSpeedKmh,
      peakCoolantC,
      avgLoadPct,
      minVoltage,
      frames: liveFrames,
    };

    sharedStorage.saveDriveLog(session);
    const refreshed = sharedStorage.getDriveLogs(vehicleId);
    setSavedLogs(refreshed);
    setSelectedLogId(session.id);
    setReplayIndex(0);
    setSessionLabel('');
    setLiveFrames([]);
  };

  const handleDeleteLog = (id: string) => {
    sharedStorage.deleteDriveLog(id);
    const refreshed = sharedStorage.getDriveLogs(vehicleId);
    setSavedLogs(refreshed);
    if (selectedLogId === id) {
      setSelectedLogId(refreshed[0]?.id || null);
      setReplayIndex(0);
      setIsPlaying(false);
    }
  };

  const handleDownloadCsv = (session: DriveLogSession) => {
    const csv = sharedStorage.exportDriveLogToCsv(session);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autoscan_drive_${session.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const replayFrame =
    activeReplayLog && activeReplayLog.frames.length > 0
      ? activeReplayLog.frames[Math.min(replayIndex, activeReplayLog.frames.length - 1)]
      : null;

  // Build normalized SVG polyline paths for Speed & RPM sparkline
  const buildPath = (frames: DriveLogFrame[], getter: (f: DriveLogFrame) => number, maxVal: number) => {
    if (frames.length < 2) return '';
    const w = 600;
    const h = 110;
    const safeMax = Math.max(1, maxVal);
    return frames
      .map((f, i) => {
        const x = (i / (frames.length - 1)) * w;
        const y = h - Math.min(1, Math.max(0, getter(f) / safeMax)) * (h - 12) - 6;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <div className="space-y-4">
      {/* Live Recorder Control Card */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl border ${isRecording ? 'bg-red-500/15 border-red-500/40 text-red-400' : 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400'}`}>
              <CircleDot className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                Live Drive Session Recorder
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                {isRecording
                  ? `Recording ${liveFrames.length}/${MAX_RING_FRAMES} samples (ring buffer)`
                  : 'Capture live PID streams locally for timeline replay and CSV export'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isRecording ? (
              <>
                <input
                  type="text"
                  value={sessionLabel}
                  onChange={(e) => setSessionLabel(e.target.value)}
                  placeholder="Trip name (optional)..."
                  className="bg-[#080d16] text-white text-xs px-3 py-2 min-h-[38px] rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={handleStart}
                  className="min-h-[38px] px-4 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CircleDot className="w-4 h-4" />
                  <span>Start Recording</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleStopAndSave}
                className="min-h-[38px] px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1.5"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop &amp; Save ({liveFrames.length})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Saved Replay Viewer */}
      {activeReplayLog ? (
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span>{activeReplayLog.label}</span>
              </h4>
              <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5 mt-0.5">
                <Clock className="w-3 h-3" />
                {(activeReplayLog.durationMs / 1000).toFixed(1)}s &bull; {activeReplayLog.frameCount} samples
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadCsv(activeReplayLog)}
                className="min-h-[36px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-xs text-emerald-300 font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteLog(activeReplayLog.id)}
                className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-red-950/60 border border-white/[0.08] text-slate-400 hover:text-red-300"
                aria-label="Delete drive log"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono tabular-nums">
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 uppercase block">Peak RPM</span>
              <span className="text-cyan-400 font-bold">{activeReplayLog.peakRpm.toLocaleString()}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 uppercase block">Peak Speed</span>
              <span className="text-white font-bold">
                {Math.round(convertSpeed(activeReplayLog.peakSpeedKmh, unitSystem))} {speedUnitLabel(unitSystem)}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 uppercase block">Peak Coolant</span>
              <span className="text-amber-300 font-bold">
                {Math.round(convertTempC(activeReplayLog.peakCoolantC, unitSystem))}&deg;{tempUnitLabel(unitSystem)}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 uppercase block">Avg Load</span>
              <span className="text-emerald-400 font-bold">{activeReplayLog.avgLoadPct}%</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 uppercase block">Min Voltage</span>
              <span className="text-slate-200 font-bold">{activeReplayLog.minVoltage.toFixed(1)}V</span>
            </div>
          </div>

          {/* Multi-Channel SVG Sparkline with Playhead */}
          <div className="p-3 rounded-xl bg-[#080d16] border border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span className="flex items-center gap-3">
                <span className="text-cyan-400">&#9632; RPM</span>
                <span className="text-emerald-400">&#9632; Speed</span>
                <span className="text-amber-400">&#9632; Load</span>
              </span>
              <span>Frame {replayIndex + 1} / {activeReplayLog.frames.length}</span>
            </div>
            <svg viewBox="0 0 600 110" className="w-full h-28 overflow-visible">
              <polyline
                fill="none"
                stroke="#06b6d4"
                strokeWidth="2"
                points={buildPath(activeReplayLog.frames, (f) => f.rpm, Math.max(4000, activeReplayLog.peakRpm))}
              />
              <polyline
                fill="none"
                stroke="#10b981"
                strokeWidth="1.75"
                points={buildPath(activeReplayLog.frames, (f) => f.speed, Math.max(60, activeReplayLog.peakSpeedKmh))}
              />
              <polyline
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.25"
                strokeDasharray="4 3"
                points={buildPath(activeReplayLog.frames, (f) => f.engineLoad, 100)}
              />
              {activeReplayLog.frames.length > 1 && (
                <line
                  x1={(replayIndex / (activeReplayLog.frames.length - 1)) * 600}
                  x2={(replayIndex / (activeReplayLog.frames.length - 1)) * 600}
                  y1={0}
                  y2={110}
                  stroke="#f8fafc"
                  strokeWidth="1.5"
                />
              )}
            </svg>

            {/* Timeline Scrubber */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="min-w-[38px] min-h-[38px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-cyan-300 flex items-center justify-center shrink-0"
                aria-label={isPlaying ? 'Pause replay' : 'Play replay'}
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, activeReplayLog.frames.length - 1)}
                value={replayIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setReplayIndex(parseInt(e.target.value, 10));
                }}
                className="flex-1 accent-cyan-400"
                aria-label="Replay timeline scrubber"
              />
            </div>

            {replayFrame && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 border-t border-white/[0.05] text-[11px] font-mono tabular-nums">
                <div><span className="text-slate-500 block text-[10px]">t</span><span className="text-white">{(replayFrame.t / 1000).toFixed(1)}s</span></div>
                <div><span className="text-slate-500 block text-[10px]">RPM</span><span className="text-cyan-400 font-bold">{replayFrame.rpm}</span></div>
                <div><span className="text-slate-500 block text-[10px]">Speed</span><span className="text-emerald-400 font-bold">{Math.round(convertSpeed(replayFrame.speed, unitSystem))} {speedUnitLabel(unitSystem)}</span></div>
                <div><span className="text-slate-500 block text-[10px]">Load</span><span className="text-amber-300">{replayFrame.engineLoad}%</span></div>
                <div><span className="text-slate-500 block text-[10px]">STFT/LTFT</span><span className="text-slate-200">{replayFrame.stft1}/{replayFrame.ltft1}%</span></div>
                <div><span className="text-slate-500 block text-[10px]">Batt</span><span className="text-emerald-300">{replayFrame.batteryVoltage.toFixed(1)}V</span></div>
              </div>
            )}
          </div>

          {/* Saved Trips Selector */}
          {savedLogs.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 text-xs">
              <span className="text-slate-500 font-mono text-[10px] uppercase shrink-0">Saved Trips:</span>
              {savedLogs.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedLogId(s.id);
                    setReplayIndex(0);
                    setIsPlaying(false);
                  }}
                  className={`px-3 py-1.5 min-h-[34px] rounded-lg border whitespace-nowrap font-mono text-[11px] transition-colors ${
                    activeReplayLog.id === s.id
                      ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                      : 'bg-[#080d16] border-white/[0.06] text-slate-400 hover:text-white'
                  }`}
                >
                  {s.label} ({s.frameCount})
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="p-8 rounded-2xl bg-[#0d121d] border border-white/[0.07] text-center text-xs text-slate-400">
          No drive recordings saved for this vehicle yet. Press <strong className="text-white">Start Recording</strong> while linked to capture a telemetry replay.
        </div>
      )}
    </div>
  );
};
