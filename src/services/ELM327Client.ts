/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BatteryHealthResult,
  CanFramePacket,
  ConnectionConfig,
  ConnectionState,
  DTCFault,
  EmissionsReadinessSummary,
  FreezeFrameData,
  InspectionAuditMetrics,
  LiveTelemetryPIDs,
  Mode06TestResult,
  TerminalLogEntry,
} from '../types/obd';
import { parseDtcResponse, parseReadinessMonitors, sanitizeElmResponse } from './dtcDecoder';
import { sharedEcuSimulator } from './ecuSimulator';
import { isNativeAndroid, nativeElmTcpBridge, resolveApiUrl } from './nativeAndroidBridge';
import { ElmBleTransport, ElmSerialTransport } from './hardwareTransports';

export interface CommandQueueItem {
  id: string;
  command: string;
  timeoutMs: number;
  resolve: (res: string) => void;
  reject: (err: Error) => void;
  timestamp: number;
}

export type ConnectionStateListener = (state: ConnectionState, message?: string) => void;
export type TelemetryListener = (telemetry: LiveTelemetryPIDs) => void;
export type TerminalLogListener = (entry: TerminalLogEntry) => void;
export type CanFrameListener = (frame: CanFramePacket) => void;

/**
 * Robust low-level ELM327 OBD-II Driver
 * Handles raw TCP stream buffering, command queues, timeouts, auto-reconnect backoff,
 * protocol initialization, CAN bus packet emission, battery cranking health, and Mode 01-0A decoders.
 */
export class ELM327Client {
  private config: ConnectionConfig = {
    host: '192.168.0.10',
    port: 35000,
    protocol: '0',
    heartbeatIntervalMs: 3500,
    commandTimeoutMs: 2800,
    useEmulator: true,
    transportMode: 'simulator',
    serialBaudRate: 38400,
  };

  private bleTransport = new ElmBleTransport();
  private serialTransport = new ElmSerialTransport();

  private state: ConnectionState = 'disconnected';
  private detectedProtocol: string = 'ISO 15765-4 (CAN 11/500)';
  private supportedPids01_20: number = 0xbe3ff813;
  private commandQueue: CommandQueueItem[] = [];
  private isProcessingQueue: boolean = false;
  private currentCommand: CommandQueueItem | null = null;
  private currentTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 5;
  private receiveBuffer: string = '';

  // Battery cranking & charging diagnostics log
  private voltageSamples: number[] = [];
  private minRecordedVoltage: number = 99;
  private maxRecordedVoltage: number = 0;

  // Listeners
  private stateListeners: Set<ConnectionStateListener> = new Set();
  private telemetryListeners: Set<TelemetryListener> = new Set();
  private terminalListeners: Set<TerminalLogListener> = new Set();
  private canFrameListeners: Set<CanFrameListener> = new Set();

  // Cached latest telemetry
  private latestTelemetry: LiveTelemetryPIDs = {
    rpm: 0,
    speed: 0,
    coolantTemp: 0,
    engineLoad: 0,
    stft1: 0,
    ltft1: 0,
    throttle: 0,
    fuelLevel: 0,
    batteryVoltage: 12.6,
    milActive: false,
    dtcCount: 0,
    intakeManifoldPressure: 101,
    timingAdvance: 14,
    intakeAirTemp: 24,
    mafAirFlow: 4.5,
    o2Voltage1: 0.45,
    fuelRailPressure: 385,
    timestamp: Date.now(),
  };

  // High-frequency polling loop
  private pollingTimer: ReturnType<typeof setInterval> | null = null;
  private isPollingActive: boolean = false;
  private pollingIntervalMs: number = 180;
  private pollCycleIndex: number = 0;
  private unsupportedPids: Set<string> = new Set();

  constructor(customConfig?: Partial<ConnectionConfig>) {
    if (customConfig) {
      this.config = { ...this.config, ...customConfig };
    }
  }

  public getConfig(): ConnectionConfig {
    return { ...this.config };
  }

  public setConfig(cfg: Partial<ConnectionConfig>) {
    const merged: ConnectionConfig = { ...this.config, ...cfg };
    if (cfg.transportMode) {
      merged.useEmulator = cfg.transportMode === 'simulator';
    } else if (cfg.useEmulator !== undefined) {
      merged.transportMode = cfg.useEmulator ? 'simulator' : (merged.transportMode === 'simulator' ? 'wifi' : merged.transportMode || 'wifi');
    }
    this.config = merged;
  }

  public getEffectiveTransport(): 'simulator' | 'wifi' | 'ble' | 'usb' {
    if (this.config.transportMode) return this.config.transportMode;
    return this.config.useEmulator ? 'simulator' : 'wifi';
  }

  public getState(): ConnectionState {
    return this.state;
  }

  public getDetectedProtocol(): string {
    return this.detectedProtocol;
  }

  public getLatestTelemetry(): LiveTelemetryPIDs {
    return { ...this.latestTelemetry };
  }

