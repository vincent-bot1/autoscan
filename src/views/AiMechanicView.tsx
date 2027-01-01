/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AIDiagnosticReport, FreezeFrameData, LiveTelemetryPIDs, OwnerComplaintRecord, RepairStepStatus, SafetyRecallRecord, VehicleProfile } from '../types/obd';
import { resolveApiUrl, triggerHapticFeedback } from '../services/nativeAndroidBridge';
import { lookupDtcInfo } from '../services/dtcDecoder';
import { sharedStorage } from '../services/storageService';
import {
  Sparkles,
  Wrench,
  AlertOctagon,
  Clock,
  RotateCcw,
  Zap,
  Compass,
  MessageSquare,
  Send,
  Bot,
  HelpCircle,
  Volume2,
  VolumeX,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';

interface AiMechanicViewProps {
  activeReport: AIDiagnosticReport | null;
  aiError?: string | null;
  isLoading: boolean;
  onRunDiagnosis: (codes: string[]) => Promise<void>;
  availableDtcCodes: string[];
  vehicle: VehicleProfile;
  freezeFrame?: FreezeFrameData;
  telemetry: LiveTelemetryPIDs;
  initialDtcInput?: string;
}

export const AiMechanicView: React.FC<AiMechanicViewProps> = ({
  activeReport,
  aiError,
  isLoading,
  onRunDiagnosis,
  availableDtcCodes,
  vehicle,
  freezeFrame,
  telemetry,
  initialDtcInput = '',
}) => {
  const [selectedTab, setSelectedTab] = useState<'root_causes' | 'multimeter' | 'diy_guide' | 'drive_cycle' | 'recalls'>('root_causes');
  const [customCodesInput, setCustomCodesInput] = useState(initialDtcInput);

  React.useEffect(() => {
    if (initialDtcInput) {
      setCustomCodesInput(initialDtcInput);
    }
  }, [initialDtcInput]);

  // Interactive Repair Checklist State (persisted per vehicle + active DTCs)
  const checklistKey = activeReport
    ? `${vehicle.id}_${activeReport.dtcCodes.slice().sort().join('-')}`
    : `${vehicle.id}_default`;
  const [stepStatuses, setStepStatuses] = useState<Record<string, RepairStepStatus>>({});

  React.useEffect(() => {
    setStepStatuses(sharedStorage.getRepairChecklist(checklistKey));
  }, [checklistKey]);

  const handleSetStepStatus = (stepKey: string, nextStatus: RepairStepStatus) => {
    triggerHapticFeedback(14);
    setStepStatuses((prev) => {
      const updated = { ...prev, [stepKey]: prev[stepKey] === nextStatus ? 'pending' : nextStatus };
      sharedStorage.saveRepairChecklist(checklistKey, updated);
      return updated;
    });
  };

  // Live NHTSA Safety Recalls & Owner Complaints State
  const [recalls, setRecalls] = useState<SafetyRecallRecord[]>([]);
  const [complaints, setComplaints] = useState<OwnerComplaintRecord[]>([]);
  const [recallsLoading, setRecallsLoading] = useState(false);
  const [recallsError, setRecallsError] = useState<string | null>(null);
  const [recallsLoadedFor, setRecallsLoadedFor] = useState<string | null>(null);

  const vehicleRecallKey = `${vehicle.year}-${vehicle.make}-${vehicle.model}`;
  const loadRecalls = React.useCallback(async () => {
    setRecallsLoading(true);
    setRecallsError(null);
    try {
      const qs = `make=${encodeURIComponent(vehicle.make)}&model=${encodeURIComponent(vehicle.model)}&year=${encodeURIComponent(String(vehicle.year))}`;
      const [recRes, compRes] = await Promise.all([
        fetch(resolveApiUrl(`/api/recalls?${qs}`)),
        fetch(resolveApiUrl(`/api/complaints?${qs}`)),
      ]);
      const recData = await recRes.json();
      if (!recRes.ok) {
        throw new Error(recData.error || `Recalls service returned HTTP ${recRes.status}`);
      }
      setRecalls(Array.isArray(recData.recalls) ? recData.recalls : []);

      if (compRes.ok) {
        const compData = await compRes.json();
        setComplaints(Array.isArray(compData.complaints) ? compData.complaints : []);
      }
      setRecallsLoadedFor(vehicleRecallKey);
    } catch (err: unknown) {
      setRecallsError(err instanceof Error ? err.message : String(err));
    } finally {
      setRecallsLoading(false);
    }
  }, [vehicle.make, vehicle.model, vehicle.year, vehicleRecallKey]);

  React.useEffect(() => {
    if (selectedTab === 'recalls' && recallsLoadedFor !== vehicleRecallKey && !recallsLoading) {
      void loadRecalls();
    }
  }, [selectedTab, recallsLoadedFor, vehicleRecallKey, recallsLoading, loadRecalls]);

  // Interactive technician Q&A state
  const [chatMessages, setChatMessages] = useState<Array<{ id: string; role: 'user' | 'model'; text: string; time: string }>>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Diagnostic Copilot online. Ask technical questions regarding trouble codes, torque specs, multimeter probing points, or drive cycle procedures for this vehicle.',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Stop any active speech on unmount
  React.useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleVoice = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    if (!activeReport) return;

    const topCause = activeReport.rootCauseProbabilities[0];
    const textToSpeak = `Diagnostic evaluation for ${vehicle.year} ${vehicle.make} ${vehicle.model}. Active trouble codes: ${activeReport.dtcCodes.join(', ')}. ${activeReport.summary}. Primary probable cause: ${topCause?.cause || 'Mechanical fault'} at ${topCause?.probabilityPct || 0} percent probability. Immediate recommendation: ${activeReport.severityAssessment.immediateAction}.`;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.rate = 1.02;
    utterance.pitch = 1.0;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleManualAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    const codes = customCodesInput
      .split(/[\s,]+/)
      .map(c => c.trim().toUpperCase())
      .filter(c => c.length >= 4);

    if (codes.length > 0) {
      onRunDiagnosis(codes);
    }
  };

  const handleSendChat = async (questionText?: string) => {
    const q = (questionText || chatInput).trim();
    if (!q || isChatLoading) return;

    const userMsg = {
      id: Math.random().toString(36).substring(2, 9),
      role: 'user' as const,
      text: q,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setChatMessages(prev => [...prev, userMsg]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const res = await fetch(resolveApiUrl('/api/ai/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          dtcCodes: availableDtcCodes,
          vehicle,
          freezeFrame,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.details || data.error || `HTTP ${res.status}`);
      }
      const modelAnswer = data.answer || 'No response returned from diagnostic service.';

      setChatMessages(prev => [
        ...prev,
        {
          id: Math.random().toString(36).substring(2, 9),
          role: 'model',
          text: modelAnswer,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const offlineDetails = availableDtcCodes
        .map(code => {
          const info = lookupDtcInfo(code);
          const causes = info.possibleCauses?.length ? info.possibleCauses.join(', ') : 'Inspect circuit wiring and sensor feed';
          return `• ${code} (${info.description}): Likely causes — ${causes}`;
        })
        .join('\n');

      const offlineTip = `Cloud AI Unavailable (${errMsg}).\n\nOffline SAE Reference Summary${offlineDetails ? `:\n${offlineDetails}` : ': Connect to cellular/Wi-Fi internet after disconnecting from WiFi_OBDII for interactive AI guidance.'}`;

      setChatMessages(prev => [
        ...prev,
        {
          id: Math.random().toString(36).substring(2, 9),
          role: 'model',
          text: offlineTip,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Header Card */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <Sparkles className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">
                  Diagnostic Copilot &amp; Engineering Analysis
                </h2>
                <span className="text-slate-600" aria-hidden="true">&bull;</span>
                <span className="text-xs text-slate-400 font-mono">
                  Gemini Interactions API
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Multi-PID anomaly correlation, probable root-cause rankings, and multimeter testing specifications
              </p>
            </div>
          </div>

          {availableDtcCodes.length > 0 && (
            <button
              onClick={() => onRunDiagnosis(availableDtcCodes)}
              disabled={isLoading}
              className="flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg font-bold text-xs text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-colors shadow-sm disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                  <span>Synthesizing Telemetry...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Diagnose Active Codes ({availableDtcCodes.join(', ')})</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Manual Code Input Bar */}
      <form onSubmit={handleManualAnalyze} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-[#0d121d] rounded-xl border border-white/[0.07]">
        <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
          Target Trouble Code:
        </span>
        <div className="flex items-center gap-2 flex-1">
          <input
            type="text"
            value={customCodesInput}
            onChange={e => setCustomCodesInput(e.target.value)}
            placeholder="e.g. P0300, P0171, P0420..."
            className="flex-1 min-w-0 bg-[#080d16] text-white font-mono text-xs px-3 py-2.5 min-h-[40px] rounded-lg border border-white/[0.1] focus:outline-none focus:border-cyan-500 uppercase tracking-wider"
          />
          <button
            type="submit"
            disabled={isLoading || !customCodesInput.trim()}
            className="px-4 py-2 min-h-[40px] bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-semibold border border-white/[0.08] transition-colors disabled:opacity-50 shrink-0"
          >
            Analyze
          </button>
        </div>
      </form>

      {/* Transparent AI Error & Offline SAE Reference Fallback */}
      {aiError && !isLoading && (
        <div className="p-4 rounded-2xl bg-[#0d121d] border border-amber-500/40 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-semibold text-amber-300">
                  Cloud AI Diagnosis Unavailable — Showing Offline SAE Reference
                </div>
                <p className="text-slate-400 font-mono">{aiError}</p>
              </div>
            </div>
            {availableDtcCodes.length > 0 && (
              <button
                type="button"
                onClick={() => onRunDiagnosis(availableDtcCodes)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/[0.08] text-xs font-semibold shrink-0"
              >
                Retry AI
              </button>
            )}
          </div>

          {availableDtcCodes.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.05]">
              {availableDtcCodes.map(code => {
                const info = lookupDtcInfo(code);
                return (
                  <div key={code} className="p-3 rounded-xl bg-[#080d16] border border-white/[0.05] text-xs space-y-1.5">
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-bold text-cyan-400">{code}</span>
                      <span className="text-slate-400">{info.urgency || info.severity}</span>
                    </div>
                    <div className="font-semibold text-slate-200">{info.description}</div>
                    {info.possibleCauses && info.possibleCauses.length > 0 && (
                      <ul className="list-disc list-inside text-slate-400 space-y-0.5">
                        {info.possibleCauses.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Loading state skeleton */}
      {isLoading && (
        <div className="p-10 rounded-2xl bg-[#0d121d] border border-white/[0.07] flex flex-col items-center justify-center space-y-3 text-center">
          <div className="w-10 h-10 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin" />
          <div>
            <h4 className="text-sm font-semibold text-white">Synthesizing Diagnostic Telemetry</h4>
            <p className="text-xs text-slate-400 mt-1 max-w-md">
              Correlating fuel trim drift, freeze-frame snapshot parameters, and vehicle sensor thresholds...
            </p>
          </div>
        </div>
      )}

      {/* Active AI Diagnostic Report Display */}
      {activeReport && !isLoading && (
        <div className="space-y-4">
          <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/[0.04]">
              <div className="flex items-center gap-2 text-xs font-mono">
                <span className="font-bold text-cyan-400">
                  CODES: {activeReport.dtcCodes.join(', ')}
                </span>
                <span className="text-slate-600" aria-hidden="true">&bull;</span>
                <span className="text-slate-300 font-sans">
                  {vehicle.year} {vehicle.make} {vehicle.model}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    isSpeaking
                      ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-white/[0.08]'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-amber-400" />
                      <span>Stop Voice</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Spoken Briefing</span>
                    </>
                  )}
                </button>

                <span className={`text-xs font-mono font-semibold ${
                  activeReport.severityAssessment.level === 'Critical' || activeReport.severityAssessment.level === 'Severe'
                    ? 'text-red-400'
                    : 'text-amber-400'
                }`}>
                  {activeReport.severityAssessment.level} Risk
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-200 leading-relaxed font-sans">
              {activeReport.summary}
            </p>

            <div className="p-3 rounded-xl bg-[#080d16] border border-white/[0.04] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-slate-500 uppercase block font-medium">MIL Behavior</span>
                <span className="text-white font-mono font-semibold">{activeReport.severityAssessment.milState}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 uppercase block font-medium">Catalytic Converter Risk</span>
                <span className={`font-mono font-semibold ${activeReport.severityAssessment.catalyticRisk ? 'text-red-400' : 'text-emerald-400'}`}>
                  {activeReport.severityAssessment.catalyticRisk ? 'High (Unburnt Fuel Hazard)' : 'Nominal'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 uppercase block font-medium">Immediate Action</span>
                <span className="text-amber-300 font-medium">{activeReport.severityAssessment.immediateAction}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0d121d] rounded-xl border border-white/[0.07] overflow-x-auto no-scrollbar text-xs font-medium">
            {[
              { id: 'root_causes', label: 'Root Causes', icon: AlertOctagon },
              { id: 'multimeter', label: 'Sensor Tests', icon: Zap },
              { id: 'diy_guide', label: 'Repair Checklist', icon: Wrench },
              { id: 'drive_cycle', label: 'Drive Cycle', icon: Compass },
              { id: 'recalls', label: 'NHTSA Recalls', icon: ShieldAlert },
            ].map(tab => {
              const Icon = tab.icon;
              const isActive = selectedTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setSelectedTab(tab.id as typeof selectedTab)}
                  className={`flex-1 flex items-center justify-center gap-2 min-h-[40px] py-2 px-3 rounded-lg whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-slate-800 text-white font-semibold shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {selectedTab === 'root_causes' && (
            <div className="space-y-3">
              {activeReport.rootCauseProbabilities.map((cause, index) => (
                <div key={index} className="p-4 bg-[#0d121d] rounded-xl border border-white/[0.07] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">
                      {index + 1}. {cause.cause}
                    </span>
                    <span className="text-xs font-mono font-bold text-cyan-400 tabular-nums">
                      {cause.probabilityPct}% Probability
                    </span>
                  </div>
                  <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                    <div className="h-full bg-cyan-400 rounded-full" style={{ width: `${cause.probabilityPct}%` }} />
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed font-sans">{cause.description}</p>
                  {cause.symptoms && cause.symptoms.length > 0 && (
                    <div className="pt-2 border-t border-white/[0.04] flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                      <span className="text-slate-500 text-[11px] font-medium mr-1">Observed Symptoms:</span>
                      {cause.symptoms.map((s, idx) => (
                        <span key={idx} className="text-slate-300 font-mono text-[11px] after:content-['·'] after:ml-1.5 after:text-slate-600 last:after:content-none">
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {selectedTab === 'multimeter' && (
            <div className="space-y-3">
              {activeReport.sensorTestingGuidelines.map((sensor, index) => (
                <div key={index} className="p-4 bg-[#0d121d] rounded-xl border border-white/[0.07] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-400" />
                      <h4 className="text-xs font-semibold text-white uppercase tracking-wider">{sensor.sensorName}</h4>
                    </div>
                    <span className="text-xs font-mono text-cyan-400">{sensor.testType}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                    <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                      <span className="text-[10px] text-slate-500 uppercase block font-sans">Multimeter Test Spec</span>
                      <span className="text-amber-300 font-bold">{sensor.multimeterSpec}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                      <span className="text-[10px] text-slate-500 uppercase block font-sans">Wire Color &amp; Pinout</span>
                      <span className="text-slate-200 font-semibold">{sensor.wireColorOrPin}</span>
                    </div>
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-xs text-slate-300 font-sans">
                    {sensor.testSteps.map((step, idx) => (
                      <li key={idx} className="leading-relaxed">{step}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}

          {selectedTab === 'diy_guide' && (() => {
            const totalSteps = activeReport.diyRepairGuide.length;
            const completedCount = activeReport.diyRepairGuide.filter((st) => {
              const s = stepStatuses[`diy-${st.stepNumber}`];
              return s === 'pass' || s === 'skipped';
            }).length;
            const failedCount = activeReport.diyRepairGuide.filter(
              (st) => stepStatuses[`diy-${st.stepNumber}`] === 'fail'
            ).length;
            const pct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;

            return (
              <div className="space-y-3">
                {/* Checklist Progress & Live PID Verification Strip */}
                <div className="p-4 bg-[#0d121d] rounded-xl border border-white/[0.07] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">
                      Interactive Repair Checklist Progress
                    </span>
                    <span className="font-mono text-cyan-400 tabular-nums">
                      {completedCount}/{totalSteps} Done ({pct}%)
                      {failedCount > 0 ? ` • ${failedCount} Failed` : ''}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#080d16] overflow-hidden border border-white/[0.06]">
                    <div
                      className="h-full bg-emerald-400 rounded-full transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums pt-1">
                    <div className="p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
                      <span className="text-[10px] text-slate-500 block">Live RPM</span>
                      <span className="text-white font-bold">{telemetry.rpm.toLocaleString()}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
                      <span className="text-[10px] text-slate-500 block">STFT / LTFT</span>
                      <span className="text-amber-300 font-bold">{telemetry.stft1}% / {telemetry.ltft1}%</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
                      <span className="text-[10px] text-slate-500 block">Coolant</span>
                      <span className="text-cyan-300 font-bold">{telemetry.coolantTemp}&deg;C</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
                      <span className="text-[10px] text-slate-500 block">Battery</span>
                      <span className="text-emerald-400 font-bold">{telemetry.batteryVoltage.toFixed(1)}V</span>
                    </div>
                  </div>
                </div>

                {activeReport.diyRepairGuide.map((step, index) => {
                  const key = `diy-${step.stepNumber}`;
                  const status = stepStatuses[key] || 'pending';
                  return (
                    <div
                      key={index}
                      className={`p-4 bg-[#0d121d] rounded-xl border space-y-2.5 transition-colors ${
                        status === 'pass'
                          ? 'border-emerald-500/40'
                          : status === 'fail'
                          ? 'border-red-500/40'
                          : 'border-white/[0.07]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
                        <div className="flex items-center gap-2">
                          <span className={`w-5 h-5 rounded-md border flex items-center justify-center font-bold text-xs font-mono ${
                            status === 'pass'
                              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                              : status === 'fail'
                              ? 'bg-red-500/20 text-red-400 border-red-500/40'
                              : 'bg-slate-800 text-cyan-400 border-white/[0.08]'
                          }`}>
                            {step.stepNumber}
                          </span>
                          <h4 className={`text-xs font-semibold ${status === 'pass' ? 'text-emerald-300' : 'text-white'}`}>
                            {step.title}
                          </h4>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1 mr-1">
                            <Clock className="w-3 h-3 text-cyan-400" />
                            ~{step.estimatedTimeMinutes}m
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSetStepStatus(key, 'pass')}
                            className={`px-2.5 py-1 min-h-[30px] rounded-md border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                              status === 'pass'
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                : 'bg-[#080d16] text-slate-300 border-white/[0.08] hover:border-emerald-500/40'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Pass</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetStepStatus(key, 'fail')}
                            className={`px-2.5 py-1 min-h-[30px] rounded-md border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                              status === 'fail'
                                ? 'bg-red-500 text-white border-red-400'
                                : 'bg-[#080d16] text-slate-300 border-white/[0.08] hover:border-red-500/40'
                            }`}
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Fail</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed font-sans">{step.instructions}</p>
                      {step.safetyWarning && (
                        <div className="p-2.5 rounded-lg bg-red-950/30 border border-red-500/30 text-xs text-red-300 flex items-start gap-2 font-sans">
                          <AlertOctagon className="w-3.5 h-3.5 text-red-400 mt-0.5 shrink-0" />
                          <span><strong>Safety Warning:</strong> {step.safetyWarning}</span>
                        </div>
                      )}
                      {step.toolsNeeded && step.toolsNeeded.length > 0 && (
                        <div className="pt-2 border-t border-white/[0.04] flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                          <span className="text-slate-500 text-[11px] font-medium mr-1">Tools Required:</span>
                          {step.toolsNeeded.map((t, idx) => (
                            <span key={idx} className="text-slate-300 font-mono text-[11px] after:content-['·'] after:ml-1.5 after:text-slate-600 last:after:content-none">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {selectedTab === 'recalls' && (
            <div className="p-4 bg-[#0d121d] rounded-xl border border-white/[0.07] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                    US DOT NHTSA Safety Recalls ({vehicle.year} {vehicle.make} {vehicle.model})
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => void loadRecalls()}
                  disabled={recallsLoading}
                  className="px-3 py-1.5 min-h-[34px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-xs text-cyan-300 font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${recallsLoading ? 'animate-spin' : ''}`} />
                  <span>{recallsLoading ? 'Checking...' : 'Refresh Recalls'}</span>
                </button>
              </div>

              {recallsError && (
                <div className="p-3 rounded-lg bg-red-950/30 border border-red-500/30 text-xs text-red-300 font-mono">
                  {recallsError}
                </div>
              )}

              {!recallsLoading && !recallsError && recalls.length === 0 && (
                <div className="p-4 rounded-lg bg-[#080d16] border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>No open NHTSA safety recall records returned for {vehicle.year} {vehicle.make} {vehicle.model}.</span>
                </div>
              )}

              <div className="space-y-2.5">
                {recalls.map((rec) => (
                  <div key={rec.nhtsaCampaignNumber} className="p-3.5 rounded-lg bg-[#080d16] border border-white/[0.06] space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-amber-400">
                        Campaign #{rec.nhtsaCampaignNumber}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {rec.reportReceivedDate}
                      </span>
                    </div>
                    <div className="font-semibold text-white">{rec.component}</div>
                    <p className="text-slate-300 leading-relaxed">{rec.summary}</p>
                    {rec.remedy && (
                      <div className="pt-2 border-t border-white/[0.04] text-emerald-300">
                        <strong className="text-emerald-400">Remedy:</strong> {rec.remedy}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {complaints.length > 0 && (
                <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                    Reported Owner Complaints ({complaints.length} recent ODI entries)
                  </h5>
                  {complaints.slice(0, 8).map((c) => (
                    <div key={c.odiNumber} className="p-3 rounded-lg bg-[#080d16] border border-white/[0.05] space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="text-cyan-400 font-bold">ODI #{c.odiNumber} &bull; {c.component}</span>
                        <span className="text-slate-400">{c.dateOfIncident}</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed line-clamp-3">{c.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {selectedTab === 'drive_cycle' && (
            <div className="p-4 bg-[#0d121d] rounded-xl border border-white/[0.07] space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-white/[0.04]">
                <Compass className="w-4 h-4 text-cyan-400" />
                <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                  OBD-II I/M Readiness Monitor Drive Cycle Procedure
                </h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-sans">
                {activeReport.postRepairDriveCycle.summary}
              </p>
              <div className="space-y-2">
                {activeReport.postRepairDriveCycle.steps.map((st, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04] text-xs">
                    <span className="w-5 h-5 rounded bg-slate-800 text-cyan-400 flex items-center justify-center font-bold text-[10px] shrink-0 font-mono">
                      {idx + 1}
                    </span>
                    <span className="text-slate-300 leading-relaxed font-sans">{st}</span>
                  </div>
                ))}
              </div>
              <div className="p-3 rounded-lg bg-[#080d16] border border-white/[0.04] text-xs text-slate-300 font-sans">
                <strong className="block mb-0.5 text-amber-300">Emissions Monitor Readiness Tip:</strong>
                {activeReport.postRepairDriveCycle.monitorsResetAdvice}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Master Technician Q&A Section */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Technical Q&amp;A Console
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            {vehicle.year} {vehicle.make} {vehicle.model}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
          <span className="text-slate-500 text-[11px] font-medium shrink-0">Quick Questions:</span>
          {[
            'What are the spark plug torque specs?',
            'How do I test fuel rail pressure on this engine?',
            'Can I drive with this code active?',
            'Which fuse powers the O2 heater circuit?',
          ].map((promptText, idx) => (
            <button
              key={idx}
              onClick={() => handleSendChat(promptText)}
              disabled={isChatLoading}
              className="px-2.5 py-1.5 min-h-[34px] rounded-md bg-[#080d16] hover:bg-slate-800 text-slate-300 hover:text-white border border-white/[0.06] transition-colors whitespace-nowrap text-xs"
            >
              {promptText}
            </button>
          ))}
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto p-2.5 rounded-xl bg-[#080d16] border border-white/[0.04]">
          {chatMessages.map(msg => (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 p-2.5 rounded-lg text-xs ${
                msg.role === 'user'
                  ? 'bg-slate-800 text-slate-100 ml-3 sm:ml-6'
                  : 'bg-[#0d121d] border border-white/[0.04] text-slate-200 mr-3 sm:mr-6'
              }`}
            >
              <div className={`p-1 rounded shrink-0 mt-0.5 ${
                msg.role === 'user' ? 'bg-cyan-500/20 text-cyan-400' : 'bg-slate-800 text-slate-400'
              }`}>
                {msg.role === 'user' ? <HelpCircle className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                  <span className="font-semibold">{msg.role === 'user' ? 'Technician' : 'Diagnostic Engine'}</span>
                  <span>{msg.time}</span>
                </div>
                <div className="whitespace-pre-line leading-relaxed text-xs font-sans">
                  {msg.text}
                </div>
              </div>
            </div>
          ))}

          {isChatLoading && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.04] text-slate-400 text-xs">
              <RotateCcw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
              <span>Reviewing OEM technical service bulletins &amp; specifications...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={e => {
            e.preventDefault();
            handleSendChat();
          }}
          className="flex items-center gap-2 pt-1"
        >
          <input
            type="text"
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            placeholder="Ask a technical repair or testing question..."
            disabled={isChatLoading}
            className="flex-1 bg-[#080d16] text-white font-sans text-xs px-3 py-2 min-h-[40px] rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={isChatLoading || !chatInput.trim()}
            className="flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-lg transition-colors shadow-sm"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>

      {/* Empty State */}
      {!activeReport && !isLoading && !aiError && (
        <div className="p-12 bg-[#0d121d] rounded-2xl border border-white/[0.07] text-center space-y-2">
          <div className="p-3 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 w-fit mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-semibold text-white">No Diagnostic Report Active</h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Run an ECU scan in the Diagnostics tab, select &quot;Diagnose&quot; on any trouble code, or enter a DTC above to generate multi-PID root cause and multimeter repair procedures.
          </p>
        </div>
      )}
    </div>
  );
};
