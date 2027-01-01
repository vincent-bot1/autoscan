/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AlertLogEntry } from '../types/obd';
import { sharedStorage } from '../services/storageService';
import { AlertTriangle, Check, Download, Trash2, ShieldCheck } from 'lucide-react';

interface AlertHistoryPanelProps {
  vehicleId: string;
  revision?: number;
}

export const AlertHistoryPanel: React.FC<AlertHistoryPanelProps> = ({ vehicleId, revision = 0 }) => {
  const [logs, setLogs] = useState<AlertLogEntry[]>(() => sharedStorage.getAlertLogs(vehicleId));

  useEffect(() => {
    setLogs(sharedStorage.getAlertLogs(vehicleId));
  }, [vehicleId, revision]);

  const unackedCount = logs.filter(l => !l.acknowledged).length;

  const handleAcknowledge = (id: string) => {
    setLogs(sharedStorage.acknowledgeAlert(id, vehicleId));
  };

  const handleClear = () => {
    setLogs(sharedStorage.clearAlertLogs(vehicleId));
  };

  const handleExportCsv = () => {
    const csv = sharedStorage.exportAlertLogsToCsv(vehicleId);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autoscan-alerts-${vehicleId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 sm:p-5 bg-[#0d121d] rounded-2xl border border-white/[0.08] shadow-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span>Alert &amp; Threshold Event Log</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {logs.length} event{logs.length === 1 ? '' : 's'} recorded &middot; {unackedCount} unacknowledged
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {logs.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[34px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[34px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-950/60 border border-white/[0.08] text-slate-300 hover:text-red-300 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </>
          )}
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="p-5 rounded-xl bg-[#080d16] border border-white/[0.06] text-xs text-slate-400 flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>No threshold violations recorded yet. Coolant, voltage, fuel-trim, and MIL alerts log automatically during live drives.</span>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] rounded-xl bg-[#080d16] border border-white/[0.06] max-h-72 overflow-y-auto">
          {logs.map(entry => (
            <div
              key={entry.id}
              className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                entry.acknowledged ? 'opacity-65' : ''
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2">
                  <span
                    className={`font-mono font-bold text-[10px] ${
                      entry.severity === 'Critical' ? 'text-red-400' : 'text-amber-400'
                    }`}
                  >
                    {entry.severity}
                  </span>
                  <span className="font-semibold text-white">{entry.title}</span>
                  <span aria-hidden="true" className="text-slate-600">&middot;</span>
                  <span className="font-mono text-cyan-300 tabular-nums">{entry.measuredValue}</span>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    (limit {entry.thresholdValue})
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5 tabular-nums">
                  {new Date(entry.timestamp).toLocaleString()}
                </div>
              </div>

              {!entry.acknowledged && (
                <button
                  type="button"
                  onClick={() => handleAcknowledge(entry.id)}
                  className="min-h-[30px] px-2.5 py-1 rounded-md bg-slate-800 hover:bg-emerald-950/60 border border-white/[0.08] text-slate-200 hover:text-emerald-300 text-[10px] font-semibold flex items-center gap-1 transition-colors shrink-0"
                >
                  <Check className="w-3 h-3" />
                  <span>Ack</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
