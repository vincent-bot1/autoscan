/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  BatteryHealthResult,
  DTCFault,
  EmissionsReadinessSummary,
  InspectionAuditMetrics,
  Mode06TestResult,
  VehicleProfile,
} from '../types/obd';
import { computePrePurchaseHealthScore, formatBuyerSummaryText } from '../utils/healthScore';
import { resolveApiUrl, triggerHapticFeedback } from '../services/nativeAndroidBridge';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';

interface PrePurchaseScorecardProps {
  vehicle: VehicleProfile;
  protocol: string;
  activeDTCs: DTCFault[];
  pendingDTCs: DTCFault[];
  permanentDTCs: DTCFault[];
  readiness?: EmissionsReadinessSummary | null;
  inspectionAudit?: InspectionAuditMetrics | null;
  mode06Results?: Mode06TestResult[];
  batteryHealth?: BatteryHealthResult;
}

export const PrePurchaseScorecard: React.FC<PrePurchaseScorecardProps> = ({
  vehicle,
  protocol,
  activeDTCs,
  pendingDTCs,
  permanentDTCs,
  readiness,
  inspectionAudit,
  mode06Results = [],
  batteryHealth,
}) => {
  const [recallCount, setRecallCount] = useState<number>(0);
  const [recallStatus, setRecallStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [copied, setCopied] = useState(false);

  // Fetch live NHTSA recall count for active vehicle model year
  useEffect(() => {
    let active = true;
    setRecallStatus('loading');
    const url = resolveApiUrl(
      `/api/recalls?make=${encodeURIComponent(vehicle.make)}&model=${encodeURIComponent(vehicle.model)}&year=${encodeURIComponent(String(vehicle.year))}`
    );
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (!active) return;
        const count = typeof data.count === 'number' ? data.count : Array.isArray(data.recalls) ? data.recalls.length : 0;
        setRecallCount(count);
        setRecallStatus('loaded');
      })
      .catch(() => {
        if (!active) return;
        setRecallCount(0);
        setRecallStatus('error');
      });
    return () => {
      active = false;
    };
  }, [vehicle.make, vehicle.model, vehicle.year]);

  const report = useMemo(
    () =>
      computePrePurchaseHealthScore({
        activeDTCs,
        pendingDTCs,
        permanentDTCs,
        readiness,
        inspectionAudit,
        mode06Results,
        batteryHealth,
        recallCount,
      }),
    [activeDTCs, pendingDTCs, permanentDTCs, readiness, inspectionAudit, mode06Results, batteryHealth, recallCount]
  );

  const handleCopySummary = async () => {
    const text = formatBuyerSummaryText(vehicle, report, protocol);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      triggerHapticFeedback(15);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const verdictStyle =
    report.verdict === 'BUY'
      ? {
          border: 'border-emerald-500/40',
          scoreText: 'text-emerald-400',
          bar: 'bg-emerald-400',
          icon: <ShieldCheck className="w-5 h-5 text-emerald-400" />,
        }
      : report.verdict === 'CAUTION'
      ? {
          border: 'border-amber-500/40',
          scoreText: 'text-amber-400',
          bar: 'bg-amber-400',
          icon: <AlertTriangle className="w-5 h-5 text-amber-400" />,
        }
      : {
          border: 'border-red-500/45',
          scoreText: 'text-red-400',
          bar: 'bg-red-500',
          icon: <ShieldAlert className="w-5 h-5 text-red-400" />,
        };

  const categoryRows = [
    { label: 'Fault Codes', score: report.categoryScores.faults },
    { label: 'Reset Audit', score: report.categoryScores.audit },
    { label: 'Emissions', score: report.categoryScores.emissions },
    { label: 'Mode $06', score: report.categoryScores.mode06 },
    { label: '12V System', score: report.categoryScores.electrical },
    { label: recallStatus === 'loading' ? 'Recalls (...)' : 'Recalls', score: report.categoryScores.recalls },
  ];

  return (
    <div className={`p-4 bg-[#0d121d] rounded-2xl border ${verdictStyle.border} shadow-xl space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.05]">
        <div className="flex items-center gap-3">
          {verdictStyle.icon}
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Pre-Purchase Health Scorecard
              </h3>
              <span className="text-slate-600" aria-hidden="true">&bull;</span>
              <span className={`font-mono font-black text-xs ${verdictStyle.scoreText}`}>
                {report.verdict}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">{report.summary}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right font-mono tabular-nums">
            <div className={`text-3xl font-black leading-none ${verdictStyle.scoreText}`}>
              {report.score}
              <span className="text-sm text-slate-500 font-semibold">/100</span>
            </div>
            {report.estNegotiationMaxUsd > 0 && (
              <div className="text-[10px] text-amber-300 mt-1">
                Leverage: ${report.estNegotiationMinUsd.toLocaleString()}&ndash;${report.estNegotiationMaxUsd.toLocaleString()}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-xs font-semibold text-cyan-300 flex items-center gap-1.5 transition-colors shrink-0"
          >
            {copied ? <ClipboardCheck className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy Summary'}</span>
          </button>
        </div>
      </div>

      {/* Category Score Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs font-mono tabular-nums">
        {categoryRows.map((c) => (
          <div key={c.label} className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05] space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-400 uppercase font-sans font-semibold">{c.label}</span>
              <span className={c.score >= 80 ? 'text-emerald-400 font-bold' : c.score >= 55 ? 'text-amber-400 font-bold' : 'text-red-400 font-bold'}>
                {c.score}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className={`h-full rounded-full ${c.score >= 80 ? 'bg-emerald-400' : c.score >= 55 ? 'bg-amber-400' : 'bg-red-500'}`}
                style={{ width: `${Math.max(4, c.score)}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Deductions Breakdown */}
      {report.deductions.length > 0 ? (
        <div className="space-y-1.5">
          {report.deductions.map((d, idx) => (
            <div
              key={`${d.category}-${idx}`}
              className="flex items-start justify-between gap-3 px-3 py-2 rounded-lg bg-[#080d16] border border-white/[0.04] text-xs"
            >
              <div className="min-w-0">
                <span className="font-mono text-[10px] uppercase text-slate-400 mr-2">[{d.category}]</span>
                <span className="text-slate-200">{d.reason}</span>
              </div>
              <span
                className={`font-mono font-bold text-[11px] shrink-0 tabular-nums ${
                  d.severity === 'high' ? 'text-red-400' : d.severity === 'moderate' ? 'text-amber-400' : 'text-cyan-400'
                }`}
              >
                -{d.points} pts
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="px-3 py-2.5 rounded-lg bg-[#080d16] border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>No point deductions detected across trouble codes, reset audit, readiness, Mode $06, electrical health, or recalls.</span>
        </div>
      )}
    </div>
  );
};