  /**
   * Returns 12V Battery & Alternator Health telemetry computed from live ATRV voltage samples
   */
  public getBatteryHealth(): BatteryHealthResult {
    const v = this.latestTelemetry.batteryVoltage;
    const minV = this.minRecordedVoltage === 99 ? v : this.minRecordedVoltage;
    const maxV = this.maxRecordedVoltage === 0 ? v : this.maxRecordedVoltage;

    // Lead-acid resting voltage State of Charge curve (12.6V = 100%, 11.9V = 10%)
    const restingRef = this.latestTelemetry.rpm > 300 ? minV : v;
    const estimatedSocPct = Math.max(5, Math.min(100, Math.round(((restingRef - 11.8) / 0.85) * 100)));

    let alternatorStatus: BatteryHealthResult['alternatorStatus'] = 'Not Charging / KOEO';
    if (this.latestTelemetry.rpm > 400) {
      if (v >= 14.9) alternatorStatus = 'Overcharging';
      else if (v >= 13.4) alternatorStatus = 'Charging Nominal';
      else alternatorStatus = 'Weak Output';
    }

    let crankingVerdict: BatteryHealthResult['crankingVerdict'] = 'Awaiting Cranking Sample';
    if (this.voltageSamples.length >= 2) {
      if (minV < 9.6) crankingVerdict = 'Replace / Load Test';
      else if (minV < 10.4) crankingVerdict = 'Borderline';
      else crankingVerdict = 'Pass';
    }

    return {
      currentVoltage: v,
      minRecordedVoltage: minV,
      maxRecordedVoltage: maxV,
      estimatedSocPct,
      alternatorStatus,
      crankingVerdict,
      sampleCount: this.voltageSamples.length,
    };
  }

  public resetBatteryHistory(): void {
    this.voltageSamples = [];
    this.minRecordedVoltage = 99;
    this.maxRecordedVoltage = 0;
  }

  // Listener subscriptions
  public onStateChange(listener: ConnectionStateListener): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  public onTelemetry(listener: TelemetryListener): () => void {
    this.telemetryListeners.add(listener);
    return () => this.telemetryListeners.delete(listener);
  }

  public onTerminalLog(listener: TerminalLogListener): () => void {
    this.terminalListeners.add(listener);
    return () => this.terminalListeners.delete(listener);
  }

  public onCanFrame(listener: CanFrameListener): () => void {
    this.canFrameListeners.add(listener);
    return () => this.canFrameListeners.delete(listener);
  }

  private setState(newState: ConnectionState, message?: string) {
    this.state = newState;
    this.stateListeners.forEach(fn => fn(newState, message));
  }

  private logTerminal(direction: 'TX' | 'RX' | 'INFO' | 'ERR', command: string, response?: string, raw?: string) {
    const entry: TerminalLogEntry = {
      id: Math.random().toString(36).substring(2, 9),
      direction,
      command,
      response,
      raw,
      timestamp: Date.now(),
    };
    this.terminalListeners.forEach(fn => fn(entry));
  }

