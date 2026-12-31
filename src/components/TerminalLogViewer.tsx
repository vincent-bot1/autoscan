/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { TerminalLogEntry } from '../types/obd';
import { Terminal, Send, Trash2, ArrowDownCircle, Filter } from 'lucide-react';

interface TerminalLogViewerProps {
  logs: TerminalLogEntry[];
  onSendCommand: (cmd: string) => Promise<string | void>;
  onClearLogs: () => void;
}

export const TerminalLogViewer: React.FC<TerminalLogViewerProps> = ({
  logs,
  onSendCommand,
  onClearLogs,
}) => {
  const [inputCmd, setInputCmd] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'TX' | 'RX'>('ALL');
  const [autoScroll, setAutoScroll] = useState(true);
  const logContainerRef = useRef<HTMLDivElement>(null);

  const quickCommands = ['ATI', 'ATRV', 'ATDP', '0100', '010C', '010D', '03', '07', '04'];

  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCmd.trim()) return;
    onSendCommand(inputCmd.trim().toUpperCase());
    setInputCmd('');
  };

  const handleQuickSend = (cmd: string) => {
    onSendCommand(cmd);
  };

  const filteredLogs = logs.filter(l => {
    if (filterType === 'ALL') return true;
    return l.direction === filterType;
  });

  return (
    <div className="flex flex-col h-full bg-[#070b12] rounded-2xl border border-slate-800 shadow-2xl overflow-hidden font-mono text-xs">
      {/* Terminal Title Bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-900 border-b border-slate-800">
        <div className="flex items-center gap-2 text-slate-300">
          <Terminal className="w-4 h-4 text-emerald-400" />
          <span className="font-semibold text-xs tracking-wide">ELM327 Raw Hex Traffic Stream</span>
          <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400">
            {logs.length} frames
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Filter dropdown */}
          <div className="flex items-center bg-slate-950 rounded border border-slate-800 px-1 py-0.5">
            <Filter className="w-3 h-3 text-slate-500 mr-1" />
            {(['ALL', 'TX', 'RX'] as const).map(type => (
              <button
                key={type}
                onClick={() => setFilterType(type)}
                className={`px-1.5 py-0.5 text-[9px] rounded font-bold uppercase transition-all ${
                  filterType === type ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          <button
            onClick={() => setAutoScroll(!autoScroll)}
            title={autoScroll ? 'Disable Auto-scroll' : 'Enable Auto-scroll'}
            className={`p-1 rounded ${autoScroll ? 'text-emerald-400 bg-emerald-950/40' : 'text-slate-500 hover:text-slate-300'}`}
          >
            <ArrowDownCircle className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onClearLogs}
            title="Clear Terminal Logs"
            className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Terminal Output Body */}
      <div
        ref={logContainerRef}
        className="flex-1 p-3 overflow-y-auto space-y-1 select-text bg-[#070b12]"
        style={{ minHeight: '260px', maxHeight: '360px' }}
      >
        {filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-slate-600">
            <Terminal className="w-8 h-8 mb-2 opacity-40" />
            <p>No hex frames transmitted yet. Connect or send a command.</p>
          </div>
        ) : (
          filteredLogs.map(entry => {
            const timeStr = new Date(entry.timestamp).toISOString().substring(11, 23);
            const isTx = entry.direction === 'TX';
            const isRx = entry.direction === 'RX';
            const isErr = entry.direction === 'ERR';

            return (
              <div
                key={entry.id}
                className={`flex items-start gap-2 py-0.5 px-1.5 rounded transition-colors ${
                  isTx
                    ? 'text-emerald-400 bg-emerald-950/10'
                    : isRx
                    ? 'text-cyan-300 bg-cyan-950/10'
                    : isErr
                    ? 'text-rose-400 bg-rose-950/20'
                    : 'text-amber-300/80 bg-amber-950/10'
                }`}
              >
                <span className="text-[10px] text-slate-600 select-none whitespace-nowrap">
                  {timeStr}
                </span>
                <span className={`text-[10px] font-bold px-1 rounded uppercase select-none ${
                  isTx
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : isRx
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : isErr
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}>
                  {entry.direction}
                </span>

                <div className="flex-1 break-all">
                  <span className="font-semibold">{entry.command}</span>
                  {entry.response && (
                    <span className="text-slate-300 ml-2">
                      &rarr; {entry.response}
                    </span>
                  )}
                  {entry.raw && (
                    <span className="text-slate-500 text-[10px] ml-2">
                      [raw: &quot;{entry.raw.replace(/[\r\n]/g, '\\r\\n')}&quot;]
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Command Chips */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900/60 border-t border-slate-800/80 overflow-x-auto text-[10px]">
        <span className="text-slate-500 text-[9px] uppercase font-bold tracking-wider mr-1">
          Quick:
        </span>
        {quickCommands.map(cmd => (
          <button
            key={cmd}
            onClick={() => handleQuickSend(cmd)}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-emerald-400 font-bold border border-slate-700/60 transition-colors whitespace-nowrap"
          >
            {cmd}
          </button>
        ))}
      </div>

      {/* Manual Command Input Form */}
      <form onSubmit={handleSubmit} className="flex items-center p-2 bg-slate-900 border-t border-slate-800">
        <span className="text-emerald-400 font-bold px-2 select-none">&gt;</span>
        <input
          type="text"
          value={inputCmd}
          onChange={e => setInputCmd(e.target.value)}
          placeholder="Send raw AT or OBD hex command (e.g. 010C, ATRV, 03)..."
          className="flex-1 bg-transparent text-slate-100 placeholder-slate-600 focus:outline-none text-xs font-mono"
        />
        <button
          type="submit"
          className="flex items-center gap-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold rounded-lg transition-colors text-xs ml-2"
        >
          <Send className="w-3 h-3" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
};
