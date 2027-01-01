/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ConnectionConfig, ConnectionState, TerminalLogEntry, VehicleProfile, VinDecodedMetadata } from '../types/obd';
import { TerminalLogViewer } from '../components/TerminalLogViewer';
import { CanBusSniffer } from '../components/CanBusSniffer';
import { DownloadAppCard } from '../components/PWAInstallButton';
import { VinDecoderService, PRESET_VINS } from '../services/vinDecoderService';
import { sharedElmClient } from '../services/ELM327Client';
import {
  getApiBaseUrl,
  isNativeAndroid,
  setApiBaseUrl,
} from '../services/nativeAndroidBridge';
import {
  isWebBluetoothSupported,
  isWebSerialSupported,
} from '../services/hardwareTransports';
import {
  Wifi,
  WifiOff,
  Server,
  Terminal,
  RefreshCw,
  Cpu,
  Radio,
  Car,
  Search,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Key,
  Binary,
  Smartphone,
  Bluetooth,
  Usb,
} from 'lucide-react';

interface ConnectViewProps {
  config: ConnectionConfig;
  onUpdateConfig: (cfg: Partial<ConnectionConfig>) => void;
  connectionState: ConnectionState;
  statusMessage?: string;
  onConnect: () => Promise<boolean>;
  onDisconnect: () => void;
  terminalLogs: TerminalLogEntry[];
  onSendCommand: (cmd: string) => Promise<string | void>;
  onClearLogs: () => void;
  detectedProtocol?: string;
  batteryVoltage?: number;
  activeVehicle: VehicleProfile;
  onUpdateActiveVehicle: (vehicle: VehicleProfile) => void;
}

