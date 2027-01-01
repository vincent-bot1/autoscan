/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  AIDiagnosticReport,
  AppSettings,
  BatteryHealthResult,
  ConnectionConfig,
  ConnectionState,
  DTCFault,
  EmissionsReadinessSummary,
  FreezeFrameData,
  InspectionAuditMetrics,
  LiveTelemetryPIDs,
  Mode06TestResult,
  TerminalLogEntry,
  VehicleProfile,
} from './types/obd';
import { sharedElmClient } from './services/ELM327Client';
import { sharedEcuSimulator, EcuState } from './services/ecuSimulator';
import { sharedStorage } from './services/storageService';
import { resolveApiUrl, triggerHapticFeedback } from './services/nativeAndroidBridge';
import { Navigation, ActiveTab } from './components/Navigation';
import { ScenarioSelector } from './components/ScenarioSelector';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MiniTelemetryStrip } from './components/MiniTelemetryStrip';

const ConnectView = React.lazy(() => import('./views/ConnectView').then(m => ({ default: m.ConnectView })));
const DashboardView = React.lazy(() => import('./views/DashboardView').then(m => ({ default: m.DashboardView })));
const DiagnosticsView = React.lazy(() => import('./views/DiagnosticsView').then(m => ({ default: m.DiagnosticsView })));
const AiMechanicView = React.lazy(() => import('./views/AiMechanicView').then(m => ({ default: m.AiMechanicView })));
const HistoryView = React.lazy(() => import('./views/HistoryView').then(m => ({ default: m.HistoryView })));

const VALID_TABS: readonly ActiveTab[] = ['connect', 'dashboard', 'diagnostics', 'ai-assistant', 'history'];

function getInitialSharedDtc(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const raw = [params.get('dtc'), params.get('text'), params.get('title')].filter(Boolean).join(' ').trim();
  if (!raw) return '';
  const matchedCodes = raw.toUpperCase().match(/\b[PCBU][0-3][0-9A-F]{3}\b/g);
  return matchedCodes && matchedCodes.length > 0 ? Array.from(new Set(matchedCodes)).join(', ') : raw.slice(0, 60);
}

