/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AppSettings, DashboardPreset, LiveTelemetryPIDs, PIDHistoryStats, VehicleProfile } from '../types/obd';
import { DEFAULT_APP_SETTINGS } from '../services/storageService';
import { speakDrivingAlert } from '../utils/voiceAlerts';
import {
  convertPressureKpa,
  convertTempC,
  pressureUnitLabel,
  tempUnitLabel,
} from '../utils/units';
import { RadialTachometer } from '../components/Gauges/RadialTachometer';
import { DigitalSpeedometer } from '../components/Gauges/DigitalSpeedometer';
import { OscilloscopeGrapher } from '../components/OscilloscopeGrapher';
import { TripComputer } from '../components/TripComputer';
import { PerformanceDyno } from '../components/PerformanceDyno';
import { WindshieldHudModal } from '../components/WindshieldHudModal';
import { DriveRecorder } from '../components/DriveRecorder';
import { DownloadAppCard } from '../components/PWAInstallButton';
import {
  Gauge,
  Thermometer,
  Zap,
  Activity,
  Flame,
  AlertTriangle,
  LineChart,
  Compass,
  Trophy,
  Clock,
  SlidersHorizontal,
  Maximize2,
  CircleDot,
  Volume2,
  VolumeX,
  LayoutGrid,
} from 'lucide-react';

type DashboardTab = 'gauges' | 'oscilloscope' | 'trip' | 'dyno' | 'logger';