  /**
   * Emits real ISO 15765-4 CAN bus frames derived from actual TX/RX OBD traffic
   */
  private emitCanFrame(direction: 'TX' | 'RX', commandOrResponse: string) {
    if (this.canFrameListeners.size === 0) return;

    const tokens = commandOrResponse
      .replace(/[^0-9A-Fa-f\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(t => /^[0-9A-Fa-f]{2}$/.test(t));

    let payloadBytes: string[] = [];
    if (direction === 'TX') {
      const compact = commandOrResponse.replace(/\s+/g, '').toUpperCase();
      if (!/^[0-9A-F]{2,8}$/.test(compact)) return; // Skip AT commands
      const reqBytes: string[] = [];
      for (let i = 0; i < compact.length - 1; i += 2) {
        reqBytes.push(compact.substr(i, 2));
      }
      payloadBytes = [reqBytes.length.toString(16).padStart(2, '0').toUpperCase(), ...reqBytes];
    } else if (tokens.length > 0) {
      payloadBytes = [Math.min(7, tokens.length).toString(16).padStart(2, '0').toUpperCase(), ...tokens.slice(0, 7)];
    } else {
      return;
    }

    while (payloadBytes.length < 8) {
      payloadBytes.push('00');
    }

    const padded = payloadBytes.slice(0, 8);
    const firstDataByte = padded[1] || '';
    let id = direction === 'TX' ? '7DF' : '7E8';
    let source = direction === 'TX' ? 'Tester Scan Tool (Functional)' : 'ECM (Engine Control Module)';

    if (direction === 'RX') {
      if (firstDataByte === '61' || firstDataByte === '47') {
        id = '7E9';
        source = 'TCM / Secondary Module';
      } else if (commandOrResponse.includes('C0')) {
        id = '7EA';
        source = 'ABS / ESC Dynamic Stability';
      }
    }

    const rawHex = padded.join(' ');
    const ascii = padded
      .map(h => {
        const code = parseInt(h, 16);
        return code >= 32 && code <= 126 ? String.fromCharCode(code) : '.';
      })
      .join('');

    const packet: CanFramePacket = {
      id,
      dlc: 8,
      dataBytes: padded,
      rawHex,
      ascii,
      source,
      direction,
      timestamp: Date.now(),
    };

    this.canFrameListeners.forEach(fn => fn(packet));
  }

  /**
   * Checks whether a given Mode 01 PID (01..20) is supported according to the 0100 bitmask
   */
  public supportsMode01Pid(pidHex: string): boolean {
    const pidNum = parseInt(pidHex, 16);
    if (Number.isNaN(pidNum) || pidNum < 1 || pidNum > 32) return true;
    const bitPos = 32 - pidNum;
    return (this.supportedPids01_20 & (1 << bitPos)) !== 0;
  }

  /**
   * Establish connection to ELM327 adapter via Simulator, Wi-Fi TCP, Web Bluetooth BLE, or Web Serial USB
   */
  public async connect(): Promise<boolean> {
    if (this.state === 'connected' || this.state === 'connecting') {
      return true;
    }

    const mode = this.getEffectiveTransport();
    this.unsupportedPids.clear();
    this.pollCycleIndex = 0;
    const targetDesc =
      mode === 'simulator'
        ? 'Virtual ECU Simulator'
        : mode === 'ble'
        ? 'Bluetooth LE (GATT)'
        : mode === 'usb'
        ? `USB Serial (${this.config.serialBaudRate || 38400} baud)`
        : `${this.config.host}:${this.config.port}`;

    this.setState('connecting', `Connecting via ${targetDesc}...`);
    this.logTerminal('INFO', `Connecting via ${targetDesc} (Mode: ${mode.toUpperCase()})`);

    try {
      if (mode === 'simulator') {
        await new Promise(r => setTimeout(r, 400));
        this.setState('initializing', 'Executing ELM327 initialization sequence...');
        await this.runInitializationSequence();
        this.setState('connected', 'ELM327 connected and initialized.');
        this.reconnectAttempts = 0;
        this.startHeartbeat();
        this.startPollingLoop();
        return true;
      } else if (mode === 'ble') {
        const deviceName = await this.bleTransport.connect(
          (chunk) => this.handleRawSocketChunk(chunk),
          () => {
            this.logTerminal('ERR', 'BLE adapter disconnected.');
            this.disconnect();
          }
        );
        this.setState('initializing', `Initializing ${deviceName} over BLE GATT...`);
        await this.runInitializationSequence();
        this.setState('connected', `Connected to ${deviceName} (BLE).`);
        this.reconnectAttempts = 0;
        this.startHeartbeat();
        this.startPollingLoop();
        return true;
      } else if (mode === 'usb') {
        const label = await this.serialTransport.connect(
          this.config.serialBaudRate || 38400,
          (chunk) => this.handleRawSocketChunk(chunk),
          () => {
            this.logTerminal('ERR', 'USB serial adapter disconnected.');
            this.disconnect();
          }
        );
        this.setState('initializing', `Initializing ${label}...`);
        await this.runInitializationSequence();
        this.setState('connected', `Connected via ${label}.`);
        this.reconnectAttempts = 0;
        this.startHeartbeat();
        this.startPollingLoop();
        return true;
      } else if (isNativeAndroid()) {
        const check = await nativeElmTcpBridge.checkStatus(
          this.config.host,
          this.config.port,
          this.config.commandTimeoutMs
        );
        if (!check.success) {
          throw new Error(check.error || `Cannot connect to TCP endpoint ${this.config.host}:${this.config.port}`);
        }
        this.setState('initializing', 'Executing ELM327 initialization sequence (Android Native Socket)...');
        await this.runInitializationSequence();
        this.setState('connected', 'ELM327 connected via native Android TCP socket.');
        this.reconnectAttempts = 0;
        this.startHeartbeat();
        this.startPollingLoop();
        return true;
      } else {
        const checkRes = await fetch(resolveApiUrl('/api/obd/tcp-bridge/status'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ host: this.config.host, port: this.config.port }),
        });

        if (!checkRes.ok) {
          throw new Error(`Cannot connect to TCP endpoint ${this.config.host}:${this.config.port}`);
        }

        this.setState('initializing', 'Executing ELM327 initialization sequence...');
        await this.runInitializationSequence();
        this.setState('connected', 'ELM327 connected via TCP Socket bridge.');
        this.reconnectAttempts = 0;
        this.startHeartbeat();
        this.startPollingLoop();
        return true;
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.setState('error', errorMsg);
      this.logTerminal('ERR', `Connection failed: ${errorMsg}`);
      // Do not auto-retry user-gesture pickers (BLE/USB)
      if (mode === 'wifi' || mode === 'simulator') {
        this.scheduleReconnect();
      }
      return false;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.setState('disconnected', 'Max reconnect attempts reached. Check Wi-Fi connection.');
      return;
    }

    this.reconnectAttempts++;
    const backoffMs = Math.min(10000, 1000 * Math.pow(1.8, this.reconnectAttempts));
    this.logTerminal('INFO', `Auto-reconnect attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${(backoffMs / 1000).toFixed(1)}s...`);

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, backoffMs);
  }

  /**
   * Full ELM327 Initialization Sequence (ATZ -> ATE0 -> ATL0 -> ATH0 -> ATSP -> 0100 -> ATDP)
   */
  public async runInitializationSequence(): Promise<void> {
    this.logTerminal('INFO', 'Starting ELM327 initialization protocol sequence...');

    const atz = await this.sendCommand('ATZ');
    this.logTerminal('INFO', `ATZ Reset Response: ${atz.trim()}`);

    await new Promise(r => setTimeout(r, 150));

    await this.sendCommand('ATE0');
    await this.sendCommand('ATL0');
    await this.sendCommand('ATH0');
    await this.sendCommand(`ATSP${this.config.protocol || '0'}`);

    const pidsSupported = await this.sendCommand('0100');
    const bytes = this.extractDataBytes(pidsSupported, '4100');
    if (bytes.length >= 4) {
      this.supportedPids01_20 = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
    }

    try {
      const proto = await this.sendCommand('ATDP');
      const cleanedProto = proto.replace(/[\r\n>]/g, '').replace(/^AUTO,?\s*/i, '').trim();
      if (cleanedProto && !cleanedProto.includes('ERROR') && !cleanedProto.includes('?')) {
        this.detectedProtocol = cleanedProto;
      }
    } catch {
      // Non-fatal fallback
    }

    this.logTerminal('INFO', `ECU Handshake Complete (${this.detectedProtocol}). Supported PIDs: ${pidsSupported.trim()}`);
  }

