/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState } from 'react';
import { LiveTelemetryPIDs } from '../types/obd';
import {
  Activity,
  Play,
  Pause,
  Download,
  RotateCcw,
} from 'lucide-react';

interface OscilloscopeGrapherProps {
  telemetry: LiveTelemetryPIDs;
  isConnected: boolean;
}

interface DataPoint {
  timestamp: number;
  o2Voltage: number;
  rpm: number;
  throttle: number;
  stft: number;
  maf: number;
}

export const OscilloscopeGrapher: React.FC<OscilloscopeGrapherProps> = ({
  telemetry,
  isConnected,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dataBufferRef = useRef<DataPoint[]>([]);

  const [isPaused, setIsPaused] = useState(false);
  const [visibleChannels, setVisibleChannels] = useState({
    o2: true,
    rpm: true,
    throttle: true,
    stft: false,
    maf: false,
  });

  const maxPoints = 300;

  useEffect(() => {
    if (isPaused || !isConnected) return;

    const point: DataPoint = {
      timestamp: Date.now(),
      o2Voltage: telemetry.o2Voltage1 ?? 0.45,
      rpm: telemetry.rpm,
      throttle: telemetry.throttle,
      stft: telemetry.stft1,
      maf: telemetry.mafAirFlow ?? 4.5,
    };

    dataBufferRef.current.push(point);
    if (dataBufferRef.current.length > maxPoints) {
      dataBufferRef.current.shift();
    }
  }, [telemetry, isPaused, isConnected]);

  useEffect(() => {
    let animId: number;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = canvas.width;
      const height = canvas.height;

      ctx.fillStyle = '#060a12';
      ctx.fillRect(0, 0, width, height);

      ctx.lineWidth = 1;
      ctx.strokeStyle = '#131e30';

      const hSteps = 8;
      for (let i = 1; i < hSteps; i++) {
        const y = (height / hSteps) * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const vSteps = 10;
      for (let i = 1; i < vSteps; i++) {
        const x = (width / vSteps) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      ctx.strokeStyle = '#1e293b';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const data = dataBufferRef.current;
      if (data.length < 2) {
        animId = requestAnimationFrame(render);
        return;
      }

      const stepX = width / (maxPoints - 1);

      const drawChannel = (
        getY: (p: DataPoint) => number,
        color: string,
        lineWidth: number = 2
      ) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        const offsetIndex = maxPoints - data.length;
        for (let i = 0; i < data.length; i++) {
          const x = (offsetIndex + i) * stepX;
          const y = getY(data[i]);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };

      if (visibleChannels.o2) {
        drawChannel(
          p => height - (Math.max(0, Math.min(1.0, p.o2Voltage)) * (height - 30) + 15),
          '#06b6d4',
          2.2
        );
      }

      if (visibleChannels.rpm) {
        drawChannel(
          p => height - (Math.max(0, Math.min(7000, p.rpm)) / 7000) * (height - 30) - 15,
          '#10b981',
          2
        );
      }

      if (visibleChannels.throttle) {
        drawChannel(
          p => height - (Math.max(0, Math.min(100, p.throttle)) / 100) * (height - 30) - 15,
          '#f59e0b',
          1.8
        );
      }

      if (visibleChannels.stft) {
        drawChannel(
          p => (height / 2) - ((p.stft / 25) * ((height - 40) / 2)),
          '#a855f7',
          2
        );
      }

      if (visibleChannels.maf) {
        drawChannel(
          p => height - (Math.max(0, Math.min(80, p.maf)) / 80) * (height - 30) - 15,
          '#f43f5e',
          1.8
        );
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [visibleChannels, maxPoints]);

  const handleExportCsv = () => {
    const data = dataBufferRef.current;
    if (data.length === 0) return;

    const headers = ['Timestamp', 'O2_Voltage_V', 'Engine_RPM', 'Throttle_Pct', 'STFT_Bank1_Pct', 'MAF_gps'];
    const rows = data.map(p => [
      new Date(p.timestamp).toISOString(),
      p.o2Voltage.toFixed(3),
      p.rpm,
      p.throttle,
      p.stft,
      p.maf.toFixed(2),
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Oscilloscope_Telemetry_Trace_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearBuffer = () => {
    dataBufferRef.current = [];
  };

  return (
    <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/[0.05]">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Multi-PID Waveform Oscilloscope
              </h4>
              <span className="text-slate-600" aria-hidden="true">&bull;</span>
              <span className="text-[11px] text-cyan-300 font-mono">
                60 FPS Canvas
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono">
              O2 closed-loop switching &bull; Transient throttle tip-in &bull; Ignition surge trace
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPaused(!isPaused)}
            className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg font-bold text-xs font-mono transition-colors border ${
              isPaused
                ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                : 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
            }`}
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{isPaused ? 'RESUME' : 'FREEZE'}</span>
          </button>

          <button
            type="button"
            onClick={handleClearBuffer}
            title="Clear oscilloscope buffer"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
            title="Export waveform points to CSV"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-[11px]">CSV Trace</span>
          </button>
        </div>
      </div>

      {/* Channel Toggles */}
      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
        <span className="text-slate-500 text-[10px] uppercase font-bold mr-1">Channels:</span>

        <button
          type="button"
          onClick={() => setVisibleChannels(c => ({ ...c, o2: !c.o2 }))}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border transition-colors tabular-nums ${
            visibleChannels.o2
              ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/50'
              : 'bg-[#080d16] text-slate-500 border-white/[0.06]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-cyan-400" />
          <span>O2 Sensor 1: {(telemetry.o2Voltage1 ?? 0.45).toFixed(3)}V</span>
        </button>

        <button
          type="button"
          onClick={() => setVisibleChannels(c => ({ ...c, rpm: !c.rpm }))}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border transition-colors tabular-nums ${
            visibleChannels.rpm
              ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/50'
              : 'bg-[#080d16] text-slate-500 border-white/[0.06]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>RPM: {telemetry.rpm}</span>
        </button>

        <button
          type="button"
          onClick={() => setVisibleChannels(c => ({ ...c, throttle: !c.throttle }))}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border transition-colors tabular-nums ${
            visibleChannels.throttle
              ? 'bg-amber-950/60 text-amber-300 border-amber-500/50'
              : 'bg-[#080d16] text-slate-500 border-white/[0.06]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          <span>Throttle: {telemetry.throttle}%</span>
        </button>

        <button
          type="button"
          onClick={() => setVisibleChannels(c => ({ ...c, stft: !c.stft }))}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border transition-colors tabular-nums ${
            visibleChannels.stft
              ? 'bg-purple-950/60 text-purple-300 border-purple-500/50'
              : 'bg-[#080d16] text-slate-500 border-white/[0.06]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-purple-400" />
          <span>STFT: {telemetry.stft1 > 0 ? `+${telemetry.stft1}%` : `${telemetry.stft1}%`}</span>
        </button>

        <button
          type="button"
          onClick={() => setVisibleChannels(c => ({ ...c, maf: !c.maf }))}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border transition-colors tabular-nums ${
            visibleChannels.maf
              ? 'bg-rose-950/60 text-rose-300 border-rose-500/50'
              : 'bg-[#080d16] text-slate-500 border-white/[0.06]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-rose-400" />
          <span>MAF: {(telemetry.mafAirFlow ?? 4.5).toFixed(1)} g/s</span>
        </button>
      </div>

      {/* Canvas Screen */}
      <div className="relative rounded-xl border border-white/[0.07] overflow-hidden bg-[#060a12]">
        <canvas
          ref={canvasRef}
          width={800}
          height={260}
          className="w-full h-[220px] sm:h-[260px] block cursor-crosshair"
        />

        <div className="absolute top-2 left-2 flex flex-col text-[10px] font-mono text-slate-500 pointer-events-none select-none">
          <span>0.9V / 7000 RPM / 100%</span>
          <span className="my-auto">0.45V / 3500 RPM / 50%</span>
          <span>0.1V / 0 RPM / 0%</span>
        </div>

        <div className="absolute bottom-2 right-2 flex items-center gap-2 text-[10px] font-mono pointer-events-none select-none">
          <span className={`w-2 h-2 rounded-full ${isPaused ? 'bg-amber-400' : 'bg-emerald-400'}`} />
          <span className="text-slate-400">{isPaused ? 'TRACE FROZEN' : 'SWEEP ACTIVE'}</span>
        </div>
      </div>
    </div>
  );
};
