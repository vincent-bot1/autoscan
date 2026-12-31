/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { CanFramePacket, CustomPidDefinition } from '../types/obd';
import { sharedElmClient } from '../services/ELM327Client';
import { sharedStorage } from '../services/storageService';
import { evaluatePidFormula } from '../utils/units';
import {
  Radio,
  Send,
  Pause,
  Play,
  Trash2,
  Download,
  Filter,
  Binary,
  Layers,
  Sparkles,
  AlertCircle,
  Plus,
} from 'lucide-react';

interface CanBusSnifferProps {
  isConnected: boolean;
  onSendCommand?: (cmd: string) => Promise<string | void>;
}

export const CanBusSniffer: React.FC<CanBusSnifferProps> = ({
  isConnected,
  onSendCommand,
}) => {
  const [frames, setFrames] = useState<CanFramePacket[]>([]);
  const [isSniffing, setIsSniffing] = useState<boolean>(true);
  const [filterId, setFilterId] = useState<string>('ALL');
  const [customHexFilter, setCustomHexFilter] = useState<string>('');
  const [autoScroll, setAutoScroll] = useState<boolean>(true);

  const [customPids, setCustomPids] = useState<CustomPidDefinition[]>(() => sharedStorage.getCustomPids());
  const [selectedPid, setSelectedPid] = useState<CustomPidDefinition>(() => sharedStorage.getCustomPids()[0]);
  const [pidNameInput, setPidNameInput] = useState<string>(() => sharedStorage.getCustomPids()[0]?.name || 'Custom Sensor');
  const [pidCommandInput, setPidCommandInput] = useState<string>(() => sharedStorage.getCustomPids()[0]?.command || '2182');
  const [pidFormulaInput, setPidFormulaInput] = useState<string>(() => sharedStorage.getCustomPids()[0]?.formula || 'A - 40');
  const [pidUnitInput, setPidUnitInput] = useState<string>(() => sharedStorage.getCustomPids()[0]?.unit || '°C');
  const [isExecutingPid, setIsExecutingPid] = useState<boolean>(false);
  const [pidOutputResult, setPidOutputResult] = useState<{
    rawHex: string;
    decodedValue: string | number;
    timestamp: string;
  } | null>(null);
  const [pidExecutionError, setPidExecutionError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  // Subscribe to real ELM327Client CAN TX/RX frame events
  useEffect(() => {
    if (!isConnected || !isSniffing) return;

    const unsub = sharedElmClient.onCanFrame(frame => {
      setFrames(prev => [...prev.slice(-140), frame]);
    });

    return () => unsub();
  }, [isConnected, isSniffing]);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [frames, autoScroll]);

  const normalizedHexFilter = customHexFilter.trim().toUpperCase().replace(/^0X/, '');
  const filteredFrames = frames.filter(f => {
    const matchesNode = filterId === 'ALL' || f.id === filterId;
    const matchesHex = !normalizedHexFilter || f.id.toUpperCase().includes(normalizedHexFilter);
    return matchesNode && matchesHex;
  });

  const handleClearFrames = () => {
    setFrames([]);
  };

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const handleExportCanCsv = () => {
    if (filteredFrames.length === 0) return;
    const headers = 'Timestamp,Direction,CAN_ID,DLC,Source,Byte0,Byte1,Byte2,Byte3,Byte4,Byte5,Byte6,Byte7,RawHex,ASCII\n';
    const rows = filteredFrames.map(f => {
      const timeIso = new Date(f.timestamp).toISOString();
      const b = f.dataBytes;
      return [
        timeIso,
        f.direction || 'RX',
        f.id,
        f.dlc,
        f.source,
        b[0] ?? '',
        b[1] ?? '',
        b[2] ?? '',
        b[3] ?? '',
        b[4] ?? '',
        b[5] ?? '',
        b[6] ?? '',
        b[7] ?? '',
        f.rawHex,
        f.ascii,
      ]
        .map(escapeCsv)
        .join(',');
    }).join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `can_bus_capture_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectPreset = (preset: CustomPidDefinition) => {
    setSelectedPid(preset);
    setPidNameInput(preset.name);
    setPidCommandInput(preset.command);
    setPidFormulaInput(preset.formula);
    setPidUnitInput(preset.unit);
    setPidExecutionError(null);
  };

  const handleSaveCustomPid = () => {
    const cmd = pidCommandInput.trim().toUpperCase();
    const formula = pidFormulaInput.trim();
    if (!cmd || !formula) return;

    const newPid: CustomPidDefinition = {
      id: `user-pid-${Date.now()}`,
      name: pidNameInput.trim() || `Custom ${cmd}`,
      description: 'User-defined Mode 21/22 extended PID',
      command: cmd,
      unit: pidUnitInput.trim() || '',
      formula,
      isUserCreated: true,
    };

    const updated = sharedStorage.saveCustomPid(newPid);
    setCustomPids(updated);
    setSelectedPid(newPid);
  };

  const handleDeleteCustomPid = (id: string) => {
    const updated = sharedStorage.deleteCustomPid(id);
    setCustomPids(updated);
    if (selectedPid.id === id && updated.length > 0) {
      handleSelectPreset(updated[0]);
    }
  };

  const handleExecuteCustomPid = async () => {
    const cmd = pidCommandInput.trim().toUpperCase();
    if (!cmd) return;

    setIsExecutingPid(true);
    setPidExecutionError(null);

    try {
      let rawRes = '';
      if (onSendCommand) {
        const res = await onSendCommand(cmd);
        rawRes = typeof res === 'string' ? res : '';
      } else {
        rawRes = await sharedElmClient.sendCommand(cmd, 3000);
      }

      const clean = rawRes.replace(/[\r\n>]/g, '').trim();
      if (!clean || /NO DATA|ERROR|UNABLE|STOPPED/i.test(clean)) {
        setPidOutputResult(null);
        setPidExecutionError(`ECU returned "${clean || 'NO DATA'}" for command ${cmd}`);
        return;
      }

      const hexTokens = clean.split(/\s+/).filter(t => /^[0-9A-F]{2}$/i.test(t));
      const dataBytes = hexTokens.length >= 3
        ? hexTokens.slice(2).map(h => parseInt(h, 16))
        : hexTokens.map(h => parseInt(h, 16));

      if (dataBytes.length === 0) {
        setPidOutputResult(null);
        setPidExecutionError(`No decodable hex payload returned ("${clean}")`);
        return;
      }

      const calculated = evaluatePidFormula(pidFormulaInput, dataBytes);
      const rounded = Number.isInteger(calculated) ? calculated : calculated.toFixed(2);
      setPidOutputResult({
        rawHex: clean,
        decodedValue: `${rounded} ${pidUnitInput}`.trim(),
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setPidExecutionError(`Command execution error: ${msg}`);
    } finally {
      setIsExecutingPid(false);
    }
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Top Banner & Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <Binary className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                CAN Bus Frame Sniffer &amp; Custom PIDs
              </h3>
              <span className="text-slate-600" aria-hidden="true">&bull;</span>
              <span className={`text-[11px] font-mono font-bold ${isConnected ? 'text-purple-300' : 'text-slate-500'}`}>
                {isConnected ? 'Live Bus Stream' : 'Offline'}
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              Real ISO 15765-4 TX/RX frames (7DF/7E8/7E9) &amp; persistent Mode 21/22 decoder
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-mono">
            <span className="text-slate-400 text-[10px] uppercase font-bold flex items-center gap-1">
              <Filter className="w-3 h-3 text-purple-400" />
              Node:
            </span>
            <select
              value={filterId}
              onChange={e => setFilterId(e.target.value)}
              className="bg-[#080d16] text-slate-200 border border-white/[0.08] rounded-lg px-2.5 py-1.5 min-h-[36px] text-xs focus:outline-none focus:border-purple-500"
            >
              <option value="ALL">ALL Nodes (TX + RX)</option>
              <option value="7DF">7DF - Functional Request</option>
              <option value="7E8">7E8 - Engine Control (ECM)</option>
              <option value="7E9">7E9 - Transmission (TCM)</option>
              <option value="7EA">7EA - Chassis / ABS</option>
            </select>
            <input
              type="text"
              value={customHexFilter}
              onChange={e => setCustomHexFilter(e.target.value)}
              placeholder="Hex ID (e.g. 7E8)"
              aria-label="Filter by hex CAN ID"
              className="w-28 bg-[#080d16] text-slate-200 placeholder-slate-600 border border-white/[0.08] rounded-lg px-2 py-1.5 min-h-[36px] text-xs font-mono uppercase focus:outline-none focus:border-purple-500"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsSniffing(!isSniffing)}
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border text-xs font-bold transition-colors ${
              isSniffing
                ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                : 'bg-purple-950/60 text-purple-300 border-purple-500/40'
            }`}
            title={isSniffing ? 'Pause CAN bus capture' : 'Resume CAN bus capture'}
          >
            {isSniffing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleClearFrames}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/[0.08] text-xs font-semibold transition-colors"
            title="Clear capture buffer"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleExportCanCsv}
            disabled={filteredFrames.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-purple-300 border border-white/[0.08] text-xs font-semibold transition-colors disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV ({filteredFrames.length})</span>
          </button>
        </div>
      </div>

      {/* CAN Frame Traffic Table Card */}
      <div className="bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl overflow-hidden font-mono">
        <div className="px-4 py-2.5 bg-[#080d16] border-b border-white/[0.05] flex items-center justify-between text-[11px] text-slate-400 uppercase font-bold tracking-wider font-sans">
          <div className="flex items-center gap-2">
            <Radio className={`w-3.5 h-3.5 ${isSniffing ? 'text-purple-400' : 'text-slate-500'}`} />
            <span>Live CAN Bus Trace ({filteredFrames.length} frames)</span>
          </div>
          <label className="flex items-center gap-1.5 cursor-pointer font-mono text-[11px]">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={e => setAutoScroll(e.target.checked)}
              className="rounded border-slate-700 bg-slate-800 text-purple-500 focus:ring-0"
            />
            <span className="text-slate-400">Auto-Scroll</span>
          </label>
        </div>

        <div
          ref={scrollRef}
          className="h-64 overflow-y-auto p-2 divide-y divide-white/[0.04] text-xs font-mono space-y-1"
        >
          {filteredFrames.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-500 py-8">
              <Binary className="w-8 h-8 mb-2 opacity-40 text-purple-400" />
              <span>Awaiting live ELM327 TX/RX CAN frames...</span>
            </div>
          ) : (
            filteredFrames.map((frame, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 py-1.5 px-2 rounded hover:bg-slate-800/40 transition-colors items-center text-[11px] tabular-nums"
              >
                <div className="col-span-3 sm:col-span-2 text-slate-500 truncate">
                  {new Date(frame.timestamp).toLocaleTimeString()}.{String(frame.timestamp % 1000).padStart(3, '0')}
                </div>
                <div className="col-span-3 sm:col-span-2 flex items-center gap-1.5">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    frame.id === '7DF'
                      ? 'bg-slate-800 text-slate-300 border border-white/[0.08]'
                      : frame.id === '7E8'
                      ? 'bg-cyan-950 text-cyan-300 border border-cyan-800/50'
                      : 'bg-purple-950 text-purple-300 border border-purple-800/50'
                  }`}>
                    0x{frame.id}
                  </span>
                  <span className="text-[10px] text-slate-500 hidden sm:inline">
                    {frame.direction || 'RX'}
                  </span>
                </div>
                <div className="col-span-1 text-slate-400 text-center">[{frame.dlc}]</div>
                <div className="col-span-5 text-purple-300 tracking-wider font-semibold truncate">
                  {frame.rawHex}
                </div>
                <div className="hidden sm:block sm:col-span-2 text-slate-500 text-right font-mono truncate">
                  {frame.ascii}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Extended Custom PID Manager & Live Query Tool */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Extended Custom PID Manager &amp; Safe Formula Evaluator
              </h4>
              <p className="text-[11px] text-slate-400">
                Execute proprietary Mode 21/22 PIDs, parse bytes cleanly, and persist custom definitions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-[11px] font-mono">
            <span className="text-slate-500 uppercase font-bold shrink-0">Saved:</span>
            {customPids.map(preset => (
              <div
                key={preset.id}
                className={`flex items-center shrink-0 rounded-lg border transition-colors ${
                  selectedPid?.id === preset.id
                    ? 'bg-purple-950/70 text-purple-200 border-purple-500/60'
                    : 'bg-[#080d16] hover:bg-slate-800 text-slate-300 border-white/[0.06]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className="px-2.5 py-1.5 min-h-[34px] whitespace-nowrap flex items-center gap-1.5"
                >
                  <span>{preset.name.split(' ')[0]} ({preset.command})</span>
                </button>
                {preset.isUserCreated && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomPid(preset.id)}
                    className="pr-2.5 pl-1 py-1.5 min-h-[34px] text-slate-400 hover:text-red-400 transition-colors"
                    title="Delete custom PID"
                    aria-label={`Delete ${preset.name}`}
                  >
                    &times;
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <div>
            <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              PID Label
            </label>
            <input
              type="text"
              value={pidNameInput}
              onChange={e => setPidNameInput(e.target.value)}
              placeholder="e.g. Trans Temp"
              className="w-full bg-[#080d16] text-slate-200 border border-white/[0.08] rounded-lg px-3 py-2 min-h-[40px] text-xs focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              PID Command (Hex)
            </label>
            <input
              type="text"
              value={pidCommandInput}
              onChange={e => setPidCommandInput(e.target.value.toUpperCase())}
              placeholder="e.g. 2182"
              className="w-full bg-[#080d16] text-purple-300 font-mono border border-white/[0.08] rounded-lg px-3 py-2 min-h-[40px] text-xs focus:outline-none focus:border-purple-500 uppercase font-bold"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              Formula (Variables: A, B, C, D)
            </label>
            <input
              type="text"
              value={pidFormulaInput}
              onChange={e => setPidFormulaInput(e.target.value)}
              placeholder="e.g. A - 40 or ((A*256)+B)/10 - 40"
              className="w-full bg-[#080d16] text-cyan-300 font-mono border border-white/[0.08] rounded-lg px-3 py-2 min-h-[40px] text-xs focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
              Unit
            </label>
            <input
              type="text"
              value={pidUnitInput}
              onChange={e => setPidUnitInput(e.target.value)}
              placeholder="°C, %, kPa"
              className="w-full bg-[#080d16] text-white font-mono border border-white/[0.08] rounded-lg px-3 py-2 min-h-[40px] text-xs focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleSaveCustomPid}
            disabled={!pidCommandInput.trim() || !pidFormulaInput.trim()}
            className="flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5 text-cyan-400" />
            <span>Save PID Preset</span>
          </button>

          <button
            type="button"
            onClick={handleExecuteCustomPid}
            disabled={isExecutingPid || !pidCommandInput.trim()}
            className="flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider transition-colors shadow-sm"
          >
            {isExecutingPid ? <Sparkles className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Query ECU</span>
          </button>
        </div>

        {pidExecutionError && (
          <div className="p-3 rounded-lg bg-red-950/40 border border-red-500/30 text-red-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{pidExecutionError}</span>
          </div>
        )}

        {pidOutputResult && (
          <div className="p-3.5 rounded-xl bg-[#080d16] border border-purple-500/30 font-mono space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[10px] uppercase font-bold text-slate-400">
                Command Response &amp; Decoded Value
              </span>
              <span className="text-slate-500 text-[10px]">{pidOutputResult.timestamp}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.04]">
              <div>
                <span className="text-[10px] text-slate-500 block uppercase">Raw Hex Payload</span>
                <span className="text-purple-300 font-bold text-sm tracking-wider">{pidOutputResult.rawHex}</span>
              </div>

              <div className="text-right">
                <span className="text-[10px] text-slate-500 block uppercase">Decoded Result</span>
                <span className="text-2xl font-black text-emerald-400 tabular-nums">{pidOutputResult.decodedValue}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