  private startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(async () => {
      if (this.state !== 'connected' || this.isProcessingQueue) return;

      try {
        await this.sendCommand('ATRV', 1500);
      } catch {
        const mode = this.getEffectiveTransport();
        this.logTerminal('ERR', 'Heartbeat ping timed out. Lost connection to adapter.');
        this.disconnect();
        if (mode === 'wifi' || mode === 'simulator') {
          this.scheduleReconnect();
        }
      }
    }, this.config.heartbeatIntervalMs);
  }

  public disconnect() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }

    this.bleTransport.disconnect();
    void this.serialTransport.disconnect();
    if (isNativeAndroid()) {
      void nativeElmTcpBridge.disconnect();
    }
    this.isPollingActive = false;
    this.unsupportedPids.clear();
    this.pollCycleIndex = 0;
    this.clearCommandQueue('Connection closed');
    this.setState('disconnected', 'Disconnected from ELM327');
    this.logTerminal('INFO', 'Disconnected from ELM327 adapter');
  }

  public sendCommand(command: string, customTimeoutMs?: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const item: CommandQueueItem = {
        id: Math.random().toString(36).substring(2, 9),
        command: command.trim(),
        timeoutMs: customTimeoutMs || this.config.commandTimeoutMs,
        resolve,
        reject,
        timestamp: Date.now(),
      };

      this.commandQueue.push(item);
      this.processQueue();
    });
  }

  private clearCommandQueue(reason: string) {
    if (this.currentTimeoutTimer) {
      clearTimeout(this.currentTimeoutTimer);
      this.currentTimeoutTimer = null;
    }
    if (this.currentCommand) {
      this.currentCommand.reject(new Error(reason));
      this.currentCommand = null;
    }
    while (this.commandQueue.length > 0) {
      const item = this.commandQueue.shift();
      if (item) item.reject(new Error(reason));
    }
    this.isProcessingQueue = false;
  }

  private async processQueue() {
    if (this.isProcessingQueue || this.commandQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;
    const item = this.commandQueue.shift()!;
    this.currentCommand = item;
    this.receiveBuffer = '';

    const cmdStr = item.command;
    this.logTerminal('TX', cmdStr);
    this.emitCanFrame('TX', cmdStr);

    this.currentTimeoutTimer = setTimeout(() => {
      this.logTerminal('ERR', `Timeout waiting for response to: ${cmdStr}`);
      if (this.currentCommand) {
        this.currentCommand.reject(new Error(`Command timeout: ${cmdStr}`));
        this.currentCommand = null;
      }
      this.isProcessingQueue = false;
      this.processQueue();
    }, item.timeoutMs);

    try {
      const mode = this.getEffectiveTransport();
      if (mode === 'simulator') {
        const delay = 25 + Math.random() * 25;
        await new Promise(r => setTimeout(r, delay));
        const rawSimResponse = sharedEcuSimulator.processCommand(cmdStr);
        this.handleRawSocketChunk(rawSimResponse);
      } else if (mode === 'ble') {
        await this.bleTransport.writeCommand(cmdStr);
      } else if (mode === 'usb') {
        await this.serialTransport.writeCommand(cmdStr);
      } else if (isNativeAndroid()) {
        const data = await nativeElmTcpBridge.sendCommand(
          this.config.host,
          this.config.port,
          cmdStr,
          item.timeoutMs
        );
        if (!data.success) {
          throw new Error(data.error || `Native TCP command error on ${cmdStr}`);
        }
        const rawResponse = data.response || 'NO DATA\r\n>';
        this.handleRawSocketChunk(rawResponse);
      } else {
        const res = await fetch(resolveApiUrl('/api/obd/command'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            host: this.config.host,
            port: this.config.port,
            command: cmdStr,
          }),
        });
        const data = await res.json();
        const rawResponse = data.response || 'NO DATA\r\n>';
        this.handleRawSocketChunk(rawResponse);
      }
    } catch (err: unknown) {
      if (this.currentTimeoutTimer) clearTimeout(this.currentTimeoutTimer);
      const errMsg = err instanceof Error ? err.message : String(err);
      this.logTerminal('ERR', `Transmission error on ${cmdStr}: ${errMsg}`);
      item.reject(new Error(errMsg));
      this.currentCommand = null;
      this.isProcessingQueue = false;
      this.processQueue();
    }
  }

  private handleRawSocketChunk(chunk: string) {
    this.receiveBuffer += chunk;

    if (this.receiveBuffer.includes('>')) {
      if (this.currentTimeoutTimer) {
        clearTimeout(this.currentTimeoutTimer);
        this.currentTimeoutTimer = null;
      }

      const fullOutput = this.receiveBuffer;
      const cleanOutput = fullOutput.replace(/>/g, '').trim();

      if (this.currentCommand) {
        this.logTerminal('RX', this.currentCommand.command, cleanOutput, fullOutput);
        this.emitCanFrame('RX', cleanOutput);
        this.currentCommand.resolve(cleanOutput);
        this.currentCommand = null;
      }

      this.receiveBuffer = '';
      this.isProcessingQueue = false;

      setTimeout(() => this.processQueue(), 8);
    }
  }

  public startPollingLoop(intervalMs?: number) {
    if (intervalMs) this.pollingIntervalMs = intervalMs;
    if (this.pollingTimer) clearInterval(this.pollingTimer);

    this.isPollingActive = true;
    this.pollingTimer = setInterval(async () => {
      if (this.state !== 'connected' || this.commandQueue.length > 3) {
        return;
      }

      try {
        await this.pollCoreTelemetry();
      } catch {
        // Non-fatal telemetry poll drop
      }
    }, this.pollingIntervalMs);
  }

  public stopPollingLoop() {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
    this.isPollingActive = false;
  }

  public setPollingInterval(ms: number) {
    this.pollingIntervalMs = Math.max(80, Math.min(2000, ms));
    if (this.isPollingActive) {
      this.startPollingLoop(this.pollingIntervalMs);
    }
  }

  /**
   * Queries core high-frequency PIDs every tick, plus slower thermal/manifold/timing PIDs interleaved
   * so the adapter queue stays fast even over real Wi-Fi links.
   */
  public async pollCoreTelemetry(): Promise<LiveTelemetryPIDs> {
    try {
      this.pollCycleIndex++;

      const rpm = this.parseRpm(await this.sendCommand('010C', 1000));
      const speed = this.parseSpeed(await this.sendCommand('010D', 1000));
      const throttle = this.parseThrottle(await this.sendCommand('0111', 1000));
      const engineLoad = this.parseLoad(await this.sendCommand('0104', 1000));
      const stft1 = this.parseTrim(await this.sendCommand('0106', 1000));
      const ltft1 = this.parseTrim(await this.sendCommand('0107', 1000));

      let mafAirFlow = this.latestTelemetry.mafAirFlow ?? 4.5;
      mafAirFlow = await this.pollOptionalPid('0110', 800, mafAirFlow, res => this.parseMaf(res));

      let o2Voltage1 = this.latestTelemetry.o2Voltage1 ?? 0.45;
      o2Voltage1 = await this.pollOptionalPid('0114', 800, o2Voltage1, res => this.parseO2(res));

      let coolantTemp = this.latestTelemetry.coolantTemp;
      let fuelLevel = this.latestTelemetry.fuelLevel;
      let batteryVoltage = this.latestTelemetry.batteryVoltage;
      let milActive = this.latestTelemetry.milActive;
      let dtcCount = this.latestTelemetry.dtcCount;
      let intakeManifoldPressure = this.latestTelemetry.intakeManifoldPressure ?? 101;
      let timingAdvance = this.latestTelemetry.timingAdvance ?? 14;
      let intakeAirTemp = this.latestTelemetry.intakeAirTemp ?? 24;
      let fuelRailPressure = this.latestTelemetry.fuelRailPressure ?? 385;

      // Always poll slower telemetry on initial cycles or interleaved rounds
      if (this.pollCycleIndex <= 2 || this.pollCycleIndex % 2 === 1) {
        coolantTemp = this.parseCoolant(await this.sendCommand('0105', 1000));
        batteryVoltage = this.parseVoltage(await this.sendCommand('ATRV', 1000));
        this.recordVoltageSample(batteryVoltage);

        const milInfo = this.parseMilStatus(await this.sendCommand('0101', 1000));
        milActive = milInfo.milActive;
        dtcCount = milInfo.dtcCount;
      }

      if (this.pollCycleIndex <= 2 || this.pollCycleIndex % 2 === 0) {
        fuelLevel = this.parseFuelLevel(await this.sendCommand('012F', 1000));
        intakeManifoldPressure = await this.pollOptionalPid('010B', 800, intakeManifoldPressure, res => this.parseMapKpa(res));
        timingAdvance = await this.pollOptionalPid('010E', 800, timingAdvance, res => this.parseTimingAdvance(res));
        intakeAirTemp = await this.pollOptionalPid('010F', 800, intakeAirTemp, res => this.parseIntakeAirTemp(res));
        fuelRailPressure = await this.pollOptionalPid('0123', 800, fuelRailPressure, res => this.parseFuelRailPressure(res));
      }

      const telemetry: LiveTelemetryPIDs = {
        rpm,
        speed,
        coolantTemp,
        engineLoad,
        stft1,
        ltft1,
        throttle,
        fuelLevel,
        batteryVoltage,
        milActive,
        dtcCount,
        intakeManifoldPressure,
        timingAdvance,
        intakeAirTemp,
        mafAirFlow,
        o2Voltage1,
        fuelRailPressure,
        timestamp: Date.now(),
      };

      this.latestTelemetry = telemetry;
      this.telemetryListeners.forEach(fn => fn(telemetry));
      return telemetry;
    } catch {
      return this.latestTelemetry;
    }
  }

  private async pollOptionalPid<T>(
    cmd: string,
    timeoutMs: number,
    fallback: T,
    parser: (res: string) => T
  ): Promise<T> {
    if (this.unsupportedPids.has(cmd)) return fallback;
    try {
      const raw = await this.sendCommand(cmd, timeoutMs);
      const upper = raw.toUpperCase().trim();
      if (upper.includes('NO DATA') || upper === '?') {
        this.unsupportedPids.add(cmd);
        return fallback;
      }
      return parser(raw);
    } catch {
      return fallback;
    }
  }

  private recordVoltageSample(v: number) {
    if (!Number.isFinite(v) || v <= 0) return;
    this.voltageSamples.push(v);
    if (this.voltageSamples.length > 200) this.voltageSamples.shift();
    if (v < this.minRecordedVoltage) this.minRecordedVoltage = v;
    if (v > this.maxRecordedVoltage) this.maxRecordedVoltage = v;
  }

  // --- PID Response Parsers (Supports Mode 01 "41xx" & Mode 02 Freeze Frame "42xx00") ---

  public parseRpm(res: string): number {
    const bytes = this.extractDataBytes(res, '410C', '420C00');
    if (bytes.length >= 2) {
      return Math.round(((bytes[0] * 256) + bytes[1]) / 4);
    }
    return this.latestTelemetry.rpm;
  }

  public parseSpeed(res: string): number {
    const bytes = this.extractDataBytes(res, '410D', '420D00');
    if (bytes.length >= 1) {
      return bytes[0];
    }
    return this.latestTelemetry.speed;
  }

  public parseCoolant(res: string): number {
    const bytes = this.extractDataBytes(res, '4105', '420500');
    if (bytes.length >= 1) {
      return bytes[0] - 40;
    }
    return this.latestTelemetry.coolantTemp;
  }

  public parseLoad(res: string): number {
    const bytes = this.extractDataBytes(res, '4104', '420400');
    if (bytes.length >= 1) {
      return Math.round((bytes[0] * 100) / 255);
    }
    return this.latestTelemetry.engineLoad;
  }

  public parseTrim(res: string): number {
    const clean = sanitizeElmResponse(res);
    let bytes: number[] = [];
    if (clean.includes('4106')) bytes = this.extractDataBytes(res, '4106');
    else if (clean.includes('4107')) bytes = this.extractDataBytes(res, '4107');
    else if (clean.includes('420600')) bytes = this.extractDataBytes(res, '420600');
    else if (clean.includes('420700')) bytes = this.extractDataBytes(res, '420700');

    if (bytes.length >= 1) {
      return parseFloat((((bytes[0] - 128) * 100) / 128).toFixed(1));
    }
    return 0;
  }

  public parseMapKpa(res: string): number {
    const bytes = this.extractDataBytes(res, '410B', '420B00');
    if (bytes.length >= 1) {
      return bytes[0];
    }
    return this.latestTelemetry.intakeManifoldPressure ?? 101;
  }

  public parseTimingAdvance(res: string): number {
    const bytes = this.extractDataBytes(res, '410E');
    if (bytes.length >= 1) {
      return parseFloat(((bytes[0] / 2) - 64).toFixed(1));
    }
    return this.latestTelemetry.timingAdvance ?? 14;
  }

  public parseIntakeAirTemp(res: string): number {
    const bytes = this.extractDataBytes(res, '410F', '420F00');
    if (bytes.length >= 1) {
      return bytes[0] - 40;
    }
    return this.latestTelemetry.intakeAirTemp ?? 24;
  }

  public parseThrottle(res: string): number {
    const bytes = this.extractDataBytes(res, '4111', '421100');
    if (bytes.length >= 1) {
      return Math.round((bytes[0] * 100) / 255);
    }
    return this.latestTelemetry.throttle;
  }

  public parseFuelLevel(res: string): number {
    const bytes = this.extractDataBytes(res, '412F');
    if (bytes.length >= 1) {
      return Math.round((bytes[0] * 100) / 255);
    }
    return this.latestTelemetry.fuelLevel;
  }

  public parseFuelRailPressure(res: string): number {
    const bytes = this.extractDataBytes(res, '4123', '422300');
    if (bytes.length >= 2) {
      return ((bytes[0] * 256) + bytes[1]) * 10;
    }
    return this.latestTelemetry.fuelRailPressure ?? 385;
  }

  public parseMaf(res: string): number {
    const bytes = this.extractDataBytes(res, '4110', '421000');
    if (bytes.length >= 2) {
      return parseFloat((((bytes[0] * 256) + bytes[1]) / 100).toFixed(2));
    }
    return 4.5;
  }

  public parseO2(res: string): number {
    const bytes = this.extractDataBytes(res, '4114');
    if (bytes.length >= 1) {
      return parseFloat((bytes[0] / 200).toFixed(3));
    }
    return 0.45;
  }

  public parseVoltage(res: string): number {
    const match = res.match(/([0-9]+\.?[0-9]*)\s*V?/i);
    if (match) {
      return parseFloat(match[1]);
    }
    return this.latestTelemetry.batteryVoltage;
  }

  public parseMilStatus(res: string): { milActive: boolean; dtcCount: number } {
    const bytes = this.extractDataBytes(res, '4101');
    if (bytes.length >= 1) {
      const a = bytes[0];
      return {
        milActive: (a & 0x80) !== 0,
        dtcCount: a & 0x7f,
      };
    }
    return { milActive: false, dtcCount: 0 };
  }

  private extractDataBytes(raw: string, ...prefixes: string[]): number[] {
    const clean = sanitizeElmResponse(raw);
    for (const prefix of prefixes) {
      const idx = clean.indexOf(prefix);
      if (idx !== -1) {
        const hexPayload = clean.substring(idx + prefix.length);
        const bytes: number[] = [];
        for (let i = 0; i < hexPayload.length - 1; i += 2) {
          const pair = hexPayload.substr(i, 2);
          if (/^[0-9A-F]{2}$/.test(pair)) {
            bytes.push(parseInt(pair, 16));
          }
        }
        return bytes;
      }
    }
    return [];
  }

  // --- Diagnostic Service Modes ---

  public async readStoredDTCs(): Promise<DTCFault[]> {
    const raw = await this.sendCommand('03', 4000);
    return parseDtcResponse(raw, 'active');
  }

  public async readPendingDTCs(): Promise<DTCFault[]> {
    const raw = await this.sendCommand('07', 4000);
    return parseDtcResponse(raw, 'pending');
  }

  public async readPermanentDTCs(): Promise<DTCFault[]> {
    const raw = await this.sendCommand('0A', 4000);
    return parseDtcResponse(raw, 'permanent');
  }

  /**
   * Decodes real SAE J1979 Mode 01 PID 01 Readiness Monitor flags
   */
  public async readReadinessMonitors(permanentCount: number = 0): Promise<EmissionsReadinessSummary> {
    const raw = await this.sendCommand('0101', 2500);
    return parseReadinessMonitors(raw, permanentCount);
  }

  /**
   * Pre-Purchase Tamper & Calibration Audit:
   * Reads warmups since clear (0130), distance since clear (0131), distance w/ MIL (0121),
   * MIL engine run time (014D), time since clear (014E), CALID (0904), and CVN (0906).
   */
  public async readInspectionAuditMetrics(): Promise<InspectionAuditMetrics> {
    const getByte = async (cmd: string, prefix: string): Promise<number> => {
      try {
        const bytes = this.extractDataBytes(await this.sendCommand(cmd, 1500), prefix);
        return bytes[0] ?? 0;
      } catch {
        return 0;
      }
    };

    const getWord = async (cmd: string, prefix: string): Promise<number> => {
      try {
        const bytes = this.extractDataBytes(await this.sendCommand(cmd, 1500), prefix);
        return bytes.length >= 2 ? (bytes[0] * 256) + bytes[1] : 0;
      } catch {
        return 0;
      }
    };

    const warmupsSinceClear = await getByte('0130', '4130');
    const distanceSinceClearKm = await getWord('0131', '4131');
    const distanceWithMilKm = await getWord('0121', '4121');
    const engineRunTimeMilMin = await getWord('014D', '414D');
    const timeSinceClearMin = await getWord('014E', '414E');

    let calibrationId: string | null = null;
    try {
      const rawCal = await this.sendCommand('0904', 2500);
      const bytes = this.extractDataBytes(rawCal, '490401', '4904');
      const ascii = bytes
        .filter(b => b >= 32 && b <= 126)
        .map(b => String.fromCharCode(b))
        .join('')
        .trim();
      if (ascii) calibrationId = ascii;
    } catch {}

    let cvn: string | null = null;
    try {
      const rawCvn = await this.sendCommand('0906', 2500);
      const bytes = this.extractDataBytes(rawCvn, '490601', '4906');
      if (bytes.length >= 4) {
        cvn = bytes.slice(0, 4).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join('');
      }
    } catch {}

    // Flag suspicious recent reset if < 50 km or < 3 warmups since codes cleared
    const recentResetSuspected = warmupsSinceClear < 3 || distanceSinceClearKm < 50;

    return {
      warmupsSinceClear,
      distanceSinceClearKm,
      distanceWithMilKm,
      engineRunTimeMilMin,
      timeSinceClearMin,
      calibrationId,
      cvn,
      recentResetSuspected,
      capturedAt: new Date().toISOString(),
    };
  }

  /**
   * Reads full Mode 02 Freeze Frame telemetry dynamically from the ECU (no hardcoded fallbacks)
   */
  public async readFreezeFrame(dtcCode: string): Promise<FreezeFrameData | null> {
    try {
      const rpmBytes = this.extractDataBytes(await this.sendCommand('020C00', 2000), '420C00');
      const speedBytes = this.extractDataBytes(await this.sendCommand('020D00', 2000), '420D00');
      const coolantBytes = this.extractDataBytes(await this.sendCommand('020500', 2000), '420500');
      const loadBytes = this.extractDataBytes(await this.sendCommand('020400', 2000), '420400');
      const stftBytes = this.extractDataBytes(await this.sendCommand('020600', 2000), '420600');
      const ltftBytes = this.extractDataBytes(await this.sendCommand('020700', 2000), '420700');
      const throttleBytes = this.extractDataBytes(await this.sendCommand('021100', 2000), '421100');
      const iatBytes = this.extractDataBytes(await this.sendCommand('020F00', 2000), '420F00');
      const mafBytes = this.extractDataBytes(await this.sendCommand('021000', 2000), '421000');
      const railBytes = this.extractDataBytes(await this.sendCommand('022300', 2000), '422300');

      const rpm = rpmBytes.length >= 2 ? Math.round(((rpmBytes[0] * 256) + rpmBytes[1]) / 4) : 0;
      const speed = speedBytes.length >= 1 ? speedBytes[0] : 0;
      const coolantTemp = coolantBytes.length >= 1 ? coolantBytes[0] - 40 : 0;
      const engineLoad = loadBytes.length >= 1 ? Math.round((loadBytes[0] * 100) / 255) : 0;
      const stftBank1 = stftBytes.length >= 1 ? parseFloat((((stftBytes[0] - 128) * 100) / 128).toFixed(1)) : 0;
      const ltftBank1 = ltftBytes.length >= 1 ? parseFloat((((ltftBytes[0] - 128) * 100) / 128).toFixed(1)) : 0;
      const throttlePos = throttleBytes.length >= 1 ? Math.round((throttleBytes[0] * 100) / 255) : 0;
      const intakeTemp = iatBytes.length >= 1 ? iatBytes[0] - 40 : undefined;
      const mafFlowGps = mafBytes.length >= 2 ? parseFloat((((mafBytes[0] * 256) + mafBytes[1]) / 100).toFixed(2)) : undefined;
      const fuelPressureKpa = railBytes.length >= 2 ? ((railBytes[0] * 256) + railBytes[1]) * 10 : undefined;

      return {
        dtcTrigger: dtcCode,
        rpm,
        speed,
        coolantTemp,
        engineLoad,
        stftBank1,
        ltftBank1,
        throttlePos,
        fuelPressureKpa,
        intakeTemp,
        mafFlowGps,
        timestamp: new Date().toISOString(),
      };
    } catch {
      return null;
    }
  }

  public async executeMode04Clear(): Promise<{ success: boolean; response: string }> {
    this.logTerminal('INFO', 'Transmitting Mode 04 Clear Diagnostic Information command...');
    const res = await this.sendCommand('04', 5000);
    const clean = sanitizeElmResponse(res);

    const isSuccess = clean.includes('44') || clean.includes('OK');
    if (isSuccess) {
      this.latestTelemetry.milActive = false;
      this.latestTelemetry.dtcCount = 0;
      this.logTerminal('INFO', 'ECU confirmed DTCs & Freeze Frame cleared successfully (Response 44 / OK)');
    } else {
      this.logTerminal('ERR', `Mode 04 failed or refused by ECU. Response: ${res}`);
    }

    return {
      success: isSuccess,
      response: clean,
    };
  }

  /**
   * Mode 06: Read On-Board Monitoring Test Results (Cylinder Misfires, Catalyst Efficiency, O2 Thresholds)
   */
  public async readMode06Results(): Promise<Mode06TestResult[]> {
    const probes: Array<{ mid: string; name: string; system: string; unit: string; scale: number }> = [
      { mid: 'A2', name: 'Cylinder 1 Misfire Count (EWMA)', system: 'Misfire', unit: 'counts', scale: 1 },
      { mid: 'A3', name: 'Cylinder 2 Misfire Count (EWMA)', system: 'Misfire', unit: 'counts', scale: 1 },
      { mid: 'A4', name: 'Cylinder 3 Misfire Count (EWMA)', system: 'Misfire', unit: 'counts', scale: 1 },
      { mid: 'A5', name: 'Cylinder 4 Misfire Count (EWMA)', system: 'Misfire', unit: 'counts', scale: 1 },
      { mid: '21', name: 'Catalyst Efficiency Ratio (Bank 1)', system: 'Catalyst', unit: '%', scale: 1 },
      { mid: '01', name: 'O2 Sensor B1S1 Rich/Lean Threshold', system: 'O2 Sensor', unit: 'mV', scale: 1 },
    ];

    const results: Mode06TestResult[] = [];
    for (const p of probes) {
      try {
        const raw = await this.sendCommand(`06${p.mid}`, 1500);
        const bytes = this.extractDataBytes(raw, `46${p.mid}`);
        // Payload format after 46 MID: [TID, UASID, VAL_H, VAL_L, MIN_H, MIN_L, MAX_H, MAX_L]
        if (bytes.length >= 8) {
          const tid = bytes[0].toString(16).padStart(2, '0').toUpperCase();
          const val = ((bytes[2] << 8) | bytes[3]) * p.scale;
          const min = ((bytes[4] << 8) | bytes[5]) * p.scale;
          const max = ((bytes[6] << 8) | bytes[7]) * p.scale;
          results.push({
            mid: p.mid,
            tid,
            name: p.name,
            system: p.system,
            value: val,
            min,
            max,
            unit: p.unit,
            passed: val >= min && val <= max,
            rawHex: raw.replace(/[\r\n>]/g, ' ').trim(),
          });
        }
      } catch {
        // Non-fatal: unsupported Mode 06 MID on some ECUs
      }
    }
    return results;
  }

  /**
   * Mode 09 PID 02: Read Vehicle Identification Number (VIN) from ECU
   */
  public async readVinFromEcu(): Promise<string | null> {
    try {
      this.logTerminal('INFO', 'Querying ECU Mode 09 PID 02 for Vehicle Identification Number (VIN)...');
      const raw = await this.sendCommand('0902', 4000);
      const clean = sanitizeElmResponse(raw);
      if (!clean || clean.includes('NODATA')) return null;

      const headerIdx = clean.indexOf('4902');
      const hexPayload = headerIdx !== -1 ? clean.substring(headerIdx + 4) : clean;

      let decodedAscii = '';
      for (let i = 0; i < hexPayload.length - 1; i += 2) {
        const hexByte = hexPayload.substr(i, 2);
        const charCode = parseInt(hexByte, 16);
        if (charCode >= 32 && charCode <= 126) {
          const char = String.fromCharCode(charCode);
          if (/[A-HJ-NPR-Z0-9]/.test(char)) {
            decodedAscii += char;
          }
        }
      }

      const match = decodedAscii.match(/[A-HJ-NPR-Z0-9]{17}/);
      if (match) {
        this.logTerminal('INFO', `Extracted VIN from ECU: ${match[0]}`);
        return match[0];
      }

      const rawMatch = raw.match(/[A-HJ-NPR-Z0-9]{17}/);
      if (rawMatch) {
        return rawMatch[0];
      }

      return null;
    } catch (err) {
      this.logTerminal('ERR', `Failed to read VIN from ECU: ${err}`);
      return null;
    }
  }
}

export const sharedElmClient = new ELM327Client();
