/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AIDiagnosticReport,
  DTCFault,
  EmissionsReadinessSummary,
  FreezeFrameData,
  InspectionAuditMetrics,
  LiveTelemetryPIDs,
  UnitSystem,
  VehicleProfile,
} from '../types/obd';
import {
  convertDistanceKm,
  convertSpeed,
  convertTempC,
  distanceUnitLabel,
  speedUnitLabel,
  tempUnitLabel,
} from '../utils/units';
import {
  FileText,
  Printer,
  X,
  Car,
  CheckCircle2,
  Layers,
  Download,
  ShieldCheck,
} from 'lucide-react';

interface DiagnosticReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: VehicleProfile;
  activeDTCs: DTCFault[];
  pendingDTCs: DTCFault[];
  permanentDTCs: DTCFault[];
  freezeFrame?: FreezeFrameData;
  readiness?: EmissionsReadinessSummary | null;
  inspectionAudit?: InspectionAuditMetrics | null;
  detectedProtocol?: string;
  unitSystem?: UnitSystem;
  telemetry: LiveTelemetryPIDs;
  aiReport?: AIDiagnosticReport | null;
  shopName?: string;
  inspectorName?: string;
}

export const DiagnosticReportModal: React.FC<DiagnosticReportModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  activeDTCs,
  pendingDTCs,
  permanentDTCs,
  freezeFrame,
  readiness,
  inspectionAudit,
  detectedProtocol = 'ISO 15765-4 (CAN 11/500)',
  unitSystem = 'imperial',
  telemetry,
  aiReport,
  shopName = 'AutoScan Pro Vehicle Diagnostics',
  inspectorName = 'OBD-II Session Technician',
}) => {
  const reportRef = useRef<HTMLDivElement>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const totalDtcCount = activeDTCs.length + pendingDTCs.length + permanentDTCs.length;

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const summaryText = [
      `AutoScan Pro Report`,
      `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
      `VIN: ${vehicle.vin}`,
      `Protocol: ${detectedProtocol}`,
      `Codes (${totalDtcCount}): ${[...activeDTCs, ...pendingDTCs, ...permanentDTCs].map(d => d.code).join(', ') || 'None'}`,
      `Smog: ${readiness?.emissionsVerdict || (totalDtcCount > 0 ? 'FAIL' : 'PASS')}`,
      `Batt: ${telemetry.batteryVoltage.toFixed(1)}V`,
      `Date: ${new Date().toISOString().slice(0, 10)}`,
    ].join('\n');

    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(summaryText, {
          width: 148,
          margin: 1,
          color: { dark: '#0f172a', light: '#f8fafc' },
        })
      )
      .then(url => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, vehicle, detectedProtocol, totalDtcCount, activeDTCs, pendingDTCs, permanentDTCs, readiness, telemetry.batteryVoltage]);

  if (!isOpen) return null;
  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const currentTime = new Date().toLocaleTimeString();

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadText = () => {
    let reportText = `========================================================================\n`;
    reportText += `${shopName.toUpperCase()}\n`;
    reportText += `OBD-II DIAGNOSTIC VEHICLE INSPECTION REPORT\n`;
    reportText += `========================================================================\n\n`;
    reportText += `DATE / TIME: ${currentDate} at ${currentTime}\n`;
    reportText += `OPERATOR:    ${inspectorName}\n`;
    reportText += `PROTOCOL:    ${detectedProtocol}\n\n`;
    reportText += `--- VEHICLE SPECIFICATIONS ---\n`;
    reportText += `Make & Model:  ${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim || ''}\n`;
    reportText += `VIN:           ${vehicle.vin}\n`;
    reportText += `Engine Type:   ${vehicle.engineType}\n`;
    reportText += `Transmission:  ${vehicle.transmission || 'Automatic'}\n`;
    reportText += `Drive Type:    ${vehicle.driveType || 'AWD / 4WD'}\n\n`;

    if (readiness) {
      reportText += `--- I/M EMISSIONS READINESS (${readiness.emissionsVerdict}) ---\n`;
      reportText += `Ready: ${readiness.readyCount} | Incomplete: ${readiness.incompleteCount} | Permanent DTCs: ${permanentDTCs.length}\n\n`;
    }

    if (inspectionAudit) {
      reportText += `--- CALIBRATION & RESET AUDIT ---\n`;
      reportText += `CALID: ${inspectionAudit.calibrationId || 'N/A'} | CVN: ${inspectionAudit.cvn || 'N/A'}\n`;
      reportText += `Warmups Since Clear: ${inspectionAudit.warmupsSinceClear} | Distance Since Clear: ${Math.round(convertDistanceKm(inspectionAudit.distanceSinceClearKm, unitSystem))} ${distanceUnitLabel(unitSystem)}\n\n`;
    }

    reportText += `--- DIAGNOSTIC TROUBLE CODES (${totalDtcCount} TOTAL) ---\n`;
    if (activeDTCs.length > 0) {
      reportText += `Active Confirmed Codes (Mode 03):\n`;
      activeDTCs.forEach(d => {
        reportText += `  • [${d.code}] ${d.description} - Severity: ${d.severity}\n`;
      });
    } else {
      reportText += `Active Codes: 0\n`;
    }
    if (pendingDTCs.length > 0) {
      reportText += `Pending Drive Cycle Codes (Mode 07):\n`;
      pendingDTCs.forEach(d => {
        reportText += `  • [${d.code}] ${d.description}\n`;
      });
    }
    if (permanentDTCs.length > 0) {
      reportText += `Permanent Codes (Mode 0A):\n`;
      permanentDTCs.forEach(d => {
        reportText += `  • [${d.code}] ${d.description}\n`;
      });
    }

    if (freezeFrame) {
      reportText += `\n--- FREEZE FRAME TELEMETRY SNAPSHOT ---\n`;
      reportText += `Trigger Code:    ${freezeFrame.dtcTrigger}\n`;
      reportText += `Engine RPM:      ${freezeFrame.rpm} RPM\n`;
      reportText += `Vehicle Speed:   ${Math.round(convertSpeed(freezeFrame.speed, unitSystem))} ${speedUnitLabel(unitSystem)}\n`;
      reportText += `Coolant Temp:    ${Math.round(convertTempC(freezeFrame.coolantTemp, unitSystem))} ${tempUnitLabel(unitSystem)}\n`;
      reportText += `Calculated Load: ${freezeFrame.engineLoad} %\n`;
      reportText += `STFT Bank 1:     ${freezeFrame.stftBank1} %\n`;
      reportText += `LTFT Bank 1:     ${freezeFrame.ltftBank1} %\n`;
    }

    if (aiReport) {
      reportText += `\n--- AI TECHNICAL DIAGNOSIS ---\n`;
      reportText += `Severity Level: ${aiReport.severityAssessment.level}\n`;
      reportText += `Summary: ${aiReport.summary}\n`;
      reportText += `Immediate Action: ${aiReport.severityAssessment.immediateAction}\n`;
      reportText += `Primary Probable Cause: ${aiReport.rootCauseProbabilities[0]?.cause} (${aiReport.rootCauseProbabilities[0]?.probabilityPct}%)\n`;
    }

    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Diagnostic_Report_${vehicle.vin}_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 26 }}
        className="relative w-full max-w-3xl bg-[#0d121d] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 bg-[#080d16] border-b border-white/[0.08] print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Vehicle Diagnostic Inspection Report
              </h3>
              <p className="text-[11px] text-slate-400">
                Customer handoff, emissions pre-check, or service order record
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadText}
              className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Export Text</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 min-h-[36px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs uppercase tracking-wider transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div
          ref={reportRef}
          className="p-6 overflow-y-auto space-y-5 text-slate-200 font-sans print:p-0 print:bg-white print:text-black"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.08] print:border-gray-300">
            <div>
              <h2 className="text-base font-black text-white print:text-black tracking-wide font-mono uppercase">
                {shopName}
              </h2>
              <p className="text-xs text-slate-400 print:text-gray-600 mt-0.5">
                OBD-II &amp; CAN Bus Telemetry Inspection Summary
              </p>
            </div>

            <div className="text-right text-xs font-mono space-y-0.5">
              <div className="text-slate-400 print:text-gray-600">Date: <strong className="text-white print:text-black">{currentDate}</strong></div>
              <div className="text-slate-400 print:text-gray-600">Time: <strong className="text-white print:text-black">{currentTime}</strong></div>
              <div className="text-cyan-400 print:text-blue-700 font-bold">Protocol: {detectedProtocol}</div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#080d16] border border-white/[0.06] print:bg-gray-50 print:border-gray-300 space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.05] print:border-gray-200">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 print:text-blue-700 flex items-center gap-1.5 font-mono">
                <Car className="w-4 h-4" />
                Vehicle Specifications
              </span>
              <span className="text-[11px] font-mono text-slate-400 print:text-gray-600">
                VIN: <strong className="text-white print:text-black">{vehicle.vin}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div>
                <span className="text-[10px] text-slate-500 print:text-gray-500 uppercase block font-sans">Year / Make / Model</span>
                <span className="text-white print:text-black font-bold">{vehicle.year} {vehicle.make} {vehicle.model}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 print:text-gray-500 uppercase block font-sans">Trim Package</span>
                <span className="text-cyan-300 print:text-blue-800 font-bold">{vehicle.trim || 'Standard'}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 print:text-gray-500 uppercase block font-sans">Engine Spec</span>
                <span className="text-white print:text-black">{vehicle.engineType}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 print:text-gray-500 uppercase block font-sans">Calibration / CVN</span>
                <span className="text-emerald-400 print:text-emerald-700 font-bold truncate block">
                  {inspectionAudit?.cvn || 'OEM Spec'}
                </span>
              </div>
            </div>
          </div>

          {readiness && (
            <div className="p-4 rounded-xl bg-[#080d16] border border-white/[0.06] print:bg-gray-50 print:border-gray-300 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-semibold text-slate-200 print:text-black flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                EPA Emissions Readiness Verdict: {readiness.emissionsVerdict}
              </span>
              <span className="text-slate-400 print:text-gray-700">
                Ready: {readiness.readyCount} &bull; Incomplete: {readiness.incompleteCount} &bull; Reset Dist: {Math.round(convertDistanceKm(inspectionAudit?.distanceSinceClearKm ?? 0, unitSystem))} {distanceUnitLabel(unitSystem)}
              </span>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between pb-1 border-b border-white/[0.06] print:border-gray-300">
              <span className="text-xs font-bold uppercase tracking-wider text-white print:text-black flex items-center gap-1.5 font-mono">
                <Layers className="w-4 h-4 text-red-400" />
                Diagnostic Trouble Codes ({totalDtcCount} Total)
              </span>
              <span className={`text-xs font-mono font-bold uppercase ${
                telemetry.milActive || totalDtcCount > 0 ? 'text-red-400 print:text-red-700' : 'text-emerald-400 print:text-emerald-700'
              }`}>
                MIL: {telemetry.milActive ? 'ON' : 'OFF'}
              </span>
            </div>

            {totalDtcCount === 0 ? (
              <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 print:bg-green-50 text-emerald-300 print:text-green-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>Zero active, pending, or permanent DTCs logged in ECU memory.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {[...activeDTCs, ...pendingDTCs, ...permanentDTCs].map(d => (
                  <div key={`${d.status}-${d.code}`} className="p-3 rounded-xl bg-[#080d16] border border-white/[0.06] print:border-gray-300 print:bg-white flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-cyan-400 print:text-blue-900">{d.code}</span>
                        <span className="font-bold text-white print:text-black">{d.description}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 print:text-gray-600 font-mono">
                        {d.systemName} &bull; {d.status.toUpperCase()}
                      </div>
                    </div>
                    <span className="text-xs font-mono font-bold text-amber-400 print:text-gray-800 uppercase">
                      {d.severity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {freezeFrame && (
            <div className="p-4 rounded-xl bg-[#080d16] border border-white/[0.06] print:bg-gray-50 print:border-gray-300 space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 print:text-blue-700 font-mono block">
                Mode 02 Freeze-Frame Snapshot ({freezeFrame.dtcTrigger})
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div className="p-2 rounded-lg bg-[#0d121d] print:bg-white border border-white/[0.05] print:border-gray-200">
                  <span className="text-[10px] text-slate-500 uppercase block font-sans">Engine RPM</span>
                  <span className="text-emerald-400 print:text-emerald-700 font-bold">{freezeFrame.rpm} RPM</span>
                </div>
                <div className="p-2 rounded-lg bg-[#0d121d] print:bg-white border border-white/[0.05] print:border-gray-200">
                  <span className="text-[10px] text-slate-500 uppercase block font-sans">Speed</span>
                  <span className="text-cyan-300 print:text-blue-800 font-bold">
                    {Math.round(convertSpeed(freezeFrame.speed, unitSystem))} {speedUnitLabel(unitSystem)}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-[#0d121d] print:bg-white border border-white/[0.05] print:border-gray-200">
                  <span className="text-[10px] text-slate-500 uppercase block font-sans">Coolant</span>
                  <span className="text-amber-400 print:text-amber-700 font-bold">
                    {Math.round(convertTempC(freezeFrame.coolantTemp, unitSystem))} {tempUnitLabel(unitSystem)}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-[#0d121d] print:bg-white border border-white/[0.05] print:border-gray-200">
                  <span className="text-[10px] text-slate-500 uppercase block font-sans">Fuel Trim (STFT)</span>
                  <span className="text-amber-300 print:text-amber-800 font-bold">{freezeFrame.stftBank1} %</span>
                </div>
              </div>
            </div>
          )}

          {aiReport && (
            <div className="p-4 rounded-xl bg-[#080d16] border border-cyan-500/30 print:bg-blue-50 print:border-blue-200 space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-300 print:text-blue-900 font-mono block">
                AI Technical Assessment
              </span>
              <p className="text-xs text-slate-300 print:text-gray-700 leading-relaxed">{aiReport.summary}</p>
              <div className="text-xs text-amber-300 print:text-amber-900 font-medium">
                Immediate Action: {aiReport.severityAssessment.immediateAction}
              </div>
            </div>
          )}

          {qrDataUrl && (
            <div className="p-4 rounded-xl bg-[#080d16] border border-white/[0.06] print:bg-gray-50 print:border-gray-300 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-md">
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 print:text-blue-700 font-mono block">
                  Shareable Offline QR Summary Card
                </span>
                <p className="text-xs text-slate-400 print:text-gray-600">
                  Scan with any phone camera to transfer VIN, protocol, DTC list, emissions verdict, and battery voltage — no cloud account required.
                </p>
              </div>
              <img
                src={qrDataUrl}
                alt="Diagnostic report QR summary"
                className="w-28 h-28 rounded-lg border border-white/10 bg-slate-50 p-1 shrink-0"
              />
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
