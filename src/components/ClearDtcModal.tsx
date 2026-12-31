/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { DTCFault, FreezeFrameData } from '../types/obd';
import { sharedStorage } from '../services/storageService';
import {
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Database,
  Lock,
  RotateCcw,
  X,
  Gauge,
  KeyRound,
} from 'lucide-react';

interface ClearDtcModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeDTCs: DTCFault[];
  pendingDTCs: DTCFault[];
  permanentDTCs: DTCFault[];
  freezeFrame?: FreezeFrameData;
  currentRpm: number;
  batteryVoltage?: number;
  adapterProtocol?: string;
  vehicleId: string;
  onExecuteClear: () => Promise<{ success: boolean; response: string }>;
  onSetEngineKoeo?: () => void;
}

export const ClearDtcModal: React.FC<ClearDtcModalProps> = ({
  isOpen,
  onClose,
  activeDTCs,
  pendingDTCs,
  permanentDTCs,
  freezeFrame,
  currentRpm,
  batteryVoltage = 12.6,
  adapterProtocol = 'ISO 15765-4 (CAN 11/500)',
  vehicleId,
  onExecuteClear,
  onSetEngineKoeo,
}) => {
  const [warning1Accepted, setWarning1Accepted] = useState(false);
  const [warning2Accepted, setWarning2Accepted] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [backupId, setBackupId] = useState<string | null>(null);
  const [executionResult, setExecutionResult] = useState<{
    success: boolean;
    response: string;
    timestamp: string;
  } | null>(null);

  if (!isOpen) return null;

  const isEngineRunning = currentRpm > 0;
  const isPreflightPassed = !isEngineRunning;
  const canExecute = isPreflightPassed && warning1Accepted && warning2Accepted && !isExecuting;

  const handleExecute = async () => {
    if (!canExecute) return;
    setIsExecuting(true);

    try {
      const backup = sharedStorage.createPreClearBackup(
        vehicleId,
        activeDTCs.map(d => d.code),
        pendingDTCs.map(d => d.code),
        permanentDTCs.map(d => d.code),
        freezeFrame,
        batteryVoltage,
        adapterProtocol
      );
      setBackupId(backup.id);

      const result = await onExecuteClear();

      setExecutionResult({
        success: result.success,
        response: result.response,
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setExecutionResult({
        success: false,
        response: errMsg,
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const handleResetModal = () => {
    setWarning1Accepted(false);
    setWarning2Accepted(false);
    setExecutionResult(null);
    setBackupId(null);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        className="relative w-full max-w-lg bg-[#0d121d] border border-red-500/40 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-5 py-4 bg-[#080d16] border-b border-red-500/30">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-red-500/15 text-red-400 border border-red-500/30">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-wide">
                Mode 04: Clear ECU Codes &amp; Reset MIL
              </h3>
              <p className="text-[11px] text-red-300 font-mono">
                Mandatory Multi-Step Automotive Safety Interlock
              </p>
            </div>
          </div>
          <button
            onClick={handleResetModal}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-300 font-sans">
          {executionResult ? (
            <div className="p-4 rounded-xl bg-[#080d16] border border-emerald-500/40 space-y-3">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <span>ECU Memory Reset &amp; MIL Extinguished</span>
              </div>
              <p className="text-slate-300 text-xs">
                The ECU acknowledged Mode 04 with status <code className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 font-mono">{executionResult.response || '44 OK'}</code>. All active confirmed DTCs and freeze-frame telemetry blocks have been cleared.
              </p>
              <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.06] text-[11px] space-y-1 font-mono text-slate-400">
                <div>Audit Backup Ref: <span className="text-cyan-400">{backupId}</span></div>
                <div>Timestamp: <span className="text-slate-200">{executionResult.timestamp}</span></div>
                <div>I/M Readiness Status: <span className="text-amber-400 font-bold">RESET TO NOT READY</span></div>
              </div>
              <p className="text-amber-300/90 text-[11px]">
                Note: A full manufacturer drive cycle must now be performed before legal state or provincial emissions testing.
              </p>
              <button
                onClick={handleResetModal}
                className="w-full py-2.5 min-h-[40px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs uppercase tracking-wider transition-colors"
              >
                Close &amp; Return to Scanner
              </button>
            </div>
          ) : (
            <>
              <div className={`p-3.5 rounded-xl border transition-all ${
                isPreflightPassed
                  ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-950/30 border-red-500/40 text-red-200'
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <Gauge className="w-4 h-4" />
                    <span>Step 1: Pre-Flight Safety Verification</span>
                  </div>
                  <span className={`text-[11px] font-mono font-bold uppercase tracking-wider ${
                    isPreflightPassed ? 'text-emerald-300' : 'text-red-300'
                  }`}>
                    {isPreflightPassed ? 'Passed (KOEO)' : 'Blocked (KOER)'}
                  </span>
                </div>

                <div className="flex items-center justify-between bg-[#080d16] p-2 rounded-lg font-mono text-[11px]">
                  <span className="text-slate-400">Live Engine RPM:</span>
                  <span className={`font-black tabular-nums ${isEngineRunning ? 'text-red-400 text-sm' : 'text-emerald-400'}`}>
                    {currentRpm} RPM
                  </span>
                </div>

                {isEngineRunning ? (
                  <div className="mt-2 text-[11px] text-red-300 space-y-2">
                    <p>
                      <strong>SAFETY INTERLOCK ENGAGED:</strong> Engine is currently running. Switch vehicle ignition to <strong>Key On, Engine Off (KOEO)</strong> to proceed.
                    </p>
                    {onSetEngineKoeo && (
                      <button
                        onClick={onSetEngineKoeo}
                        className="flex items-center justify-center gap-1.5 w-full py-2 min-h-[38px] rounded-lg bg-red-600/30 hover:bg-red-600/50 text-red-200 font-semibold border border-red-500/40 transition-colors"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Simulate Key Switch to KOEO (0 RPM)</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="mt-1.5 text-[11px] text-emerald-400">
                    Engine is Off with Ignition ON (KOEO detected). Safe for ECU flash erase.
                  </p>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-[#080d16] border border-white/[0.06] space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-xs text-cyan-400">
                  <Database className="w-4 h-4" />
                  <span>Step 2: Mandatory Pre-Clear Archive</span>
                </div>
                <p className="text-slate-400 text-[11px]">
                  AutoScan Pro will archive all <strong className="text-white">{activeDTCs.length} active codes</strong>, pending/permanent codes, and freeze-frame telemetry before erasing volatile ECU memory.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-3">
                <div className="flex items-center gap-2 font-bold text-xs text-amber-400">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Step 3: Acknowledge Legal &amp; Mechanical Warnings</span>
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={warning1Accepted}
                    onChange={e => setWarning1Accepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-800 text-amber-500 focus:ring-0"
                  />
                  <span className="text-[11px] text-slate-300 leading-snug">
                    <strong className="text-amber-300">Warning 1:</strong> Clearing codes resets all I/M Readiness monitors until a complete drive cycle is executed.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={warning2Accepted}
                    onChange={e => setWarning2Accepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-800 text-amber-500 focus:ring-0"
                  />
                  <span className="text-[11px] text-slate-300 leading-snug">
                    <strong className="text-amber-300">Warning 2:</strong> Clearing codes does not repair underlying mechanical faults. Blinking MIL lights indicate active catalytic hazards.
                  </span>
                </label>
              </div>

              <div className="pt-1">
                <button
                  disabled={!canExecute}
                  onClick={handleExecute}
                  className={`flex items-center justify-center gap-2 w-full py-3 min-h-[42px] rounded-xl font-bold text-xs uppercase tracking-wider transition-colors ${
                    canExecute
                      ? 'bg-red-600 hover:bg-red-500 text-white cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-white/[0.06]'
                  }`}
                >
                  {isExecuting ? (
                    <>
                      <RotateCcw className="w-4 h-4 animate-spin" />
                      <span>Transmitting Mode 04 to ECU...</span>
                    </>
                  ) : canExecute ? (
                    <>
                      <ShieldAlert className="w-4 h-4" />
                      <span>Execute Mode 04: Erase DTCs &amp; Reset MIL</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Complete Steps 1–3 to Proceed</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