function getInitialTabFromUrl(): ActiveTab {
  if (typeof window === 'undefined') return 'dashboard';
  const params = new URLSearchParams(window.location.search);
  const param = params.get('tab');
  if (param && VALID_TABS.includes(param as ActiveTab)) return param as ActiveTab;
  if (params.get('dtc') || params.get('text') || params.get('title')) return 'ai-assistant';
  return 'dashboard';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(getInitialTabFromUrl);
  const [sharedDtcInput] = useState<string>(getInitialSharedDtc);
  const [unackedAlertCount, setUnackedAlertCount] = useState<number>(0);
  const [connectionConfig, setConnectionConfig] = useState<ConnectionConfig>(sharedElmClient.getConfig());
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [statusMessage, setStatusMessage] = useState<string>('Ready to connect to ELM327 Wi-Fi adapter');
  const [terminalLogs, setTerminalLogs] = useState<TerminalLogEntry[]>([]);
  const [detectedProtocol, setDetectedProtocol] = useState<string>(sharedElmClient.getDetectedProtocol());

  // Global App Settings (units, alerts, polling rate, fuel price)
  const [appSettings, setAppSettings] = useState<AppSettings>(() => sharedStorage.getSettings());

  // Live Telemetry & Battery Health
  const [telemetry, setTelemetry] = useState<LiveTelemetryPIDs>(sharedElmClient.getLatestTelemetry());
  const [batteryHealth, setBatteryHealth] = useState<BatteryHealthResult>(() => sharedElmClient.getBatteryHealth());

  // Faults, Readiness & Inspection Audit
  const [activeDTCs, setActiveDTCs] = useState<DTCFault[]>([]);
  const [pendingDTCs, setPendingDTCs] = useState<DTCFault[]>([]);
  const [permanentDTCs, setPermanentDTCs] = useState<DTCFault[]>([]);
  const [freezeFrame, setFreezeFrame] = useState<FreezeFrameData | undefined>(undefined);
  const [readiness, setReadiness] = useState<EmissionsReadinessSummary | null>(null);
  const [inspectionAudit, setInspectionAudit] = useState<InspectionAuditMetrics | null>(null);
  const [mode06Results, setMode06Results] = useState<Mode06TestResult[]>([]);
  const [isScanning, setIsScanning] = useState<boolean>(false);

  // AI Mechanic Report & Explicit Error State
  const [aiReport, setAiReport] = useState<AIDiagnosticReport | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);

  // Active Vehicle
  const [activeVehicle, setActiveVehicle] = useState<VehicleProfile>(() => sharedStorage.getActiveVehicle());

  // Simulator controls
  const [currentScenarioId, setCurrentScenarioId] = useState<string>('misfire-lean');
  const [ecuState, setEcuState] = useState<EcuState>('KOER');
  const [throttle, setThrottle] = useState<number>(24);

  // Synchronize ECU simulator Mode 09 VIN whenever active vehicle changes
  useEffect(() => {
    if (activeVehicle?.vin) {
      sharedEcuSimulator.setSimulatedVin(activeVehicle.vin);
    }
  }, [activeVehicle]);

  // Apply persisted polling interval on boot
  useEffect(() => {
    sharedElmClient.setPollingInterval(appSettings.pollingIntervalMs);
  }, [appSettings.pollingIntervalMs]);

  // Apply persisted dark / daylight cockpit theme
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', appSettings.theme || 'dark');
    }
  }, [appSettings.theme]);

  // Auto-record threshold violations into timestamped alert log (deduplicated per 60s)
  useEffect(() => {
    if (connectionState !== 'connected') return;
    const now = new Date().toISOString();
    const maxTrim = appSettings.maxFuelTrimAbsPct ?? 15;
    if (telemetry.coolantTemp >= appSettings.coolantAlertC) {
      sharedStorage.logAlertEvent({
        id: `alert-coolant-${Date.now()}`,
        vehicleId: activeVehicle.id,
        kind: 'coolant',
        severity: telemetry.coolantTemp >= appSettings.coolantAlertC + 6 ? 'Critical' : 'Warning',
        title: 'High Coolant Temperature',
        measuredValue: `${telemetry.coolantTemp}°C`,
        thresholdValue: `${appSettings.coolantAlertC}°C`,
        timestamp: now,
        acknowledged: false,
      });
    }
    if (telemetry.batteryVoltage > 0 && telemetry.batteryVoltage < appSettings.lowVoltageThresholdV) {
      sharedStorage.logAlertEvent({
        id: `alert-volt-${Date.now()}`,
        vehicleId: activeVehicle.id,
        kind: 'voltage',
        severity: telemetry.batteryVoltage < 11.2 ? 'Critical' : 'Warning',
        title: 'Low System Voltage',
        measuredValue: `${telemetry.batteryVoltage.toFixed(1)}V`,
        thresholdValue: `${appSettings.lowVoltageThresholdV.toFixed(1)}V`,
        timestamp: now,
        acknowledged: false,
      });
    }
    if (Math.abs(telemetry.ltft1) >= maxTrim) {
      sharedStorage.logAlertEvent({
        id: `alert-trim-${Date.now()}`,
        vehicleId: activeVehicle.id,
        kind: 'fuel-trim',
        severity: Math.abs(telemetry.ltft1) >= maxTrim + 5 ? 'Critical' : 'Warning',
        title: telemetry.ltft1 > 0 ? 'Lean Fuel Trim Drift' : 'Rich Fuel Trim Drift',
        measuredValue: `${telemetry.ltft1 > 0 ? '+' : ''}${telemetry.ltft1}%`,
        thresholdValue: `±${maxTrim}%`,
        timestamp: now,
        acknowledged: false,
      });
    }
    if (telemetry.milActive) {
      sharedStorage.logAlertEvent({
        id: `alert-mil-${Date.now()}`,
        vehicleId: activeVehicle.id,
        kind: 'mil',
        severity: 'Critical',
        title: 'Check Engine MIL Active',
        measuredValue: `${telemetry.dtcCount} DTC${telemetry.dtcCount === 1 ? '' : 's'}`,
        thresholdValue: '0 DTCs',
        timestamp: now,
        acknowledged: false,
      });
    }
    setUnackedAlertCount(sharedStorage.getAlertLogs(activeVehicle.id).filter(a => !a.acknowledged).length);
  }, [connectionState, telemetry, appSettings, activeVehicle.id]);

  const refreshDiagnosticsState = useCallback(async () => {
    const [act, pend, perm] = await Promise.all([
      sharedElmClient.readStoredDTCs(),
      sharedElmClient.readPendingDTCs(),
      sharedElmClient.readPermanentDTCs(),
    ]);

    setActiveDTCs(act);
    setPendingDTCs(pend);
    setPermanentDTCs(perm);

    const [readyData, auditData, m06] = await Promise.all([
      sharedElmClient.readReadinessMonitors(perm.length),
      sharedElmClient.readInspectionAuditMetrics(),
      sharedElmClient.readMode06Results(),
    ]);
    setReadiness(readyData);
    setInspectionAudit(auditData);
    setMode06Results(m06);
    setDetectedProtocol(sharedElmClient.getDetectedProtocol());
    setBatteryHealth(sharedElmClient.getBatteryHealth());

    let ffData: FreezeFrameData | undefined = undefined;
    if (act.length > 0) {
      const ff = await sharedElmClient.readFreezeFrame(act[0].code);
      if (ff) {
        setFreezeFrame(ff);
        ffData = ff;
      }
    } else {
      setFreezeFrame(undefined);
    }

    return { act, pend, perm, readyData, auditData, ffData };
  }, []);

  // Subscribe to ELM327 client events
  useEffect(() => {
    const unsubState = sharedElmClient.onStateChange((state, msg) => {
      setConnectionState(state);
      setDetectedProtocol(sharedElmClient.getDetectedProtocol());
      if (msg) setStatusMessage(msg);
    });

    const unsubTelemetry = sharedElmClient.onTelemetry(data => {
      setTelemetry(data);
      setBatteryHealth(sharedElmClient.getBatteryHealth());
    });

    const unsubTerminal = sharedElmClient.onTerminalLog(entry => {
      setTerminalLogs(prev => [...prev.slice(-120), entry]);
    });

    // Auto-connect to hardware or emulator on initial boot for instant live experience
    sharedElmClient.connect().then(async (connected) => {
      if (connected) {
        try {
          await refreshDiagnosticsState();
        } catch {
          // Non-blocking
        }
      }
    });

    return () => {
      unsubState();
      unsubTelemetry();
      unsubTerminal();
      sharedElmClient.disconnect();
    };
  }, [refreshDiagnosticsState]);

  const handleConnect = async (): Promise<boolean> => {
    const ok = await sharedElmClient.connect();
    if (ok) {
      try {
        await refreshDiagnosticsState();
      } catch {
        // Non-blocking
      }
    }
    return ok;
  };

  const handleDisconnect = () => {
    sharedElmClient.disconnect();
  };

  const handleSendCommand = async (cmd: string) => {
    return await sharedElmClient.sendCommand(cmd);
  };

  const handleClearLogs = () => {
    setTerminalLogs([]);
  };

  const handleUpdateConfig = (cfg: Partial<ConnectionConfig>) => {
    const updated = { ...connectionConfig, ...cfg };
    setConnectionConfig(updated);
    sharedElmClient.setConfig(updated);
  };

  const handleUpdateSettings = (partial: Partial<AppSettings>) => {
    const updated = sharedStorage.saveSettings(partial);
    setAppSettings(updated);
    if (partial.pollingIntervalMs !== undefined) {
      sharedElmClient.setPollingInterval(partial.pollingIntervalMs);
    }
  };

  // Run full vehicle scan across Mode 03, 07, 0A, 0101 Readiness & Mode 09 Audit
  const handleRunFullScan = async () => {
    setIsScanning(true);
    setStatusMessage('Querying ECU Mode $03, $07, $0A, I/M Readiness & Calibration IDs...');

    try {
      const { act, pend, perm, readyData, ffData } = await refreshDiagnosticsState();
      const protocolNow = sharedElmClient.getDetectedProtocol();

      // Log session to local storage database
      sharedStorage.saveScanSession({
        id: `scan-${Date.now()}`,
        vehicleId: activeVehicle.id,
        timestamp: new Date().toISOString(),
        adapterProtocol: protocolNow,
        batteryVoltage: telemetry.batteryVoltage,
        dtcCount: act.length,
        milStatus: act.length > 0,
        activeDtcCodes: act.map(d => d.code),
        pendingDtcCodes: pend.map(d => d.code),
        permanentDtcCodes: perm.map(d => d.code),
        freezeFrameSummary: ffData,
        readinessVerdict: readyData.emissionsVerdict,
      });

      triggerHapticFeedback([18, 30, 18]);
      setStatusMessage(
        `Scan complete: ${act.length} active, ${pend.length} pending, ${perm.length} permanent (${readyData.emissionsVerdict})`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`Scan encountered error: ${msg}`);
    } finally {
      setIsScanning(false);
    }
  };

  // Mode 04 Clear Execution with verification & readiness refresh
  const handleExecuteMode04 = async (): Promise<{ success: boolean; response: string }> => {
    const result = await sharedElmClient.executeMode04Clear();

    if (result.success) {
      await refreshDiagnosticsState();
    }

    return result;
  };

  // Emulator Drive Cycle Simulation (clears pending/readiness incomplete flags after repair)
  const handleCompleteDriveCycle = async () => {
    sharedEcuSimulator.completeDriveCycle();
    await refreshDiagnosticsState();
    setStatusMessage('Drive cycle completed: I/M monitors transitioned to Ready.');
  };

  // Helper to switch simulated engine to KOEO (Key On, Engine Off)
  const handleSetEngineKoeo = () => {
    sharedEcuSimulator.setEcuState('KOEO');
    setEcuState('KOEO');
    setThrottle(0);
    sharedEcuSimulator.setThrottle(0);
  };

  const handleResetBatteryHealth = () => {
    sharedElmClient.resetBatteryHistory();
    setBatteryHealth(sharedElmClient.getBatteryHealth());
  };

  // AI Diagnostic Analysis via backend Gemini Interactions endpoint
  const handleAnalyzeWithAi = async (codes: string[]) => {
    if (!codes || codes.length === 0) return;

    setIsAiLoading(true);
    setAiError(null);
    setActiveTab('ai-assistant');

    try {
      const response = await fetch(resolveApiUrl('/api/ai/diagnose'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dtcCodes: codes,
          freezeFrame: freezeFrame || sharedEcuSimulator.getScenario().freezeFrame,
          livePIDs: telemetry,
          vehicle: activeVehicle,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.details || errorData.error || `Diagnostic AI server returned HTTP ${response.status}`);
      }

      const report: AIDiagnosticReport = await response.json();
      setAiReport(report);
      setAiError(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setAiReport(null);
      setAiError(msg);
    } finally {
      setIsAiLoading(false);
    }
  };

  // Scenario Switcher handler
  const handleSelectScenario = (id: string) => {
    setCurrentScenarioId(id);
    sharedEcuSimulator.setScenario(id);
    refreshDiagnosticsState().catch(() => {});
  };

  const handleToggleEcuState = () => {
    const nextState = ecuState === 'KOER' ? 'KOEO' : 'KOER';
    setEcuState(nextState);
    sharedEcuSimulator.setEcuState(nextState);
    if (nextState === 'KOEO') {
      setThrottle(0);
      sharedEcuSimulator.setThrottle(0);
    }
  };

  const handleChangeThrottle = (val: number) => {
    setThrottle(val);
    sharedEcuSimulator.setThrottle(val);
  };

  const handleSetPollingInterval = (ms: number) => {
    handleUpdateSettings({ pollingIntervalMs: ms });
  };

  const handleUpdateActiveVehicle = (updated: VehicleProfile) => {
    sharedStorage.saveVehicle(updated);
    sharedStorage.setActiveVehicle(updated.id);
    setActiveVehicle(updated);
  };

  const allActiveCodes = Array.from(new Set([
    ...activeDTCs.map(d => d.code),
    ...pendingDTCs.map(d => d.code),
    ...permanentDTCs.map(d => d.code),
  ]));

  return (
    <div className="min-h-screen bg-[#070a10] text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950 pb-24 md:pb-8">
      {/* Top Header & Navigation Bar */}
      <Navigation
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        connectionState={connectionState}
        batteryVoltage={telemetry.batteryVoltage}
        milActive={telemetry.milActive}
        dtcCount={activeDTCs.length + pendingDTCs.length}
        activeVehicle={activeVehicle}
        onRunScan={handleRunFullScan}
        theme={appSettings.theme || 'dark'}
        onToggleTheme={() =>
          handleUpdateSettings({ theme: appSettings.theme === 'daylight' ? 'dark' : 'daylight' })
        }
      />

      {/* Main Responsive Body Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5">
        {/* ECU Simulator Sandbox Controls Bar */}
        <ScenarioSelector
          currentScenarioId={currentScenarioId}
          onSelectScenario={handleSelectScenario}
          ecuState={ecuState}
          onToggleEcuState={handleToggleEcuState}
          throttle={throttle}
          onChangeThrottle={handleChangeThrottle}
          isEmulator={connectionConfig.useEmulator}
        />

        {/* Compact live status strip when viewing other tabs */}
        {activeTab !== 'dashboard' && (
          <MiniTelemetryStrip
            telemetry={telemetry}
            settings={appSettings}
            isConnected={connectionState === 'connected'}
            alertCount={unackedAlertCount}
            onOpenDashboard={() => setActiveTab('dashboard')}
          />
        )}

        {/* Code-Split View Routing */}
        <React.Suspense
          fallback={
            <div className="p-8 rounded-2xl bg-[#0d121d] border border-white/[0.07] text-center text-xs font-mono text-slate-400">
              Loading module...
            </div>
          }
        >
        {activeTab === 'connect' && (
          <ConnectView
            config={connectionConfig}
            onUpdateConfig={handleUpdateConfig}
            connectionState={connectionState}
            statusMessage={statusMessage}
            onConnect={handleConnect}
            onDisconnect={handleDisconnect}
            terminalLogs={terminalLogs}
            onSendCommand={handleSendCommand}
            onClearLogs={handleClearLogs}
            detectedProtocol={detectedProtocol}
            batteryVoltage={telemetry.batteryVoltage}
            activeVehicle={activeVehicle}
            onUpdateActiveVehicle={handleUpdateActiveVehicle}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            telemetry={telemetry}
            isConnected={connectionState === 'connected'}
            onNavigateToDiagnostics={() => setActiveTab('diagnostics')}
            onSetPollingInterval={handleSetPollingInterval}
            vehicle={activeVehicle}
            settings={appSettings}
            onUpdateSettings={handleUpdateSettings}
          />
        )}

        {activeTab === 'diagnostics' && (
          <DiagnosticsView
            activeDTCs={activeDTCs}
            pendingDTCs={pendingDTCs}
            permanentDTCs={permanentDTCs}
            freezeFrame={freezeFrame}
            readiness={readiness}
            inspectionAudit={inspectionAudit}
            mode06Results={mode06Results}
            batteryHealth={batteryHealth}
            detectedProtocol={detectedProtocol}
            unitSystem={appSettings.unitSystem}
            isEmulator={connectionConfig.useEmulator}
            isScanning={isScanning}
            onRunFullScan={handleRunFullScan}
            onExecuteMode04={handleExecuteMode04}
            onAnalyzeWithAi={handleAnalyzeWithAi}
            onCompleteDriveCycle={handleCompleteDriveCycle}
            onResetBatteryHealth={handleResetBatteryHealth}
            telemetry={telemetry}
            vehicleId={activeVehicle.id}
            vehicle={activeVehicle}
            aiReport={aiReport}
            onSetEngineKoeo={handleSetEngineKoeo}
          />
        )}

        {activeTab === 'ai-assistant' && (
          <AiMechanicView
            activeReport={aiReport}
            aiError={aiError}
            isLoading={isAiLoading}
            onRunDiagnosis={handleAnalyzeWithAi}
            availableDtcCodes={allActiveCodes}
            vehicle={activeVehicle}
            freezeFrame={freezeFrame}
            telemetry={telemetry}
            initialDtcInput={sharedDtcInput}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            activeVehicle={activeVehicle}
            onSelectVehicle={v => {
              sharedStorage.setActiveVehicle(v.id);
              setActiveVehicle(v);
            }}
            unitSystem={appSettings.unitSystem}
          />
        )}
        </React.Suspense>
      </main>

      <OfflineIndicator />
    </div>
  );
}