interface DashboardViewProps {
  telemetry: LiveTelemetryPIDs;
  isConnected: boolean;
  onNavigateToDiagnostics: () => void;
  onSetPollingInterval: (ms: number) => void;
  vehicle?: VehicleProfile;
  settings?: AppSettings;
  onUpdateSettings?: (partial: Partial<AppSettings>) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  telemetry,
  isConnected,
  onNavigateToDiagnostics,
  onSetPollingInterval,
  vehicle = {
    id: 'default-veh',
    make: 'Toyota',
    model: 'Tacoma TRD Off-Road',
    year: 2021,
    vin: '3TMCZ5AN8MM192842',
    engineType: '3.5L V6 2GR-FKS',
    fuelType: 'Gasoline',
    createdAt: new Date().toISOString(),
  },
  settings = DEFAULT_APP_SETTINGS,
  onUpdateSettings,
}) => {
  const [activeDashboardTab, setActiveDashboardTab] = useState<DashboardTab>('gauges');
  const [showAlertsPanel, setShowAlertsPanel] = useState(false);
  const [showLayoutPanel, setShowLayoutPanel] = useState(false);
  const [isHudOpen, setIsHudOpen] = useState(false);

  // Maintain PID historical stats for Min, Max, Avg
  const [stats, setStats] = useState<Record<string, PIDHistoryStats>>({
    rpm: { min: 9999, max: 0, avg: 0, history: [] },
    speed: { min: 9999, max: 0, avg: 0, history: [] },
    coolant: { min: 9999, max: -99, avg: 0, history: [] },
    load: { min: 9999, max: 0, avg: 0, history: [] },
    stft: { min: 9999, max: -99, avg: 0, history: [] },
    ltft: { min: 9999, max: -99, avg: 0, history: [] },
    throttle: { min: 9999, max: 0, avg: 0, history: [] },
  });

  useEffect(() => {
    if (!isConnected) return;

    setStats(prev => {
      const updateStat = (current: PIDHistoryStats, val: number) => {
        const hist = [...current.history, val].slice(-30);
        const min = Math.min(current.min, val);
        const max = Math.max(current.max, val);
        const avg = Math.round(hist.reduce((a, b) => a + b, 0) / hist.length);
        return { min: min === 9999 ? val : min, max, avg, history: hist };
      };

      return {
        rpm: updateStat(prev.rpm, telemetry.rpm),
        speed: updateStat(prev.speed, telemetry.speed),
        coolant: updateStat(prev.coolant, telemetry.coolantTemp),
        load: updateStat(prev.load, telemetry.engineLoad),
        stft: updateStat(prev.stft, telemetry.stft1),
        ltft: updateStat(prev.ltft, telemetry.ltft1),
        throttle: updateStat(prev.throttle, telemetry.throttle),
      };
    });
  }, [telemetry, isConnected]);

  const handleIntervalChange = (ms: number) => {
    onSetPollingInterval(ms);
  };

  const unitSystem = settings.unitSystem;
  const coolantTempC = telemetry.coolantTemp;
  const isOverheating = coolantTempC >= settings.coolantAlertC;
  const isCold = coolantTempC < 70;
  const isLowVoltage = telemetry.rpm > 500 && telemetry.batteryVoltage <= settings.lowVoltageThresholdV;
  const fuelTrimAlertLimit = settings.maxFuelTrimAbsPct ?? 15;
  const isHighFuelTrim = Math.abs(telemetry.ltft1) >= fuelTrimAlertLimit;

  const activeAlerts: string[] = [];
  if (isOverheating) {
    activeAlerts.push(
      `Coolant Temp High: ${Math.round(convertTempC(coolantTempC, unitSystem))}${tempUnitLabel(unitSystem)} (Limit: ${Math.round(convertTempC(settings.coolantAlertC, unitSystem))}${tempUnitLabel(unitSystem)})`
    );
  }
  if (isLowVoltage) {
    activeAlerts.push(
      `Low Charging Voltage: ${telemetry.batteryVoltage.toFixed(1)}V (Min KOER: ${settings.lowVoltageThresholdV.toFixed(1)}V)`
    );
  }
  if (isHighFuelTrim) {
    activeAlerts.push(
      `Excessive LTFT Drift: ${telemetry.ltft1 > 0 ? '+' : ''}${telemetry.ltft1}% (Limit: ±${fuelTrimAlertLimit}%)`
    );
  }

  // Hands-free spoken alerts with per-condition cooldowns
  useEffect(() => {
    if (!isConnected || !settings.voiceAlertsEnabled) return;
    if (isOverheating) {
      speakDrivingAlert(
        'overheat',
        `Warning. Engine coolant temperature high at ${Math.round(convertTempC(coolantTempC, unitSystem))} degrees.`
      );
    }
    if (isLowVoltage) {
      speakDrivingAlert(
        'low-voltage',
        `Warning. Charging voltage low at ${telemetry.batteryVoltage.toFixed(1)} volts.`
      );
    }
    if (isHighFuelTrim) {
      speakDrivingAlert(
        'fuel-trim',
        `Caution. Long term fuel trim drift at ${telemetry.ltft1 > 0 ? 'plus' : 'minus'} ${Math.abs(telemetry.ltft1)} percent.`,
        30000
      );
    }
    if (telemetry.milActive && telemetry.dtcCount > 0) {
      speakDrivingAlert(
        'mil-active',
        `Check engine light active with ${telemetry.dtcCount} stored trouble codes.`,
        45000
      );
    }
  }, [isConnected, settings.voiceAlertsEnabled, isOverheating, isLowVoltage, isHighFuelTrim, telemetry.ltft1, coolantTempC, unitSystem, telemetry.batteryVoltage, telemetry.milActive, telemetry.dtcCount]);

  // Preset definitions for customizable cockpit PID visibility
  const activePreset: DashboardPreset = settings.dashboardPreset || 'daily';
  const hiddenCards = new Set(settings.hiddenPidCards || []);
  const PRESET_HIDDEN_MAP: Record<DashboardPreset, string[]> = {
    daily: ['timing', 'fuelRail'],
    towing: ['fuelTank', 'o2'],
    track: ['fuelTank', 'o2', 'intakeAir'],
  };
  const ALL_PID_CARDS = [
    { id: 'throttle', label: 'Throttle (0111)' },
    { id: 'load', label: 'Engine Load (0104)' },
    { id: 'fuelTank', label: 'Fuel Tank (012F)' },
    { id: 'o2', label: 'O2 B1S1 (0114)' },
    { id: 'map', label: 'Intake MAP (010B)' },
    { id: 'timing', label: 'Timing Adv (010E)' },
    { id: 'intakeAir', label: 'Intake Air (010F)' },
    { id: 'fuelRail', label: 'Fuel Rail (0123)' },
  ];
  const applyPreset = (preset: DashboardPreset) => {
    onUpdateSettings?.({
      dashboardPreset: preset,
      hiddenPidCards: PRESET_HIDDEN_MAP[preset],
    });
  };
  const togglePidCard = (id: string) => {
    const next = new Set(hiddenCards);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onUpdateSettings?.({ hiddenPidCards: Array.from(next) });
  };
  const isCardVisible = (id: string) => !hiddenCards.has(id);

  return (
    <div className="space-y-4">
      {/* Top Telemetry Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-1.5 px-1 text-xs">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-400">
          <Activity className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="font-semibold text-white">Live Telemetry</span>
          <span className="text-slate-600" aria-hidden="true">&bull;</span>
          <span className="font-mono text-slate-400">Mode 01</span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">&bull;</span>
          <span className="font-mono text-slate-400 hidden sm:inline">15 Live PIDs</span>
        </div>

        {/* Unit Switch, Alert Thresholds & Polling Interval Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Global Unit Switch */}
          {onUpdateSettings && (
            <div className="flex items-center bg-[#0d121d] rounded-lg p-0.5 border border-white/[0.08]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ unitSystem: 'imperial' })}
                className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-colors ${
                  unitSystem === 'imperial'
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                IMPERIAL
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ unitSystem: 'metric' })}
                className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-colors ${
                  unitSystem === 'metric'
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                METRIC
              </button>
            </div>
          )}

          {/* Alert Thresholds Toggle */}
          {onUpdateSettings && (
            <button
              type="button"
              onClick={() => setShowAlertsPanel(v => !v)}
              className={`min-h-[36px] flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono transition-colors ${
                showAlertsPanel
                  ? 'bg-slate-800 text-cyan-300 border-cyan-500/40'
                  : 'bg-[#0d121d] text-slate-400 hover:text-white border-white/[0.08]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Thresholds</span>
            </button>
          )}

          {/* Voice Alerts Toggle */}
          {onUpdateSettings && (
            <button
              type="button"
              onClick={() => onUpdateSettings({ voiceAlertsEnabled: !settings.voiceAlertsEnabled })}
              title={settings.voiceAlertsEnabled ? 'Disable spoken driving alerts' : 'Enable spoken driving alerts'}
              className={`min-h-[36px] flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono transition-colors ${
                settings.voiceAlertsEnabled
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                  : 'bg-[#0d121d] text-slate-400 hover:text-white border-white/[0.08]'
              }`}
            >
              {settings.voiceAlertsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Voice</span>
            </button>
          )}

          {/* Cockpit Layout Presets & Customizer Toggle */}
          {onUpdateSettings && (
            <button
              type="button"
              onClick={() => setShowLayoutPanel(v => !v)}
              className={`min-h-[36px] flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono transition-colors ${
                showLayoutPanel
                  ? 'bg-slate-800 text-cyan-300 border-cyan-500/40'
                  : 'bg-[#0d121d] text-slate-400 hover:text-white border-white/[0.08]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="capitalize">{activePreset}</span>
            </button>
          )}

          {/* Landscape Windshield HUD Launcher */}
          <button
            type="button"
            onClick={() => setIsHudOpen(true)}
            className="min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-mono font-semibold transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>HUD Mode</span>
          </button>

          {/* Polling Interval Segmented Control */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 text-[11px] font-mono hidden sm:flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              Rate:
            </span>
            <div className="flex items-center bg-[#0d121d] rounded-lg p-0.5 border border-white/[0.08]">
              {[100, 180, 300, 500].map(ms => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => handleIntervalChange(ms)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-colors ${
                    settings.pollingIntervalMs === ms
                      ? 'bg-cyan-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ms}ms
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Live Alert Thresholds Configurator */}
      {showAlertsPanel && onUpdateSettings && (
        <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
          <div>
            <label className="text-[10px] text-slate-400 uppercase block mb-1">
              Coolant Alert ({tempUnitLabel(unitSystem)})
            </label>
            <input
              type="number"
              value={Math.round(convertTempC(settings.coolantAlertC, unitSystem))}
              onChange={e => {
                const raw = parseFloat(e.target.value);
                if (Number.isNaN(raw)) return;
                const c = unitSystem === 'imperial' ? Math.round(((raw - 32) * 5) / 9) : Math.round(raw);
                onUpdateSettings({ coolantAlertC: Math.max(75, Math.min(130, c)) });
              }}
              className="w-full bg-[#080d16] text-white px-2.5 py-1.5 rounded-lg border border-white/[0.08] tabular-nums"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-400 uppercase block mb-1">
              Tachometer Redline (RPM)
            </label>
            <input
              type="number"
              step={250}
              value={settings.redlineRpm}
              onChange={e => {
                const val = parseInt(e.target.value, 10);
                if (!Number.isNaN(val)) {
                  onUpdateSettings({ redlineRpm: Math.max(4000, Math.min(8500, val)) });
                }
              }}
              className="w-full bg-[#080d16] text-white px-2.5 py-1.5 rounded-lg border border-white/[0.08] tabular-nums"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-400 uppercase block mb-1">
              Low Voltage Alert (V)
            </label>
            <input
              type="number"
              step={0.2}
              value={settings.lowVoltageThresholdV}
              onChange={e => {
                const val = parseFloat(e.target.value);
                if (!Number.isNaN(val)) {
                  onUpdateSettings({ lowVoltageThresholdV: Math.max(10.5, Math.min(13.2, val)) });
                }
              }}
              className="w-full bg-[#080d16] text-white px-2.5 py-1.5 rounded-lg border border-white/[0.08] tabular-nums"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-400 uppercase block mb-1">
              Max LTFT Drift (±%)
            </label>
            <input
              type="number"
              step={1}
              value={fuelTrimAlertLimit}
              onChange={e => {
                const val = parseInt(e.target.value, 10);
                if (!Number.isNaN(val)) {
                  onUpdateSettings({ maxFuelTrimAbsPct: Math.max(5, Math.min(30, val)) });
                }
              }}
              className="w-full bg-[#080d16] text-white px-2.5 py-1.5 rounded-lg border border-white/[0.08] tabular-nums"
            />
          </div>
        </div>
      )}

      {/* Collapsible Cockpit Preset & Custom PID Card Toggles */}
      {showLayoutPanel && onUpdateSettings && (
        <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.08] space-y-3 text-xs font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Cockpit Layout Preset</span>
            <div className="flex items-center gap-1 bg-[#080d16] rounded-lg p-0.5 border border-white/[0.08]">
              {(['daily', 'towing', 'track'] as DashboardPreset[]).map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`px-3 py-1 min-h-[30px] rounded-md text-[11px] uppercase font-bold transition-colors ${
                    activePreset === preset
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {ALL_PID_CARDS.map(card => {
              const visible = isCardVisible(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => togglePidCard(card.id)}
                  className={`px-2.5 py-1.5 min-h-[34px] rounded-lg border text-[11px] text-left transition-colors ${
                    visible
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                      : 'bg-[#080d16] border-white/[0.06] text-slate-500'
                  }`}
                >
                  {visible ? '✓ ' : '+ '}
                  {card.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Threshold Anomaly Alert Strip */}
      {activeAlerts.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/35 flex flex-wrap items-center gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="font-semibold text-amber-300">Live Telemetry Alert:</span>
          <span className="font-mono text-amber-100">{activeAlerts.join(' • ')}</span>
        </div>
      )}

      {/* MIL / DTC Alert Banner */}
      {telemetry.milActive && (
        <button
          type="button"
          onClick={onNavigateToDiagnostics}
          className="w-full text-left p-3.5 rounded-xl bg-red-950/40 border border-red-500/30 flex items-center justify-between gap-3 cursor-pointer hover:border-red-500/60 active:scale-[0.99] transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <div className="text-xs min-w-0">
              <span className="font-semibold text-red-200 block sm:inline">
                Malfunction Indicator Lamp (MIL) Active
              </span>
              <span className="text-slate-400 mx-2 hidden sm:inline" aria-hidden="true">&bull;</span>
              <span className="text-slate-300 font-mono block sm:inline truncate">
                {telemetry.dtcCount > 0 ? `${telemetry.dtcCount} trouble codes registered` : 'Active ECU fault condition'}
              </span>
            </div>
          </div>
          <span className="text-xs font-semibold text-red-400 hover:text-red-300 font-mono flex items-center gap-1 whitespace-nowrap shrink-0">
            Faults &rarr;
          </span>
        </button>
      )}

      {/* Cockpit Sub-View Switcher Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#0d121d] rounded-xl border border-white/[0.07] overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveDashboardTab('gauges')}
          className={`flex-1 min-h-[40px] flex items-center justify-center gap-2 py-2 px-3.5 rounded-lg font-medium text-xs whitespace-nowrap transition-colors ${
            activeDashboardTab === 'gauges'
              ? 'bg-slate-800 text-white font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
          }`}
        >
          <Gauge className="w-3.5 h-3.5 text-cyan-400" />
          <span>Cockpit Gauges</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveDashboardTab('oscilloscope')}
          className={`flex-1 min-h-[40px] flex items-center justify-center gap-2 py-2 px-3.5 rounded-lg font-medium text-xs whitespace-nowrap transition-colors ${
            activeDashboardTab === 'oscilloscope'
              ? 'bg-slate-800 text-white font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
          }`}
        >
          <LineChart className="w-3.5 h-3.5 text-cyan-400" />
          <span>Multi-Channel Scope</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveDashboardTab('trip')}
          className={`flex-1 min-h-[40px] flex items-center justify-center gap-2 py-2 px-3.5 rounded-lg font-medium text-xs whitespace-nowrap transition-colors ${
            activeDashboardTab === 'trip'
              ? 'bg-slate-800 text-white font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
          }`}
        >
          <Compass className="w-3.5 h-3.5 text-cyan-400" />
          <span>Trip &amp; Fuel Computer</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveDashboardTab('dyno')}
          className={`flex-1 min-h-[40px] flex items-center justify-center gap-2 py-2 px-3.5 rounded-lg font-medium text-xs whitespace-nowrap transition-colors ${
            activeDashboardTab === 'dyno'
              ? 'bg-slate-800 text-white font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
          }`}
        >
          <Trophy className="w-3.5 h-3.5 text-amber-400" />
          <span>Track &amp; Dyno</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveDashboardTab('logger')}
          className={`flex-1 min-h-[40px] flex items-center justify-center gap-2 py-2 px-3.5 rounded-lg font-medium text-xs whitespace-nowrap transition-colors ${
            activeDashboardTab === 'logger'
              ? 'bg-slate-800 text-white font-semibold shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
          }`}
        >
          <CircleDot className="w-3.5 h-3.5 text-red-400" />
          <span>Drive Logger</span>
        </button>
      </div>

      {/* Sub-Views */}
      <AnimatePresence mode="wait">
        {activeDashboardTab === 'oscilloscope' && (
          <motion.div
            key="oscilloscope"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <OscilloscopeGrapher telemetry={telemetry} isConnected={isConnected} />
          </motion.div>
        )}

        {activeDashboardTab === 'logger' && (
          <motion.div
            key="logger"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <DriveRecorder
              telemetry={telemetry}
              isConnected={isConnected}
              vehicleId={vehicle.id}
              unitSystem={unitSystem}
            />
          </motion.div>
        )}

        {activeDashboardTab === 'trip' && (
          <motion.div
            key="trip"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <TripComputer
              telemetry={telemetry}
              isConnected={isConnected}
              unitSystem={unitSystem}
              fuelPricePerUnit={settings.fuelPricePerUnit}
              onChangeUnit={u => onUpdateSettings?.({ unitSystem: u })}
              onChangeFuelPrice={p => onUpdateSettings?.({ fuelPricePerUnit: p })}
            />
          </motion.div>
        )}

        {activeDashboardTab === 'dyno' && (
          <motion.div
            key="dyno"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <PerformanceDyno
              telemetry={telemetry}
              isConnected={isConnected}
              vehicle={vehicle}
              unitSystem={unitSystem}
            />
          </motion.div>
        )}

        {activeDashboardTab === 'gauges' && (
          <motion.div
            key="gauges"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="space-y-4"
          >
            {/* Primary Dual-Instrument Binnacle */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Tachometer Binnacle */}
              <div className="flex flex-col items-center justify-between p-5 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl overflow-hidden min-h-[280px]">
                <div className="w-full flex items-center justify-between pb-2 border-b border-white/[0.04] mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">
                      Engine Revolutions
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">PID 010C</span>
                  </div>
                  <span className="text-xs font-mono font-medium text-slate-400">
                    Redline: {settings.redlineRpm.toLocaleString()} RPM
                  </span>
                </div>

                <RadialTachometer
                  rpm={telemetry.rpm}
                  maxRpm={Math.max(7000, settings.redlineRpm + 1000)}
                  redlineRpm={settings.redlineRpm}
                  size={260}
                />

                <div className="w-full grid grid-cols-3 gap-2 mt-2 pt-2 border-t border-white/[0.04] text-center font-mono text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 block uppercase">Min</span>
                    <span className="text-slate-300 font-bold block tabular-nums">
                      {stats.rpm.min === 9999 ? 0 : stats.rpm.min}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block uppercase">Avg</span>
                    <span className="text-cyan-400 font-bold block tabular-nums">
                      {stats.rpm.avg}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block uppercase">Peak</span>
                    <span className="text-red-400 font-bold block tabular-nums">
                      {stats.rpm.max}
                    </span>
                  </div>
                </div>
              </div>

              {/* Speedometer & Vital Sensors Column */}
              <div className="flex flex-col justify-between gap-4">
                <DigitalSpeedometer
                  speedKmh={telemetry.speed}
                  engineLoad={telemetry.engineLoad}
                  unitSystem={unitSystem}
                  onChangeUnitSystem={u => onUpdateSettings?.({ unitSystem: u })}
                />

                {/* Quick Sensor Bar Cards (Coolant & Battery) */}
                <div className="grid grid-cols-2 gap-3">
                  {/* Coolant Card */}
                  <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07]">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] uppercase font-semibold text-slate-400 flex items-center gap-1.5">
                        <Thermometer className="w-3.5 h-3.5 text-cyan-400" />
                        Coolant Temp
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">0105</span>
                    </div>
                    <div className="flex items-baseline gap-1 my-1">
                      <span className={`text-2xl font-bold font-mono tabular-nums ${
                        isOverheating ? 'text-red-400' : isCold ? 'text-cyan-400' : 'text-emerald-400'
                      }`}>
                        {Math.round(convertTempC(telemetry.coolantTemp, unitSystem))}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">{tempUnitLabel(unitSystem)}</span>
                    </div>
                    <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden mt-2">
                      <motion.div
                        className={`h-full rounded-full ${
                          isOverheating ? 'bg-red-500' : isCold ? 'bg-cyan-500' : 'bg-emerald-500'
                        }`}
                        initial={false}
                        animate={{ width: `${Math.min(100, Math.max(5, ((telemetry.coolantTemp + 40) / 160) * 100))}%` }}
                        transition={{ type: 'spring', stiffness: 220, damping: 25 }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-1">
                      <span>{Math.round(convertTempC(40, unitSystem))}{tempUnitLabel(unitSystem)}</span>
                      <span>Target: {Math.round(convertTempC(90, unitSystem))}{tempUnitLabel(unitSystem)}</span>
                      <span>{Math.round(convertTempC(120, unitSystem))}{tempUnitLabel(unitSystem)}</span>
                    </div>
                  </div>

                  {/* Battery Voltage Card */}
                  <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07]">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] uppercase font-semibold text-slate-400 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                        Alternator Bus
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">ATRV</span>
                    </div>
                    <div className="flex items-baseline gap-1 my-1">
                      <span className={`text-2xl font-bold font-mono tabular-nums ${
                        isLowVoltage ? 'text-red-400' : 'text-amber-300'
                      }`}>
                        {telemetry.batteryVoltage.toFixed(1)}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">V</span>
                    </div>
                    <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden mt-2">
                      <motion.div
                        className={`h-full rounded-full ${isLowVoltage ? 'bg-red-500' : 'bg-amber-400'}`}
                        initial={false}
                        animate={{ width: `${Math.min(100, Math.max(5, ((telemetry.batteryVoltage - 10) / 5) * 100))}%` }}
                        transition={{ type: 'spring', stiffness: 220, damping: 25 }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-1">
                      <span>11.0V</span>
                      <span>Nominal: 13.8V</span>
                      <span>15.0V</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Fuel Trim Stoichiometric Balance */}
            <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                    Fuel Trim Stoichiometric Balance (Bank 1)
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">
                  Target Range: -10% to +10%
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-slate-400">Short-Term Fuel Trim (STFT):</span>
                    <span className={`font-bold tabular-nums ${
                      Math.abs(telemetry.stft1) > 10 ? 'text-amber-400' : 'text-emerald-400'
                    }`}>
                      {telemetry.stft1 > 0 ? `+${telemetry.stft1}%` : `${telemetry.stft1}%`}
                    </span>
                  </div>
                  <div className="relative w-full h-2.5 bg-slate-900 rounded-full overflow-hidden flex border border-white/[0.04]">
                    <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-500 z-10" />
                    {telemetry.stft1 < 0 ? (
                      <motion.div
                        className="h-full bg-cyan-400 ml-auto rounded-l-full"
                        initial={false}
                        animate={{
                          width: `${Math.min(50, (Math.abs(telemetry.stft1) / 25) * 50)}%`,
                          marginRight: '50%',
                        }}
                        transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                      />
                    ) : (
                      <motion.div
                        className="h-full bg-amber-400 rounded-r-full"
                        initial={false}
                        animate={{
                          width: `${Math.min(50, (telemetry.stft1 / 25) * 50)}%`,
                          marginLeft: '50%',
                        }}
                        transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                      />
                    )}
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>-25% (Rich)</span>
                    <span>0% (Ideal)</span>
                    <span>+25% (Lean)</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-slate-400">Long-Term Fuel Trim (LTFT):</span>
                    <span className={`font-bold tabular-nums ${
                      Math.abs(telemetry.ltft1) > 10 ? 'text-amber-400' : 'text-emerald-400'
                    }`}>
                      {telemetry.ltft1 > 0 ? `+${telemetry.ltft1}%` : `${telemetry.ltft1}%`}
                    </span>
                  </div>
                  <div className="relative w-full h-2.5 bg-slate-900 rounded-full overflow-hidden flex border border-white/[0.04]">
                    <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-500 z-10" />
                    {telemetry.ltft1 < 0 ? (
                      <motion.div
                        className="h-full bg-cyan-400 ml-auto rounded-l-full"
                        initial={false}
                        animate={{
                          width: `${Math.min(50, (Math.abs(telemetry.ltft1) / 25) * 50)}%`,
                          marginRight: '50%',
                        }}
                        transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                      />
                    ) : (
                      <motion.div
                        className="h-full bg-amber-400 rounded-r-full"
                        initial={false}
                        animate={{
                          width: `${Math.min(50, (telemetry.ltft1 / 25) * 50)}%`,
                          marginLeft: '50%',
                        }}
                        transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                      />
                    )}
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>-25% (Rich)</span>
                    <span>0% (Ideal)</span>
                    <span>+25% (Lean)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Secondary Parameter Matrix (Customizable Live SAE PIDs) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {isCardVisible('throttle') && (
              <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07] font-mono">
                <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                  <span>Throttle</span>
                  <span>PID 0111</span>
                </div>
                <div className="text-xl font-bold text-white mt-1 tabular-nums">
                  {telemetry.throttle}%
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-cyan-400 transition-all duration-150" style={{ width: `${telemetry.throttle}%` }} />
                </div>
              </div>
              )}

              {isCardVisible('load') && (
              <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07] font-mono">
                <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                  <span>Engine Load</span>
                  <span>PID 0104</span>
                </div>
                <div className="text-xl font-bold text-emerald-400 mt-1 tabular-nums">
                  {telemetry.engineLoad}%
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-emerald-400 transition-all duration-150" style={{ width: `${telemetry.engineLoad}%` }} />
                </div>
              </div>
              )}

              {isCardVisible('fuelTank') && (
              <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07] font-mono">
                <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                  <span>Fuel Tank</span>
                  <span>PID 012F</span>
                </div>
                <div className="text-xl font-bold text-cyan-300 mt-1 tabular-nums">
                  {telemetry.fuelLevel}%
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-cyan-400 transition-all duration-150" style={{ width: `${telemetry.fuelLevel}%` }} />
                </div>
              </div>
              )}

              {isCardVisible('o2') && (
              <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07] font-mono">
                <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                  <span>O2 Sensor B1S1</span>
                  <span>PID 0114</span>
                </div>
                <div className="text-xl font-bold text-amber-300 mt-1 tabular-nums">
                  {(telemetry.o2Voltage1 ?? 0.45).toFixed(2)}V
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-amber-400 transition-all duration-150" style={{ width: `${Math.min(100, ((telemetry.o2Voltage1 ?? 0.45) / 1.0) * 100)}%` }} />
                </div>
              </div>
              )}

              {isCardVisible('map') && (
              <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07] font-mono">
                <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                  <span>Intake MAP</span>
                  <span>PID 010B</span>
                </div>
                <div className="text-xl font-bold text-cyan-300 mt-1 tabular-nums">
                  {convertPressureKpa(telemetry.intakeManifoldPressure ?? 34, unitSystem)} {pressureUnitLabel(unitSystem)}
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-cyan-400 transition-all duration-150" style={{ width: `${Math.min(100, ((telemetry.intakeManifoldPressure ?? 34) / 105) * 100)}%` }} />
                </div>
              </div>
              )}

              {isCardVisible('timing') && (
              <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07] font-mono">
                <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                  <span>Timing Adv</span>
                  <span>PID 010E</span>
                </div>
                <div className="text-xl font-bold text-emerald-300 mt-1 tabular-nums">
                  {(telemetry.timingAdvance ?? 14.5).toFixed(1)}&deg;
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-emerald-400 transition-all duration-150" style={{ width: `${Math.min(100, Math.max(5, (((telemetry.timingAdvance ?? 14.5) + 10) / 55) * 100))}%` }} />
                </div>
              </div>
              )}

              {isCardVisible('intakeAir') && (
              <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07] font-mono">
                <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                  <span>Intake Air</span>
                  <span>PID 010F</span>
                </div>
                <div className="text-xl font-bold text-slate-100 mt-1 tabular-nums">
                  {Math.round(convertTempC(telemetry.intakeAirTemp ?? 32, unitSystem))}{tempUnitLabel(unitSystem)}
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-cyan-400 transition-all duration-150" style={{ width: `${Math.min(100, Math.max(10, (((telemetry.intakeAirTemp ?? 32) + 10) / 80) * 100))}%` }} />
                </div>
              </div>
              )}

              {isCardVisible('fuelRail') && (
              <div className="p-3.5 bg-[#0d121d] rounded-xl border border-white/[0.07] font-mono">
                <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                  <span>Fuel Rail</span>
                  <span>PID 0123</span>
                </div>
                <div className="text-xl font-bold text-amber-300 mt-1 tabular-nums">
                  {convertPressureKpa(telemetry.fuelRailPressure ?? 3400, unitSystem).toLocaleString()} {pressureUnitLabel(unitSystem)}
                </div>
                <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-amber-400 transition-all duration-150" style={{ width: `${Math.min(100, ((telemetry.fuelRailPressure ?? 3400) / 12000) * 100)}%` }} />
                </div>
              </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Install / Download App Card (auto-hides when already installed) */}
      <DownloadAppCard />

      <WindshieldHudModal
        isOpen={isHudOpen}
        onClose={() => setIsHudOpen(false)}
        telemetry={telemetry}
        settings={settings}
        isConnected={isConnected}
      />
    </div>
  );
};
