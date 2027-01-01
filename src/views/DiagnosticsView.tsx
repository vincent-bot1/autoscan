/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  AIDiagnosticReport,
  BatteryHealthResult,
  DTCFault,
  EmissionsReadinessSummary,
  FreezeFrameData,
  InspectionAuditMetrics,
  LiveTelemetryPIDs,
  Mode06TestResult,
  UnitSystem,
  VehicleProfile,
} from '../types/obd';
import { ClearDtcModal } from '../components/ClearDtcModal';
import { DiagnosticReportModal } from '../components/DiagnosticReportModal';
import { WorkOrderModal } from '../components/WorkOrderModal';
import { PrePurchaseScorecard } from '../components/PrePurchaseScorecard';
import { DriveCycleCoach } from '../components/DriveCycleCoach';
import { BatteryLoadTestWizard } from '../components/BatteryLoadTestWizard';
import { FuelTrimTestWizard } from '../components/FuelTrimTestWizard';
import { MultiModuleScanner } from '../components/MultiModuleScanner';
import {
  convertDistanceKm,
  convertPressureKpa,
  convertSpeed,
  convertTempC,
  distanceUnitLabel,
  pressureUnitLabel,
  speedUnitLabel,
  tempUnitLabel,
} from '../utils/units';
import {
  Scan,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  RotateCcw,
  Activity,
  FileText,
  ChevronDown,
  ChevronUp,
  BatteryCharging,
  ShieldCheck,
  Compass,
  Wrench,
} from 'lucide-react';

interface DiagnosticsViewProps {
  activeDTCs: DTCFault[];
  pendingDTCs: DTCFault[];
  permanentDTCs: DTCFault[];
  freezeFrame?: FreezeFrameData;
  readiness?: EmissionsReadinessSummary | null;
  inspectionAudit?: InspectionAuditMetrics | null;
  mode06Results?: Mode06TestResult[];
  batteryHealth?: BatteryHealthResult;
  detectedProtocol?: string;
  unitSystem?: UnitSystem;
  isEmulator?: boolean;
  isScanning: boolean;
  onRunFullScan: () => Promise<void>;
  onExecuteMode04: () => Promise<{ success: boolean; response: string }>;
  onAnalyzeWithAi: (codes: string[]) => void;
  onCompleteDriveCycle?: () => Promise<void>;
  onResetBatteryHealth?: () => void;
  telemetry: LiveTelemetryPIDs;
  vehicleId: string;
  vehicle: VehicleProfile;
  aiReport?: AIDiagnosticReport | null;
  onSetEngineKoeo?: () => void;
}