export const ConnectView: React.FC<ConnectViewProps> = ({
  config,
  onUpdateConfig,
  connectionState,
  statusMessage,
  onConnect,
  onDisconnect,
  terminalLogs,
  onSendCommand,
  onClearLogs,
  detectedProtocol = 'ISO 15765-4 (CAN 11/500)',
  batteryVoltage = 12.6,
  activeVehicle,
  onUpdateActiveVehicle,
}) => {
  const [showTerminal, setShowTerminal] = useState(true);
  const [activeConsoleTab, setActiveConsoleTab] = useState<'sniffer' | 'terminal'>('sniffer');
  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting' || connectionState === 'initializing';

  // VIN Decoder state
  const [vinInput, setVinInput] = useState(activeVehicle.vin || '3TMCZ5AN8MM192842');
  const [isDecoding, setIsDecoding] = useState(false);
  const [isQueryingEcuVin, setIsQueryingEcuVin] = useState(false);
  const [decodedData, setDecodedData] = useState<VinDecodedMetadata | null>(null);
  const [decoderError, setDecoderError] = useState<string | null>(null);
  const [syncSuccessMessage, setSyncSuccessMessage] = useState<string | null>(null);
  const [androidApiUrl, setAndroidApiUrl] = useState<string>(() => getApiBaseUrl());
  const [apiUrlSaved, setApiUrlSaved] = useState(false);
  const runningOnAndroidNative = isNativeAndroid();
  const bleSupported = isWebBluetoothSupported();
  const serialSupported = isWebSerialSupported();
  const activeTransport = config.transportMode || (config.useEmulator ? 'simulator' : 'wifi');

  const protocols = [
    { id: '0', label: '0: Automatic Protocol Search (Recommended)' },
    { id: '6', label: '6: ISO 15765-4 CAN (11 bit ID, 500 kbaud)' },
    { id: '7', label: '7: ISO 15765-4 CAN (29 bit ID, 500 kbaud)' },
    { id: '8', label: '8: ISO 15765-4 CAN (11 bit ID, 250 kbaud)' },
    { id: '1', label: '1: SAE J1850 PWM (Ford standard)' },
    { id: '2', label: '2: SAE J1850 VPW (GM standard)' },
    { id: '3', label: '3: ISO 9141-2 (Asian & European legacy)' },
    { id: '4', label: '4: ISO 14230-4 KWP (5 baud init)' },
  ];

  const handleDecodeAndSync = async (targetVin?: string) => {
    const vinToDecode = (targetVin || vinInput).trim().toUpperCase();
    setDecoderError(null);
    setSyncSuccessMessage(null);

    if (!vinToDecode) {
      setDecoderError('Please enter a 17-character VIN or select a sample VIN.');
      return;
    }

    if (!VinDecoderService.isValidVin(vinToDecode)) {
      setDecoderError('Invalid VIN format. Must be 17 characters alphanumeric without letters I, O, or Q.');
      return;
    }

    setIsDecoding(true);

    try {
      const metadata = await VinDecoderService.decodeVin(vinToDecode);
      setDecodedData(metadata);

      const updatedProfile: VehicleProfile = {
        ...activeVehicle,
        vin: metadata.vin,
        make: metadata.make,
        model: metadata.model,
        year: metadata.year,
        engineType: metadata.engineType,
        fuelType: metadata.fuelType,
        trim: metadata.trim,
        transmission: metadata.transmission,
        driveType: metadata.driveType,
        plantCountry: metadata.plantCountry,
        gvwr: metadata.gvwr,
        horsepowerApprox: metadata.horsepowerApprox,
        notes: `Profile synchronized (${metadata.source || 'Decoder'}): ${metadata.trim}, ${metadata.horsepowerApprox} HP, ${metadata.engineDisplacement}.`,
      };

      onUpdateActiveVehicle(updatedProfile);
      setSyncSuccessMessage(
        `Active profile updated (${metadata.source || 'OEM Decoder'}): ${metadata.year} ${metadata.make} ${metadata.model} [${metadata.trim}]`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setDecoderError(msg);
    } finally {
      setIsDecoding(false);
    }
  };

  const handleQueryEcuForVin = async () => {
    setIsQueryingEcuVin(true);
    setDecoderError(null);
    setSyncSuccessMessage(null);

    try {
      const ecuVin = await sharedElmClient.readVinFromEcu();
      if (ecuVin) {
        setVinInput(ecuVin);
        await handleDecodeAndSync(ecuVin);
      } else {
        setDecoderError('ECU did not return Mode 09 PID 02 VIN. Please input manually or select a preset.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setDecoderError(`Mode 09 query error: ${msg}`);
    } finally {
      setIsQueryingEcuVin(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Hardware Status Banner */}
      <div className={`p-4 rounded-2xl border transition-colors ${
        isConnected
          ? 'bg-[#0d121d] border-emerald-500/30'
          : isConnecting
          ? 'bg-[#0d121d] border-cyan-500/30'
          : 'bg-[#0d121d] border-white/[0.07]'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl border ${
              isConnected
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : isConnecting
                ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                : 'bg-slate-800 border-white/[0.06] text-slate-500'
            }`}>
              {isConnected ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white tracking-tight">
                  {isConnected
                    ? `ELM327 Connected (${activeTransport.toUpperCase()})`
                    : isConnecting
                    ? 'Establishing Adapter Link...'
                    : 'Adapter Disconnected'}
                </span>
                <span className="text-slate-600" aria-hidden="true">&bull;</span>
                <span className={`text-xs font-mono font-semibold ${
                  isConnected ? 'text-emerald-400' : isConnecting ? 'text-cyan-400' : 'text-slate-500'
                }`}>
                  {connectionState.toUpperCase()}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {statusMessage || (isConnected ? `Active link on ${config.host}:${config.port}` : 'Ready to initiate TCP socket')}
              </p>
            </div>
          </div>

          {/* Connect / Disconnect Action Button */}
          <div>
            {isConnected ? (
              <button
                onClick={onDisconnect}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-500/40 font-semibold text-xs transition-colors"
              >
                <WifiOff className="w-4 h-4" />
                <span>Disconnect</span>
              </button>
            ) : (
              <button
                onClick={onConnect}
                disabled={isConnecting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold text-xs text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-colors shadow-sm disabled:opacity-60"
              >
                {isConnecting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Connecting...</span>
                  </>
                ) : (
                  <>
                    <Radio className="w-4 h-4" />
                    <span>Connect to OBD-II</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Live Diagnostics Telemetry Chips */}
        {isConnected && (
          <div className="mt-3 pt-3 border-t border-white/[0.04] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
            <div className="bg-[#080d16] p-2.5 rounded-lg border border-white/[0.04]">
              <span className="text-slate-500 text-[10px] uppercase block">Bus Protocol</span>
              <span className="text-cyan-300 font-semibold">{detectedProtocol}</span>
            </div>
            <div className="bg-[#080d16] p-2.5 rounded-lg border border-white/[0.04]">
              <span className="text-slate-500 text-[10px] uppercase block">Battery Voltage</span>
              <span className="text-emerald-400 font-bold tabular-nums">{batteryVoltage.toFixed(1)} V</span>
            </div>
            <div className="bg-[#080d16] p-2.5 rounded-lg border border-white/[0.04]">
              <span className="text-slate-500 text-[10px] uppercase block">Prompt Delimiter</span>
              <span className="text-slate-300 font-mono">&gt; (Standard ELM)</span>
            </div>
            <div className="bg-[#080d16] p-2.5 rounded-lg border border-white/[0.04]">
              <span className="text-slate-500 text-[10px] uppercase block">Transport Mode</span>
              <span className="text-slate-200">
                {activeTransport === 'simulator'
                  ? 'Virtual ECU Engine'
                  : activeTransport === 'ble'
                  ? 'Web Bluetooth GATT'
                  : activeTransport === 'usb'
                  ? 'Web Serial USB'
                  : 'TCP Socket Bridge'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Vehicle Metadata & VIN Decoder Engine */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <Car className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                  Vehicle Metadata &amp; VIN Decoder Engine
                </h3>
                <span className="text-slate-600" aria-hidden="true">&bull;</span>
                <span className="text-xs text-slate-400 font-mono">
                  ISO 3779 / NHTSA
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Decode 17-character VIN to auto-populate model year, engine specifications, and trim packages
              </p>
            </div>
          </div>

          {/* Read VIN from ECU (Mode 09 PID 02) Button */}
          <button
            type="button"
            onClick={handleQueryEcuForVin}
            disabled={isQueryingEcuVin || isDecoding}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors disabled:opacity-50"
            title="Sends OBD-II Mode 09 PID 02 to retrieve VIN from connected ECU"
          >
            {isQueryingEcuVin ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                <span>Reading ECU Mode 09...</span>
              </>
            ) : (
              <>
                <Key className="w-3.5 h-3.5 text-amber-400" />
                <span>Query ECU VIN (Mode 09)</span>
              </>
            )}
          </button>
        </div>

        {/* VIN Input and Action Bar */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                maxLength={17}
                value={vinInput}
                onChange={e => setVinInput(e.target.value.toUpperCase())}
                placeholder="Enter 17-character Vehicle Identification Number..."
                className="w-full bg-[#080d16] text-white font-mono text-xs pl-9 pr-14 py-2 rounded-lg border border-white/[0.1] focus:outline-none focus:border-cyan-500 uppercase tracking-wider"
              />
              <span className={`absolute right-3 top-2.5 text-[10px] font-mono font-bold ${
                vinInput.length === 17 ? 'text-emerald-400' : 'text-slate-500'
              }`}>
                {vinInput.length}/17
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleDecodeAndSync()}
              disabled={isDecoding || isQueryingEcuVin}
              className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-bold text-xs transition-colors shadow-sm shrink-0"
            >
              {isDecoding ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Decoding...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Decode &amp; Sync Profile</span>
                </>
              )}
            </button>
          </div>

          {/* Quick OEM Sample VINs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs text-slate-400">
            <span className="text-slate-500 text-[11px] font-semibold shrink-0">Sample VINs:</span>
            {PRESET_VINS.slice(0, 5).map(preset => (
              <button
                key={preset.vin}
                type="button"
                onClick={() => {
                  setVinInput(preset.vin);
                  handleDecodeAndSync(preset.vin);
                }}
                className={`px-2.5 py-1.5 min-h-[34px] rounded text-[11px] border font-mono transition-colors whitespace-nowrap ${
                  vinInput === preset.vin
                    ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/50'
                    : 'bg-[#080d16] hover:bg-slate-800 text-slate-400 border-white/[0.06]'
                }`}
              >
                {preset.year} {preset.make} {preset.model}
              </button>
            ))}
          </div>
        </div>

        {/* Feedback Messages */}
        {decoderError && (
          <div className="p-3 rounded-lg bg-red-950/40 border border-red-500/30 text-red-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{decoderError}</span>
          </div>
        )}

        {syncSuccessMessage && (
          <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-semibold">{syncSuccessMessage}</span>
          </div>
        )}

        {/* Decoded Vehicle Metadata Card */}
        {decodedData && (
          <div className="p-3.5 rounded-xl bg-[#080d16] border border-white/[0.08] space-y-3 font-sans">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] text-cyan-400 font-mono font-semibold uppercase tracking-wider block">
                  OEM Decoded Specifications
                </span>
                <h4 className="text-sm font-bold text-white tracking-wide">
                  {decodedData.year} {decodedData.make} {decodedData.model} {decodedData.trim}
                </h4>
              </div>

              <span className="text-xs font-mono font-semibold text-emerald-400">
                {decodedData.source || 'OEM Decoder'} &bull; Synced
              </span>
            </div>

            {/* Technical Parameters Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.04]">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Model Year</span>
                <span className="text-white font-bold">{decodedData.year}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.04]">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Displacement</span>
                <span className="text-cyan-300 font-bold">{decodedData.engineDisplacement}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.04]">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Output / Power</span>
                <span className="text-amber-400 font-bold">~{decodedData.horsepowerApprox} HP</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.04]">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Drive Type</span>
                <span className="text-emerald-400 font-bold">{decodedData.driveType.split('/')[0]}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.04]">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Engine Spec</span>
                <span className="text-slate-200">{decodedData.engineType}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.04]">
                <span className="text-[10px] text-slate-500 uppercase block font-sans">Transmission</span>
                <span className="text-slate-200">{decodedData.transmission}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between text-xs text-slate-400 pt-2 border-t border-white/[0.04] font-sans">
              <span>Plant: <strong className="text-slate-300">{decodedData.plantCity || decodedData.plantCountry}</strong></span>
              <span>GVWR: <strong className="text-slate-300">{decodedData.gvwr}</strong></span>
              <span>Bus: <strong className="text-cyan-400 font-mono">{decodedData.ecuProtocolExpected}</strong></span>
            </div>
          </div>
        )}
      </div>

      {/* Configuration Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* TCP Socket Network Settings Card */}
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-white/[0.04]">
            <Server className="w-4 h-4 text-cyan-400" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Wi-Fi Socket Configuration
            </h4>
          </div>

          <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04] flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Wifi className="w-4 h-4 text-emerald-400" />
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">Default Network SSID</span>
                <span className="text-white font-mono font-medium">WiFi_OBDII (Ad-Hoc / AP)</span>
              </div>
            </div>
            <span className="text-emerald-400 text-xs font-mono font-semibold">
              Ready
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
                IP Address
              </label>
              <input
                type="text"
                value={config.host}
                onChange={e => onUpdateConfig({ host: e.target.value })}
                disabled={isConnected}
                className="w-full bg-[#080d16] text-slate-200 font-mono border border-white/[0.08] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-cyan-500 disabled:opacity-60"
                placeholder="192.168.0.10"
              />
            </div>
            <div>
              <label className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
                Port
              </label>
              <input
                type="number"
                value={config.port}
                onChange={e => onUpdateConfig({ port: parseInt(e.target.value, 10) || 35000 })}
                disabled={isConnected}
                className="w-full bg-[#080d16] text-slate-200 font-mono border border-white/[0.08] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-cyan-500 disabled:opacity-60"
                placeholder="35000"
              />
            </div>
          </div>

          {/* Protocol Selector */}
          <div>
            <label className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block mb-1">
              OBD-II Protocol Selection (ATSP)
            </label>
            <select
              value={config.protocol}
              onChange={e => onUpdateConfig({ protocol: e.target.value })}
              disabled={isConnected}
              className="w-full bg-[#080d16] text-slate-200 border border-white/[0.08] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-cyan-500 disabled:opacity-60"
            >
              {protocols.map(p => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Hardware Transport Selector */}
          <div className="pt-2 border-t border-white/[0.04] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                Adapter Transport Link
              </span>
              <span className="text-[10px] font-mono text-slate-500">
                {activeTransport.toUpperCase()}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {[
                { id: 'simulator' as const, label: 'Simulator', icon: Cpu, available: true },
                { id: 'wifi' as const, label: 'Wi-Fi TCP', icon: Wifi, available: true },
                { id: 'ble' as const, label: 'BLE GATT', icon: Bluetooth, available: bleSupported },
                { id: 'usb' as const, label: 'USB Serial', icon: Usb, available: serialSupported },
              ].map((t) => {
                const Icon = t.icon;
                const isSelected = activeTransport === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={isConnected}
                    onClick={() => onUpdateConfig({ transportMode: t.id, useEmulator: t.id === 'simulator' })}
                    className={`min-h-[42px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition-colors disabled:opacity-50 ${
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-300'
                        : 'bg-[#080d16] border-white/[0.08] text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {activeTransport === 'ble' && !bleSupported && (
              <p className="text-[11px] text-amber-300/90 font-mono">
                Web Bluetooth requires Chrome/Edge on Android or Desktop over HTTPS.
              </p>
            )}
            {activeTransport === 'usb' && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                  USB Baud Rate
                </label>
                <select
                  value={config.serialBaudRate || 38400}
                  onChange={e => onUpdateConfig({ serialBaudRate: parseInt(e.target.value, 10) })}
                  disabled={isConnected}
                  className="bg-[#080d16] text-slate-200 font-mono border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-cyan-500"
                >
                  <option value={38400}>38,400 bps (Standard ELM327)</option>
                  <option value={115200}>115,200 bps (High-Speed / STN)</option>
                  <option value={9600}>9,600 bps (Legacy Clone)</option>
                </select>
              </div>
            )}
            {activeTransport === 'usb' && !serialSupported && (
              <p className="text-[11px] text-amber-300/90 font-mono">
                Web Serial requires Chrome/Edge Desktop. Use Wi-Fi TCP or BLE on mobile.
              </p>
            )}
          </div>

          {/* Android Native Runtime & Socket Mode */}
          <div className="pt-2 border-t border-white/[0.04] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <span className="text-slate-200 font-semibold block">
                    {runningOnAndroidNative ? 'Android APK Native Runtime' : 'Android Capacitor Socket Ready'}
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    {runningOnAndroidNative
                      ? 'Direct java.net.Socket bridge active for offline 192.168.0.10 Wi-Fi OBD-II adapters'
                      : 'Native TCP Socket plugin included in android/ project; web uses /api/obd bridge'}
                  </span>
                </div>
              </div>
              <span className={`text-[11px] font-mono font-semibold shrink-0 ${
                runningOnAndroidNative ? 'text-emerald-400' : 'text-cyan-400'
              }`}>
                {runningOnAndroidNative ? 'APK Native' : 'Web Bridge'}
              </span>
            </div>

            {runningOnAndroidNative && (
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={androidApiUrl}
                  onChange={(e) => {
                    setAndroidApiUrl(e.target.value);
                    setApiUrlSaved(false);
                  }}
                  placeholder="https://your-autoscan-server.run.app"
                  className="flex-1 min-w-0 bg-[#080d16] text-slate-200 font-mono text-[11px] px-2.5 py-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    setApiBaseUrl(androidApiUrl);
                    setApiUrlSaved(true);
                  }}
                  className="px-3 py-2 min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/[0.08] text-xs font-semibold shrink-0"
                >
                  {apiUrlSaved ? 'Saved' : 'Save API'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Initialization Sequence & Info Card */}
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-emerald-400" />
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Initialization Handshake Pipeline
              </h4>
            </div>
            <button
              onClick={() => setShowTerminal(!showTerminal)}
              className="flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>{showTerminal ? 'Hide Console' : 'Show Console'}</span>
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="font-mono text-cyan-400 font-bold">1. ATZ</span>
              <span className="text-slate-400 text-xs">&rarr; Warm reset ELM327 microcontroller</span>
            </div>
            <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="font-mono text-cyan-400 font-bold">2. ATE0</span>
              <span className="text-slate-400 text-xs">&rarr; Disable local echo of sent commands</span>
            </div>
            <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="font-mono text-cyan-400 font-bold">3. ATL0 &amp; ATH0</span>
              <span className="text-slate-400 text-xs">&rarr; Linefeeds off &amp; strip CAN headers</span>
            </div>
            <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="font-mono text-cyan-400 font-bold">4. ATSP0</span>
              <span className="text-slate-400 text-xs">&rarr; Auto-detect vehicle CAN/K-Line protocol</span>
            </div>
            <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#080d16] border border-white/[0.04]">
              <span className="font-mono text-cyan-400 font-bold">5. 0100</span>
              <span className="text-slate-400 text-xs">&rarr; Supported PIDs 01-20 (ECU handshake lock)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Diagnostic Low-Level Protocol Console: CAN Bus Sniffer vs Raw Terminal */}
      {showTerminal && (
        <div className="space-y-3 pt-2">
          {/* Console Tab Selector */}
          <div className="flex items-center gap-1 p-1 bg-[#0d121d] rounded-xl border border-white/[0.07]">
            <button
              type="button"
              onClick={() => setActiveConsoleTab('sniffer')}
              className={`flex-1 flex items-center justify-center gap-2 min-h-[40px] py-2 px-3 rounded-lg font-medium text-xs transition-colors ${
                activeConsoleTab === 'sniffer'
                  ? 'bg-slate-800 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
              }`}
            >
              <Binary className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="sm:hidden">CAN Sniffer</span>
              <span className="hidden sm:inline">CAN Bus Frame Sniffer &amp; Extended PIDs</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveConsoleTab('terminal')}
              className={`flex-1 flex items-center justify-center gap-2 min-h-[40px] py-2 px-3 rounded-lg font-medium text-xs transition-colors ${
                activeConsoleTab === 'terminal'
                  ? 'bg-slate-800 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
              }`}
            >
              <Terminal className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="sm:hidden">Raw Terminal</span>
              <span className="hidden sm:inline">Raw ELM327 Terminal Traffic</span>
            </button>
          </div>

          {/* Tab 1: CAN Bus Frame Sniffer */}
          {activeConsoleTab === 'sniffer' && (
            <CanBusSniffer
              isConnected={isConnected}
              onSendCommand={onSendCommand}
            />
          )}

          {/* Tab 2: Raw Terminal Hex Traffic Viewer */}
          {activeConsoleTab === 'terminal' && (
            <TerminalLogViewer
              logs={terminalLogs}
              onSendCommand={onSendCommand}
              onClearLogs={onClearLogs}
            />
          )}
        </div>
      )}

      {/* Download App to Phone Card (hidden automatically when installed) */}
      <DownloadAppCard />
    </div>
  );
};
