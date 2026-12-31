/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { ScanSessionRecord } from '../types/obd';
import { diffScanSessions } from '../utils/diagnosticWizards';
import { ArrowRightLeft, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';

interface ScanDiffCardProps {
  sessions: ScanSessionRecord[];
}

export const ScanDiffCard: React.FC<ScanDiffCardProps> = ({ sessions }) => {
  const [beforeId, setBeforeId] = useState<string>(sessions[1]?.id || '');
  const [afterId, setAfterId] = useState<string>(sessions[0]?.id || '');

  const effectiveBefore =
    sessions.find(s => s.id === beforeId) || sessions[1] || null;
  const effectiveAfter =
    sessions.find(s => s.id === afterId) || sessions[0] || null;

  const diff = useMemo(() => {
    if (!effectiveBefore || !effectiveAfter || effectiveBefore.id === effectiveAfter.id) {
      return null;
    }
    return diffScanSessions(effectiveBefore, effectiveAfter);
  }, [effectiveBefore, effectiveAfter]);

  if (sessions.length < 2) {
    return null;
  }

  const formatSessionLabel = (s: ScanSessionRecord) => {
    const dt = new Date(s.timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const tag = s.id.startsWith('pre-clear-backup') ? 'Pre-Clear' : 'Scan';
    return `${tag} • ${dt} (${s.dtcCount} DTCs)`;
  };

  return (
    <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Before &amp; After Scan Comparison Diff
          </h3>
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          Verify repairs &amp; cleared faults
        </span>
      </div>

      {/* Session Pickers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-mono">
        <div>
          <label className="text-[10px] text-slate-400 uppercase block mb-1">Baseline (Before)</label>
          <select
            value={effectiveBefore?.id || ''}
            onChange={e => setBeforeId(e.target.value)}
            className="w-full bg-[#080d16] text-slate-200 px-2.5 py-2 rounded-lg border border-white/[0.08]"
          >
            {sessions.map(s => (
              <option key={s.id} value={s.id}>
                {formatSessionLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[10px] text-slate-400 uppercase block mb-1">Follow-Up (After)</label>
          <select
            value={effectiveAfter?.id || ''}
            onChange={e => setAfterId(e.target.value)}
            className="w-full bg-[#080d16] text-slate-200 px-2.5 py-2 rounded-lg border border-white/[0.08]"
          >
            {sessions.map(s => (
              <option key={s.id} value={s.id}>
                {formatSessionLabel(s)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {diff ? (
        <div className="space-y-3">
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-emerald-500/20">
              <span className="text-[10px] text-slate-500 uppercase block">Resolved DTCs</span>
              <span className="text-lg font-bold text-emerald-400 tabular-nums">
                {diff.resolvedCodes.length}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-red-500/20">
              <span className="text-[10px] text-slate-500 uppercase block">New DTCs</span>
              <span className="text-lg font-bold text-red-400 tabular-nums">
                {diff.newCodes.length}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
              <span className="text-[10px] text-slate-500 uppercase block">Voltage Shift</span>
              <span className={`text-lg font-bold tabular-nums ${diff.voltageDeltaV >= 0 ? 'text-cyan-400' : 'text-amber-400'}`}>
                {diff.voltageDeltaV >= 0 ? '+' : ''}{diff.voltageDeltaV.toFixed(2)}V
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
              <span className="text-[10px] text-slate-500 uppercase block">MIL Status</span>
              <span className="text-xs font-bold text-white uppercase mt-1 block">
                {diff.milTransition === 'cleared'
                  ? 'Cleared'
                  : diff.milTransition === 'triggered'
                  ? 'Triggered'
                  : diff.milTransition === 'unchanged-on'
                  ? 'Remains ON'
                  : 'Remains OFF'}
              </span>
            </div>
          </div>

          {/* Code Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono">
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <div className="flex items-center gap-1.5 text-emerald-400 font-semibold mb-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Resolved</span>
              </div>
              <div className="text-slate-300">
                {diff.resolvedCodes.length > 0 ? diff.resolvedCodes.join(', ') : 'None'}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <div className="flex items-center gap-1.5 text-red-400 font-semibold mb-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Newly Appeared</span>
              </div>
              <div className="text-slate-300">
                {diff.newCodes.length > 0 ? diff.newCodes.join(', ') : 'None'}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <div className="flex items-center gap-1.5 text-amber-400 font-semibold mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Persistent</span>
              </div>
              <div className="text-slate-300">
                {diff.persistentCodes.length > 0 ? diff.persistentCodes.join(', ') : 'None'}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-500 font-mono py-2">
          Select two different scan sessions to compare fault and voltage changes.
        </p>
      )}
    </div>
  );
};