export const DiagnosticsView: React.FC<DiagnosticsViewProps> = ({
  activeDTCs,
  pendingDTCs,
  permanentDTCs,
  freezeFrame,
  readiness,
  inspectionAudit,
  mode06Results = [],
  batteryHealth,
  detectedProtocol = 'ISO 15765-4 (CAN 11/500)',
  unitSystem = 'imperial',
  isEmulator = false,
  isScanning,
  onRunFullScan,
  onExecuteMode04,
  onAnalyzeWithAi,
  onCompleteDriveCycle,
  onResetBatteryHealth,
  telemetry,
  vehicleId,
  vehicle,
  aiReport,
  onSetEngineKoeo,
}) => {
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isWorkOrderOpen, setIsWorkOrderOpen] = useState(false);
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [isSimulatingDriveCycle, setIsSimulatingDriveCycle] = useState(false);
  const [activeWizard, setActiveWizard] = useState<'drive-cycle' | 'battery-load' | 'fuel-trim'>('drive-cycle');

  const totalFaults = activeDTCs.length + pendingDTCs.length + permanentDTCs.length;
  const allCodes = Array.from(new Set([
    ...activeDTCs.map(d => d.code),
    ...pendingDTCs.map(d => d.code),
    ...permanentDTCs.map(d => d.code),
  ]));

  const supportedMonitors = readiness?.monitors.filter(m => m.supported) || [];
  const verdict = readiness?.emissionsVerdict || (totalFaults > 0 ? 'FAIL' : 'PASS');

  const handleSimulateCycle = async () => {
    if (!onCompleteDriveCycle) return;
    setIsSimulatingDriveCycle(true);
    try {
      await onCompleteDriveCycle();
    } finally {
      setIsSimulatingDriveCycle(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Scanner Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-white tracking-tight">
              Diagnostic Trouble Code Scanner
            </h2>
            <span className="text-slate-600" aria-hidden="true">&bull;</span>
            <span className="text-xs text-slate-400 font-mono">
              Modes 01 &bull; 03 &bull; 07 &bull; 0A
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            ECU Service $03 (Stored), $07 (Pending), $0A (Permanent), and Mode $01/$09 Emissions Audit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onRunFullScan}
            disabled={isScanning}
            className={`flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg font-semibold text-xs tracking-wide transition-colors ${
              isScanning
                ? 'bg-cyan-800 text-cyan-200 cursor-wait'
                : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold shadow-sm'
            }`}
          >
            {isScanning ? (
              <>
                <RotateCcw className="w-4 h-4 animate-spin" />
                <span>Interrogating ECU...</span>
              </>
            ) : (
              <>
                <Scan className="w-4 h-4" />
                <span>Interrogate ECU</span>
              </>
            )}
          </button>

          <button
            onClick={() => setIsReportModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
          >
            <FileText className="w-4 h-4 text-cyan-400" />
            <span>Inspection Report</span>
          </button>

          <button
            onClick={() => setIsWorkOrderOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-xs font-semibold transition-colors"
          >
            <Wrench className="w-4 h-4 text-amber-400" />
            <span>Work Order</span>
          </button>

          {totalFaults > 0 && (
            <button
              onClick={() => setIsClearModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-500/40 text-xs font-semibold transition-colors"
            >
              <ShieldAlert className="w-4 h-4 text-red-400" />
              <span>Clear Codes (Mode 04)</span>
            </button>
          )}
        </div>
      </div>

      {/* Used-Car Pre-Purchase Buyer Health Scorecard */}
      <PrePurchaseScorecard
        vehicle={vehicle}
        protocol={detectedProtocol}
        activeDTCs={activeDTCs}
        pendingDTCs={pendingDTCs}
        permanentDTCs={permanentDTCs}
        readiness={readiness}
        inspectionAudit={inspectionAudit}
        mode06Results={mode06Results}
        batteryHealth={batteryHealth}
      />

      {/* Interactive Guided Diagnostic Test Wizards */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Guided Diagnostic Test Wizards
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1 bg-[#080d16] rounded-lg p-0.5 border border-white/[0.08]">
            {(
              [
                { id: 'drive-cycle', label: 'Drive-Cycle Coach' },
                { id: 'battery-load', label: 'Battery Load Test' },
                { id: 'fuel-trim', label: 'Fuel Trim Leak Test' },
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveWizard(tab.id)}
                className={`min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors ${
                  activeWizard === tab.id
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeWizard === 'drive-cycle' && (
          <DriveCycleCoach
            readiness={readiness}
            telemetry={telemetry}
            unitSystem={unitSystem}
            isEmulator={isEmulator}
            onCompleteDriveCycle={onCompleteDriveCycle}
          />
        )}
        {activeWizard === 'battery-load' && (
          <BatteryLoadTestWizard telemetry={telemetry} isEmulator={isEmulator} />
        )}
        {activeWizard === 'fuel-trim' && (
          <FuelTrimTestWizard telemetry={telemetry} isEmulator={isEmulator} />
        )}
      </div>

      {/* MIL Status Banner */}
      <div className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
        telemetry.milActive || totalFaults > 0
          ? 'bg-red-950/30 border-red-500/30 text-red-200'
          : 'bg-[#0d121d] border-white/[0.07] text-slate-200'
      }`}>
        <div className="flex items-center gap-3">
          {telemetry.milActive || totalFaults > 0 ? (
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <div className="text-xs">
            <div className="font-semibold text-white">
              {telemetry.milActive || totalFaults > 0
                ? `Malfunction Indicator Lamp (MIL) Active — ${totalFaults} Trouble Code${totalFaults > 1 ? 's' : ''} Detected`
                : 'All Diagnostic Monitors Nominal — 0 Trouble Codes Logged'}
            </div>
            <p className="text-slate-400 mt-0.5">
              {telemetry.milActive
                ? 'Emissions threshold or powertrain fault recorded by primary ECU.'
                : 'Powertrain controller reports zero confirmed faults across scanned subsystems.'}
            </p>
          </div>
        </div>

        {totalFaults > 0 && (
          <button
            onClick={() => onAnalyzeWithAi(allCodes)}
            className="flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition-colors shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5 text-slate-950" />
            <span>AI Diagnostic Analysis</span>
          </button>
        )}
      </div>

      {/* Real SAE J1979 Mode 01 PID 0101 Smog / Emissions Readiness Grid */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              EPA Smog &amp; I/M Readiness Inspection (Mode 01 PID 0101)
            </h3>
            {readiness && (
              <>
                <span className="text-slate-600" aria-hidden="true">&bull;</span>
                <span className="text-xs font-mono text-slate-400">
                  {readiness.ignitionType} Ignition
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            {isEmulator && readiness && readiness.incompleteCount > 0 && onCompleteDriveCycle && (
              <button
                type="button"
                onClick={handleSimulateCycle}
                disabled={isSimulatingDriveCycle}
                className="flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/[0.08] text-xs font-semibold transition-colors"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{isSimulatingDriveCycle ? 'Completing...' : 'Simulate Post-Repair Drive Cycle'}</span>
              </button>
            )}
            <span className={`text-xs font-mono font-bold tabular-nums ${
              verdict === 'PASS'
                ? 'text-emerald-400'
                : verdict === 'NOT READY'
                ? 'text-amber-400'
                : 'text-red-400'
            }`}>
              {verdict === 'PASS'
                ? `SMOG PASS (${readiness?.readyCount ?? 0}/${supportedMonitors.length} Ready)`
                : verdict === 'NOT READY'
                ? `NOT READY (${readiness?.incompleteCount ?? 0} Incomplete)`
                : `SMOG FAIL (${readiness?.dtcCount ?? totalFaults} DTCs)`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
          {supportedMonitors.map(monitor => (
            <div
              key={monitor.id}
              className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04] flex items-center justify-between gap-2"
            >
              <span className="text-slate-300 font-sans text-xs truncate">{monitor.name}</span>
              <span className={`font-semibold text-xs shrink-0 ${
                monitor.ready ? 'text-emerald-400' : 'text-amber-400'
              }`}>
                {monitor.ready ? 'Ready' : 'Incomplete'}
              </span>
            </div>
          ))}
        </div>

        {permanentDTCs.length > 0 && (
          <div className="p-2.5 rounded-lg bg-purple-950/30 border border-purple-500/30 text-xs text-purple-200">
            <strong>Permanent DTC (Mode 0A):</strong> Clearing volatile memory with Mode 04 does not erase Mode 0A codes. The ECU will clear permanent codes only after the onboard monitor verifies a completed drive cycle without repeating the fault.
          </div>
        )}
      </div>

      {/* Used-Car Pre-Purchase Tamper & Battery/Alternator Health Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pre-Purchase & Calibration Integrity Audit */}
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Pre-Purchase Reset &amp; Calibration Audit
              </h3>
            </div>
            <span className={`text-xs font-mono font-semibold ${
              inspectionAudit?.recentResetSuspected ? 'text-amber-400' : 'text-emerald-400'
            }`}>
              {inspectionAudit?.recentResetSuspected ? 'Recent Clear Flagged' : 'Clean History'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono">
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Warm-Ups Since Clear</span>
              <span className="text-white font-bold tabular-nums">{inspectionAudit?.warmupsSinceClear ?? 0} cycles</span>
              <span className="text-[10px] text-slate-500 block">PID 0130</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Distance Since Clear</span>
              <span className="text-cyan-300 font-bold tabular-nums">
                {convertDistanceKm(inspectionAudit?.distanceSinceClearKm ?? 0, unitSystem).toFixed(0)} {distanceUnitLabel(unitSystem)}
              </span>
              <span className="text-[10px] text-slate-500 block">PID 0131</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Distance w/ MIL On</span>
              <span className={`font-bold tabular-nums ${
                (inspectionAudit?.distanceWithMilKm ?? 0) > 0 ? 'text-amber-400' : 'text-slate-300'
              }`}>
                {convertDistanceKm(inspectionAudit?.distanceWithMilKm ?? 0, unitSystem).toFixed(0)} {distanceUnitLabel(unitSystem)}
              </span>
              <span className="text-[10px] text-slate-500 block">PID 0121</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Runtime Since Clear</span>
              <span className="text-slate-200 font-bold tabular-nums">
                {inspectionAudit?.timeSinceClearMin ?? 0} min
              </span>
              <span className="text-[10px] text-slate-500 block">PID 014E</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Calibration ID (CALID)</span>
              <span className="text-slate-200 font-semibold truncate block">
                {inspectionAudit?.calibrationId || 'N/A'}
              </span>
              <span className="text-[10px] text-slate-500 block">Mode 0904</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Verification (CVN)</span>
              <span className="text-emerald-400 font-semibold truncate block">
                {inspectionAudit?.cvn || 'N/A'}
              </span>
              <span className="text-[10px] text-slate-500 block">Mode 0906</span>
            </div>
          </div>
        </div>

        {/* 12V Battery & Alternator Charging Analyzer */}
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
            <div className="flex items-center gap-2">
              <BatteryCharging className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                12V Battery &amp; Alternator Analyzer (ATRV)
              </h3>
            </div>
            {onResetBatteryHealth && (
              <button
                type="button"
                onClick={onResetBatteryHealth}
                className="text-[11px] font-mono text-slate-400 hover:text-cyan-300 transition-colors"
              >
                Reset Trace
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Live Bus</span>
              <span className="text-amber-300 font-bold text-sm tabular-nums">
                {(batteryHealth?.currentVoltage ?? telemetry.batteryVoltage).toFixed(2)}V
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Min Drop</span>
              <span className="text-cyan-300 font-bold text-sm tabular-nums">
                {(batteryHealth?.minRecordedVoltage ?? telemetry.batteryVoltage).toFixed(2)}V
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Max Peak</span>
              <span className="text-emerald-400 font-bold text-sm tabular-nums">
                {(batteryHealth?.maxRecordedVoltage ?? telemetry.batteryVoltage).toFixed(2)}V
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="text-[10px] text-slate-500 block uppercase font-sans">Est. Resting SoC</span>
              <span className="text-white font-bold text-sm tabular-nums">
                {batteryHealth?.estimatedSocPct ?? 88}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04] flex items-center justify-between">
              <span className="text-slate-400">Alternator Status</span>
              <span className={`font-mono font-semibold ${
                batteryHealth?.alternatorStatus === 'Charging Nominal'
                  ? 'text-emerald-400'
                  : batteryHealth?.alternatorStatus === 'Not Charging / KOEO' || batteryHealth?.alternatorStatus === 'Weak Output'
                  ? 'text-amber-400'
                  : 'text-red-400'
              }`}>
                {batteryHealth?.alternatorStatus ?? 'Sampling'}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04] flex items-center justify-between">
              <span className="text-slate-400">Cranking Drop Test</span>
              <span className={`font-mono font-semibold ${
                batteryHealth?.crankingVerdict === 'Pass'
                  ? 'text-emerald-400'
                  : batteryHealth?.crankingVerdict === 'Borderline' || batteryHealth?.crankingVerdict === 'Awaiting Cranking Sample'
                  ? 'text-amber-400'
                  : 'text-red-400'
              }`}>
                {batteryHealth?.crankingVerdict ?? 'Awaiting Cranking Sample'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Fault Cards Section */}
      {totalFaults === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-[#0d121d] rounded-2xl border border-white/[0.07] text-center space-y-2">
          <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-semibold text-white">No Diagnostic Trouble Codes Found</h4>
          <p className="text-xs text-slate-400 max-w-md">
            The ECU returned zero confirmed (Mode 03), pending (Mode 07), or permanent (Mode 0A) trouble codes.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {activeDTCs.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 px-1 text-xs font-semibold text-red-400 uppercase tracking-wider">
                <span>Mode 03: Confirmed Fault Codes ({activeDTCs.length})</span>
              </div>
              {activeDTCs.map(dtc => renderFaultCard(dtc))}
            </div>
          )}

          {pendingDTCs.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center gap-2 px-1 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                <span>Mode 07: Pending Drive Cycle Codes ({pendingDTCs.length})</span>
              </div>
              {pendingDTCs.map(dtc => renderFaultCard(dtc))}
            </div>
          )}

          {permanentDTCs.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center gap-2 px-1 text-xs font-semibold text-purple-400 uppercase tracking-wider">
                <span>Mode 0A: Permanent Emission Codes ({permanentDTCs.length})</span>
              </div>
              {permanentDTCs.map(dtc => renderFaultCard(dtc))}
            </div>
          )}
        </div>
      )}

      {/* Mode $06 On-Board Monitoring Test Results Matrix */}
      {mode06Results.length > 0 && (
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                Mode $06 On-Board Monitoring Limits (Misfire / O2 / Catalyst)
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {mode06Results.filter(r => r.passed).length}/{mode06Results.length} Passed
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {mode06Results.map((t) => {
              const range = Math.max(1, t.max - t.min);
              const pct = Math.min(100, Math.max(0, ((t.value - t.min) / range) * 100));
              return (
                <div
                  key={`${t.mid}-${t.tid}`}
                  className={`p-3 rounded-xl bg-[#080d16] border space-y-1.5 text-xs ${
                    t.passed ? 'border-emerald-500/20' : 'border-red-500/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white truncate">{t.name}</span>
                    <span className={`font-mono font-bold text-[11px] shrink-0 ${t.passed ? 'text-emerald-400' : 'text-red-400'}`}>
                      {t.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                    <span>MID ${t.mid} &bull; TID ${t.tid}</span>
                    <span className={t.passed ? 'text-slate-200' : 'text-red-300 font-bold'}>
                      {t.value} {t.unit} <span className="text-slate-500">(limit {t.min}&ndash;{t.max})</span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${t.passed ? 'bg-emerald-400' : 'bg-red-500'}`}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Multi-Module Vehicle CAN Topology Scan (ECM / TCM / ABS / SRS / BCM) */}
      <MultiModuleScanner
        activeDTCs={activeDTCs}
        pendingDTCs={pendingDTCs}
        isEmulator={isEmulator}
        onAnalyzeWithAi={onAnalyzeWithAi}
      />

      {/* Mode 04 Safety Interlock Modal */}
      <ClearDtcModal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        activeDTCs={activeDTCs}
        pendingDTCs={pendingDTCs}
        permanentDTCs={permanentDTCs}
        freezeFrame={freezeFrame}
        currentRpm={telemetry.rpm}
        batteryVoltage={telemetry.batteryVoltage}
        adapterProtocol={detectedProtocol}
        vehicleId={vehicleId}
        onExecuteClear={onExecuteMode04}
        onSetEngineKoeo={onSetEngineKoeo}
      />

      {/* Printable Vehicle Diagnostic Inspection Report Modal */}
      <DiagnosticReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        vehicle={vehicle}
        activeDTCs={activeDTCs}
        pendingDTCs={pendingDTCs}
        permanentDTCs={permanentDTCs}
        freezeFrame={freezeFrame}
        readiness={readiness}
        inspectionAudit={inspectionAudit}
        detectedProtocol={detectedProtocol}
        unitSystem={unitSystem}
        telemetry={telemetry}
        aiReport={aiReport}
      />

      {/* Printable Technician Work Order & Repair Estimate Modal */}
      <WorkOrderModal
        isOpen={isWorkOrderOpen}
        onClose={() => setIsWorkOrderOpen(false)}
        vehicle={vehicle}
        activeDTCs={activeDTCs}
        pendingDTCs={pendingDTCs}
        aiReport={aiReport}
      />
    </div>
  );

  function renderFaultCard(dtc: DTCFault) {
    const cardKey = `${dtc.status}-${dtc.code}`;
    const isExpanded = expandedCard === cardKey;

    const urgencyColor =
      dtc.urgency === 'Stop Driving'
        ? 'text-red-400'
        : dtc.urgency === 'Service Soon'
        ? 'text-amber-400'
        : 'text-emerald-400';

    return (
      <div
        key={cardKey}
        className="p-4 bg-[#0d121d] rounded-xl border border-white/[0.07] space-y-3 transition-colors hover:border-white/[0.12]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <span className="text-xl font-bold font-mono tracking-wider text-white px-3 py-1.5 rounded-lg bg-[#080d16] border border-white/[0.08]">
              {dtc.code}
            </span>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
                <span className={dtc.severity === 'Critical' || dtc.severity === 'Severe' ? 'text-red-400 font-semibold' : 'text-amber-400'}>
                  {dtc.severity}
                </span>
                <span className="text-slate-600" aria-hidden="true">&bull;</span>
                <span className="uppercase text-slate-300">{dtc.status}</span>
                {dtc.urgency && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">&bull;</span>
                    <span className={`font-semibold ${urgencyColor}`}>{dtc.urgency}</span>
                  </>
                )}
                <span className="text-slate-600" aria-hidden="true">&bull;</span>
                <span className="text-slate-400 font-sans">{dtc.systemName}</span>
              </div>
              <h4 className="text-sm font-semibold text-slate-100">
                {dtc.description}
              </h4>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onAnalyzeWithAi([dtc.code])}
              className="flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/[0.08] font-semibold text-xs transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Diagnose</span>
            </button>

            <button
              onClick={() => setExpandedCard(isExpanded ? null : cardKey)}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              title="Toggle Freeze Frame & Repair Details"
              aria-label="Toggle Freeze Frame & Repair Details"
            >
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Expandable Offline Causes + Freeze Frame Snapshot */}
        {isExpanded && (
          <div className="pt-3 border-t border-white/[0.04] space-y-3">
            {(dtc.possibleCauses?.length || dtc.symptoms?.length || dtc.estRepairDifficulty) && (
              <div className="p-3 rounded-lg bg-[#080d16] border border-white/[0.04] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {dtc.possibleCauses && dtc.possibleCauses.length > 0 && (
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold block mb-1">
                      Common Root Causes (Offline SAE Reference)
                    </span>
                    <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                      {dtc.possibleCauses.map((cause, idx) => (
                        <li key={idx}>{cause}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="space-y-2">
                  {dtc.symptoms && dtc.symptoms.length > 0 && (
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-semibold block mb-1">
                        Reported Symptoms
                      </span>
                      <div className="text-slate-300">{dtc.symptoms.join(' • ')}</div>
                    </div>
                  )}
                  {dtc.estRepairDifficulty && (
                    <div className="flex items-center gap-1.5 text-cyan-300 font-mono text-[11px]">
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Estimated DIY Difficulty: {dtc.estRepairDifficulty}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400 font-mono">
              <FileText className="w-3.5 h-3.5" />
              <span>Mode 02 Freeze-Frame Telemetry Snapshot</span>
            </div>
            {freezeFrame ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                  <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                    <span className="text-[10px] text-slate-500 block uppercase">Engine RPM</span>
                    <span className="text-white font-bold tabular-nums">{freezeFrame.rpm} RPM</span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">Live: {telemetry.rpm}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                    <span className="text-[10px] text-slate-500 block uppercase">Vehicle Speed</span>
                    <span className="text-white font-bold tabular-nums">
                      {Math.round(convertSpeed(freezeFrame.speed, unitSystem))} {speedUnitLabel(unitSystem)}
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Live: {Math.round(convertSpeed(telemetry.speed, unitSystem))}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                    <span className="text-[10px] text-slate-500 block uppercase">Coolant Temp</span>
                    <span className="text-amber-400 font-bold tabular-nums">
                      {Math.round(convertTempC(freezeFrame.coolantTemp, unitSystem))} {tempUnitLabel(unitSystem)}
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Live: {Math.round(convertTempC(telemetry.coolantTemp, unitSystem))}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                    <span className="text-[10px] text-slate-500 block uppercase">Engine Load</span>
                    <span className="text-emerald-400 font-bold tabular-nums">{freezeFrame.engineLoad}%</span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">Live: {telemetry.engineLoad}%</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                    <span className="text-[10px] text-slate-500 block uppercase">STFT Bank 1</span>
                    <span className="text-amber-300 font-bold tabular-nums">
                      {freezeFrame.stftBank1 > 0 ? `+${freezeFrame.stftBank1}%` : `${freezeFrame.stftBank1}%`}
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">Live: {telemetry.stft1}%</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                    <span className="text-[10px] text-slate-500 block uppercase">LTFT Bank 1</span>
                    <span className="text-amber-300 font-bold tabular-nums">
                      {freezeFrame.ltftBank1 > 0 ? `+${freezeFrame.ltftBank1}%` : `${freezeFrame.ltftBank1}%`}
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">Live: {telemetry.ltft1}%</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                    <span className="text-[10px] text-slate-500 block uppercase">Fuel Pressure</span>
                    <span className="text-cyan-400 font-bold tabular-nums">
                      {freezeFrame.fuelPressureKpa !== undefined
                        ? `${convertPressureKpa(freezeFrame.fuelPressureKpa, unitSystem)} ${pressureUnitLabel(unitSystem)}`
                        : 'N/A'}
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">Mode 02 PID 23</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04]">
                    <span className="text-[10px] text-slate-500 block uppercase">Snapshot Trigger</span>
                    <span className="text-red-400 font-bold tabular-nums">{freezeFrame.dtcTrigger}</span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">ECU Block</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-slate-500 text-xs italic">
                No freeze-frame parameters stored for this code.
              </p>
            )}
          </div>
        )}
      </div>
    );
  }
};
