/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FreezeFrameData } from '../types/obd';

export type EcuState = 'KOEO' | 'KOER'; // Key On Engine Off (0 RPM) vs Key On Engine Running

export interface EcuScenario {
  id: string;
  name: string;
  subtitle: string;
  dtcActive: string[];    // Codes to return in Mode 03 (e.g. P0300, P0171)
  dtcPending: string[];   // Codes to return in Mode 07 (e.g. P0303)
  dtcPermanent: string[]; // Codes to return in Mode 0A (e.g. P0420)
  milActive: boolean;
  baseCoolant: number;    // °C
  baseLoad: number;       // %
  baseStft: number;       // %
  baseLtft: number;       // %
  warmupsSinceClear: number;
  distanceSinceClearKm: number;
  distanceWithMilKm: number;
  engineRunTimeMilMin: number;
  timeSinceClearMin: number;
  monitorsIncompleteByteD: number; // Byte D of 0101 (bit=1 means incomplete)
  freezeFrame: FreezeFrameData;
}

export const ECU_PRESET_SCENARIOS: EcuScenario[] = [
  {
    id: 'misfire-lean',
    name: 'Multi-Cylinder Misfire & Lean Bank 1',
    subtitle: 'Active P0300, P0171 | Pending P0303 | MIL Active',
    dtcActive: ['P0300', 'P0171'],
    dtcPending: ['P0303'],
    dtcPermanent: [],
    milActive: true,
    baseCoolant: 94,
    baseLoad: 42,
    baseStft: 18.5,
    baseLtft: 22.0,
    warmupsSinceClear: 19,
    distanceSinceClearKm: 1842,
    distanceWithMilKm: 47,
    engineRunTimeMilMin: 82,
    timeSinceClearMin: 2410,
    monitorsIncompleteByteD: 0x04, // EVAP monitor still completing
    freezeFrame: {
      dtcTrigger: 'P0300',
      rpm: 2350,
      speed: 68,
      coolantTemp: 92,
      engineLoad: 58,
      stftBank1: 19.5,
      ltftBank1: 23.4,
      throttlePos: 32,
      fuelPressureKpa: 380,
      intakeTemp: 28,
      mafFlowGps: 18.2,
      timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
  },
  {
    id: 'catalyst-degraded',
    name: 'Catalytic Converter Degradation (Bank 1)',
    subtitle: 'Active P0420 | Permanent P0420 | MIL Steady',
    dtcActive: ['P0420'],
    dtcPending: [],
    dtcPermanent: ['P0420'],
    milActive: true,
    baseCoolant: 96,
    baseLoad: 28,
    baseStft: 1.2,
    baseLtft: -2.3,
    warmupsSinceClear: 42,
    distanceSinceClearKm: 4320,
    distanceWithMilKm: 215,
    engineRunTimeMilMin: 310,
    timeSinceClearMin: 5800,
    monitorsIncompleteByteD: 0x00,
    freezeFrame: {
      dtcTrigger: 'P0420',
      rpm: 1920,
      speed: 90,
      coolantTemp: 95,
      engineLoad: 31,
      stftBank1: 2.1,
      ltftBank1: -1.8,
      throttlePos: 21,
      fuelPressureKpa: 395,
      intakeTemp: 34,
      mafFlowGps: 22.5,
      timestamp: new Date(Date.now() - 3600000 * 24).toISOString(),
    },
  },
  {
    id: 'abs-chassis-can',
    name: 'ABS Wheel Speed Sensor & Network Fault',
    subtitle: 'Active C0035, U0100 | Check Engine & ABS Warning',
    dtcActive: ['C0035', 'U0100'],
    dtcPending: ['C0035'],
    dtcPermanent: [],
    milActive: true,
    baseCoolant: 88,
    baseLoad: 24,
    baseStft: 0.8,
    baseLtft: 1.2,
    warmupsSinceClear: 11,
    distanceSinceClearKm: 640,
    distanceWithMilKm: 18,
    engineRunTimeMilMin: 25,
    timeSinceClearMin: 910,
    monitorsIncompleteByteD: 0x00,
    freezeFrame: {
      dtcTrigger: 'C0035',
      rpm: 1450,
      speed: 45,
      coolantTemp: 88,
      engineLoad: 25,
      stftBank1: 0.5,
      ltftBank1: 1.0,
      throttlePos: 18,
      fuelPressureKpa: 385,
      intakeTemp: 22,
      mafFlowGps: 14.1,
      timestamp: new Date(Date.now() - 3600000 * 5).toISOString(),
    },
  },
  {
    id: 'thermostat-evap',
    name: 'Thermostat Below Temp & EVAP Leak',
    subtitle: 'Active P0128, P0442 | Slow Warmup / Fuel Cap Leak',
    dtcActive: ['P0128', 'P0442'],
    dtcPending: [],
    dtcPermanent: [],
    milActive: true,
    baseCoolant: 71,
    baseLoad: 29,
    baseStft: 3.1,
    baseLtft: 4.5,
    warmupsSinceClear: 8,
    distanceSinceClearKm: 390,
    distanceWithMilKm: 62,
    engineRunTimeMilMin: 95,
    timeSinceClearMin: 610,
    monitorsIncompleteByteD: 0x04,
    freezeFrame: {
      dtcTrigger: 'P0128',
      rpm: 1800,
      speed: 65,
      coolantTemp: 68,
      engineLoad: 32,
      stftBank1: 3.0,
      ltftBank1: 4.2,
      throttlePos: 22,
      fuelPressureKpa: 390,
      intakeTemp: 19,
      mafFlowGps: 16.4,
      timestamp: new Date(Date.now() - 3600000 * 12).toISOString(),
    },
  },
  {
    id: 'healthy-clean',
    name: 'Healthy Vehicle (All Monitors Ready)',
    subtitle: 'No DTCs | MIL Off | Normal Combustion Values',
    dtcActive: [],
    dtcPending: [],
    dtcPermanent: [],
    milActive: false,
    baseCoolant: 90,
    baseLoad: 19,
    baseStft: -0.5,
    baseLtft: 1.0,
    warmupsSinceClear: 64,
    distanceSinceClearKm: 8420,
    distanceWithMilKm: 0,
    engineRunTimeMilMin: 0,
    timeSinceClearMin: 9540,
    monitorsIncompleteByteD: 0x00,
    freezeFrame: {
      dtcTrigger: 'NONE',
      rpm: 0,
      speed: 0,
      coolantTemp: 90,
      engineLoad: 0,
      stftBank1: 0,
      ltftBank1: 0,
      throttlePos: 0,
      timestamp: new Date().toISOString(),
    },
  },
];

/**
 * High-Fidelity OBD-II ECU & ELM327 Wi-Fi Simulator
 * Emulates the exact byte-level SAE J1979 serial protocol expected by ELM327 client apps.
 */
export class EcuSimulator {
  private activeScenario: EcuScenario = JSON.parse(JSON.stringify(ECU_PRESET_SCENARIOS[0]));
  private ecuState: EcuState = 'KOER';
  private throttleInput: number = 22;
  private batteryVoltage: number = 14.2;
  private fuelLevelPct: number = 68;
  private tickCount: number = 0;
  private simulatedVin: string = '3TMCZ5AN8MM192842';
  private protocolName: string = 'ISO 15765-4 (CAN 11/500)';
  private continuousIncompleteMask: number = 0x00;

  constructor() {
    const timer = setInterval(() => {
      this.tickCount++;
      if (this.ecuState === 'KOEO') {
        this.batteryVoltage = 12.4 + Math.sin(this.tickCount * 0.1) * 0.05;
      } else {
        this.batteryVoltage = 14.1 + Math.sin(this.tickCount * 0.1) * 0.15;
      }
    }, 500);
    if (typeof timer === 'object' && timer !== null && 'unref' in timer) {
      (timer as { unref: () => void }).unref();
    }
  }

  public getScenario(): EcuScenario {
    return this.activeScenario;
  }

  public setScenario(id: string) {
    const sc = ECU_PRESET_SCENARIOS.find(s => s.id === id);
    if (sc) {
      this.activeScenario = JSON.parse(JSON.stringify(sc));
      this.continuousIncompleteMask = 0x00;
    }
  }

  public setSimulatedVin(vin: string) {
    if (vin && /^[A-HJ-NPR-Z0-9]{17}$/.test(vin.trim().toUpperCase())) {
      this.simulatedVin = vin.trim().toUpperCase();
    }
  }

  public getSimulatedVin(): string {
    return this.simulatedVin;
  }

  public setProtocolName(name: string) {
    this.protocolName = name;
  }

  public setEcuState(state: EcuState) {
    this.ecuState = state;
  }

  public getEcuState(): EcuState {
    return this.ecuState;
  }

  public setThrottle(pct: number) {
    this.throttleInput = Math.max(0, Math.min(100, pct));
  }

  public getThrottle(): number {
    return this.throttleInput;
  }

  /**
   * Simulates completing a post-repair drive cycle so readiness monitors flip from Incomplete -> Ready
   */
  public completeDriveCycle(): void {
    this.continuousIncompleteMask = 0x00;
    this.activeScenario.monitorsIncompleteByteD = 0x00;
    this.activeScenario.warmupsSinceClear = Math.max(2, this.activeScenario.warmupsSinceClear + 2);
    this.activeScenario.distanceSinceClearKm += 28;
    this.activeScenario.timeSinceClearMin += 35;
  }

  /**
   * Clears active and pending DTCs and resets SAE J1979 non-continuous readiness monitors & counters (Mode 04)
   */
  public clearCodes(): boolean {
    this.activeScenario.dtcActive = [];
    this.activeScenario.dtcPending = [];
    this.activeScenario.milActive = false;
    // Per SAE J1979: Mode 04 clears readiness monitors to NOT READY and resets clear counters
    this.activeScenario.monitorsIncompleteByteD = 0xe5; // All supported non-continuous monitors incomplete
    this.continuousIncompleteMask = 0x10; // Misfire re-evaluating until drive cycle
    this.activeScenario.warmupsSinceClear = 0;
    this.activeScenario.distanceSinceClearKm = 0;
    this.activeScenario.distanceWithMilKm = 0;
    this.activeScenario.engineRunTimeMilMin = 0;
    this.activeScenario.timeSinceClearMin = 0;
    return true;
  }

  /**
   * Encodes a standard DTC code into 2 hex bytes
   */
  public encodeDtcToHex(code: string): string {
    if (!code || code.length < 5) return '00 00';
    const sysChar = code[0].toUpperCase();
    const d1 = parseInt(code[1], 10) || 0;
    const d2 = parseInt(code[2], 16) || 0;
    const d3 = parseInt(code[3], 16) || 0;
    const d4 = parseInt(code[4], 16) || 0;

    let sysBits = 0;
    if (sysChar === 'P') sysBits = 0;
    else if (sysChar === 'C') sysBits = 1;
    else if (sysChar === 'B') sysBits = 2;
    else if (sysChar === 'U') sysBits = 3;

    const byte1 = (sysBits << 6) | (d1 << 4) | d2;
    const byte2 = (d3 << 4) | d4;

    return `${byte1.toString(16).padStart(2, '0').toUpperCase()} ${byte2.toString(16).padStart(2, '0').toUpperCase()}`;
  }

  private hex2(n: number): string {
    return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
  }

  private hexWord(n: number): string {
    const clamped = Math.max(0, Math.min(65535, Math.round(n)));
    return `${this.hex2((clamped >> 8) & 0xff)} ${this.hex2(clamped & 0xff)}`;
  }

  /**
   * Process raw command string from ELM327 client and return simulated hardware response
   */
  public processCommand(command: string): string {
    const cmd = command.trim().toUpperCase().replace(/[\r\n]/g, '');

    // AT Commands
    if (cmd === 'ATZ') return '\r\nELM327 v1.5\r\n\r\n>';
    if (cmd === 'ATI') return 'ELM327 v1.5 OBDII to RS232 Interpreter\r\n>';
    if (cmd === 'ATE0' || cmd === 'ATE1' || cmd === 'ATL0' || cmd === 'ATH0' || cmd === 'ATH1') return 'OK\r\n>';
    if (cmd.startsWith('ATSP')) return 'OK\r\n>';
    if (cmd === 'ATDP' || cmd === 'ATDPN') return `${this.protocolName}\r\n>`;
    if (cmd === 'ATRV') return `${this.batteryVoltage.toFixed(1)}V\r\n>`;

    // Mode 01 Supported PIDs 01-20 & 21-40
    if (cmd === '0100') return '41 00 BE 3F F8 13\r\n>';
    if (cmd === '0120') return '41 20 A0 05 B0 11\r\n>';

    // Mode 0101: Monitor status since DTCs cleared (MIL, DTC count, & 11 I/M Readiness flags)
    if (cmd === '0101') {
      const milBit = this.activeScenario.milActive ? 0x80 : 0x00;
      const count = Math.min(127, this.activeScenario.dtcActive.length);
      const byteA = this.hex2(milBit | count);
      // Byte B: Continuous supported (bits 0,1,2 = 0x07) + continuous incomplete bits (4..6)
      const byteB = this.hex2(0x07 | this.continuousIncompleteMask);
      // Byte C: Spark ignition supported non-continuous monitors: Cat(0), Evap(2), O2(5), O2Heat(6), EGR(7) -> 0xE5
      const byteC = 'E5';
      // Byte D: Incomplete flags (0 = Ready, 1 = Incomplete)
      const byteD = this.hex2(this.activeScenario.monitorsIncompleteByteD & 0xe5);
      return `41 01 ${byteA} ${byteB} ${byteC} ${byteD}\r\n>`;
    }

    // Mode 0104: Calculated Engine Load (A * 100 / 255)
    if (cmd === '0104') {
      let loadPct = 0;
      if (this.ecuState === 'KOER') {
        const drift = Math.sin(this.tickCount * 0.3) * 2;
        loadPct = Math.max(8, Math.min(95, this.activeScenario.baseLoad + (this.throttleInput * 0.4) + drift));
      }
      return `41 04 ${this.hex2((loadPct * 255) / 100)}\r\n>`;
    }

    // Mode 0105: Engine Coolant Temperature (A - 40)
    if (cmd === '0105') {
      let coolantC = 20;
      if (this.ecuState === 'KOER') {
        coolantC = this.activeScenario.baseCoolant + Math.sin(this.tickCount * 0.05) * 1.5;
      }
      return `41 05 ${this.hex2(coolantC + 40)}\r\n>`;
    }

    // Mode 0106: Short Term Fuel Trim Bank 1 ((A - 128) * 100 / 128)
    if (cmd === '0106') {
      const stft = this.ecuState === 'KOER' ? this.activeScenario.baseStft + Math.sin(this.tickCount * 0.4) * 3 : 0;
      return `41 06 ${this.hex2((stft * 128) / 100 + 128)}\r\n>`;
    }

    // Mode 0107: Long Term Fuel Trim Bank 1
    if (cmd === '0107') {
      const ltft = this.ecuState === 'KOER' ? this.activeScenario.baseLtft + Math.sin(this.tickCount * 0.02) * 0.5 : 0;
      return `41 07 ${this.hex2((ltft * 128) / 100 + 128)}\r\n>`;
    }

    // Mode 010B: Intake Manifold Absolute Pressure (kPa)
    if (cmd === '010B') {
      const mapKpa = this.ecuState === 'KOEO' ? 101 : Math.round(32 + (this.throttleInput * 0.72) + Math.sin(this.tickCount * 0.25) * 2);
      return `41 0B ${this.hex2(mapKpa)}\r\n>`;
    }

    // Mode 010C: Engine RPM (((A * 256) + B) / 4)
    if (cmd === '010C') {
      let rpm = 0;
      if (this.ecuState === 'KOER') {
        const idleSurge = this.activeScenario.dtcActive.includes('P0300') ? Math.random() * 80 - 40 : 0;
        rpm = Math.max(750, Math.min(6500, Math.round(820 + (this.throttleInput * 48) + idleSurge)));
      }
      return `41 0C ${this.hexWord(rpm * 4)}\r\n>`;
    }

    // Mode 010D: Vehicle Speed (A in km/h)
    if (cmd === '010D') {
      const speedKmH = this.ecuState === 'KOER' && this.throttleInput > 0 ? Math.min(160, Math.round(this.throttleInput * 1.6)) : 0;
      return `41 0D ${this.hex2(speedKmH)}\r\n>`;
    }

    // Mode 010E: Timing Advance ((A / 2) - 64 degrees)
    if (cmd === '010E') {
      const deg = this.ecuState === 'KOER' ? 14 + (this.throttleInput * 0.24) + Math.sin(this.tickCount * 0.2) * 1.5 : 0;
      return `41 0E ${this.hex2((deg + 64) * 2)}\r\n>`;
    }

    // Mode 010F: Intake Air Temperature (A - 40 °C)
    if (cmd === '010F') {
      const iat = this.ecuState === 'KOER' ? 28 + Math.sin(this.tickCount * 0.04) * 1.2 : 21;
      return `41 0F ${this.hex2(iat + 40)}\r\n>`;
    }

    // Mode 0110: Mass Air Flow (MAF) ((A*256)+B) / 100 g/s
    if (cmd === '0110') {
      const mafGps = this.ecuState === 'KOER' ? 4.2 + (this.throttleInput * 0.95) + Math.sin(this.tickCount * 0.3) * 0.3 : 0;
      return `41 10 ${this.hexWord(mafGps * 100)}\r\n>`;
    }

    // Mode 0111: Throttle Position (A * 100 / 255)
    if (cmd === '0111') {
      return `41 11 ${this.hex2((this.throttleInput * 255) / 100)}\r\n>`;
    }

    // Mode 0114: Oxygen Sensor 1 Bank 1 Voltage
    if (cmd === '0114') {
      let o2Volts = 0.45;
      if (this.ecuState === 'KOER') {
        o2Volts = 0.50 + Math.sin(this.tickCount * 0.8) * 0.35 + (this.activeScenario.baseStft * 0.005);
        o2Volts = Math.max(0.08, Math.min(0.92, o2Volts));
      }
      return `41 14 ${this.hex2(o2Volts * 200)} 80\r\n>`;
    }

    // Mode 0121: Distance traveled with MIL on (km)
    if (cmd === '0121') {
      return `41 21 ${this.hexWord(this.activeScenario.distanceWithMilKm)}\r\n>`;
    }

    // Mode 0123: Fuel Rail Gauge Pressure (((A * 256) + B) * 10 kPa)
    if (cmd === '0123') {
      const railKpa = this.ecuState === 'KOER' ? 385 + (this.throttleInput * 1.4) : 45;
      return `41 23 ${this.hexWord(railKpa / 10)}\r\n>`;
    }

    // Mode 012F: Fuel Level Input
    if (cmd === '012F') {
      return `41 2F ${this.hex2((this.fuelLevelPct * 255) / 100)}\r\n>`;
    }

    // Mode 0130: Warm-ups since codes cleared
    if (cmd === '0130') {
      return `41 30 ${this.hex2(this.activeScenario.warmupsSinceClear)}\r\n>`;
    }

    // Mode 0131: Distance traveled since codes cleared (km)
    if (cmd === '0131') {
      return `41 31 ${this.hexWord(this.activeScenario.distanceSinceClearKm)}\r\n>`;
    }

    // Mode 013C: Catalyst Temperature Bank 1
    if (cmd === '013C') {
      const catTemp = this.ecuState === 'KOER' ? 580 + (this.throttleInput * 2.2) + Math.sin(this.tickCount * 0.05) * 15 : 25;
      return `41 3C ${this.hexWord((catTemp + 40) * 10)}\r\n>`;
    }

    // Mode 014D: Time run with MIL on (minutes)
    if (cmd === '014D') {
      return `41 4D ${this.hexWord(this.activeScenario.engineRunTimeMilMin)}\r\n>`;
    }

    // Mode 014E: Time since trouble codes cleared (minutes)
    if (cmd === '014E') {
      return `41 4E ${this.hexWord(this.activeScenario.timeSinceClearMin)}\r\n>`;
    }

    // Extended Custom PIDs
    if (cmd === '2182' || cmd === '21 82') {
      const transTemp = this.ecuState === 'KOER' ? 88 + Math.sin(this.tickCount * 0.02) * 2 : 20;
      return `61 82 ${this.hex2(transTemp + 40)}\r\n>`;
    }
    if (cmd === '221154' || cmd === '22 11 54') {
      const oilTemp = this.ecuState === 'KOER' ? 96 + Math.sin(this.tickCount * 0.02) * 3 : 20;
      return `62 11 54 ${this.hex2(oilTemp + 40)}\r\n>`;
    }

    // Mode 03 / 07 / 0A
    if (cmd === '03' || cmd === '0300') {
      if (this.activeScenario.dtcActive.length === 0) return '43 00 00 00 00 00 00\r\n>';
      return `43 ${this.activeScenario.dtcActive.map(c => this.encodeDtcToHex(c)).join(' ')}\r\n>`;
    }
    if (cmd === '07' || cmd === '0700') {
      if (this.activeScenario.dtcPending.length === 0) return '47 00 00 00 00 00 00\r\n>';
      return `47 ${this.activeScenario.dtcPending.map(c => this.encodeDtcToHex(c)).join(' ')}\r\n>`;
    }
    if (cmd === '0A' || cmd === '0A00') {
      if (this.activeScenario.dtcPermanent.length === 0) return '4A 00 00 00 00 00 00\r\n>';
      return `4A ${this.activeScenario.dtcPermanent.map(c => this.encodeDtcToHex(c)).join(' ')}\r\n>`;
    }

    // Mode 02: Dynamic Freeze Frame Telemetry
    if (cmd.startsWith('02')) {
      const ff = this.activeScenario.freezeFrame;
      if (cmd === '020200') return `42 02 00 ${this.encodeDtcToHex(ff.dtcTrigger)}\r\n>`;
      if (cmd === '020400') return `42 04 00 ${this.hex2((ff.engineLoad * 255) / 100)}\r\n>`;
      if (cmd === '020500') return `42 05 00 ${this.hex2(ff.coolantTemp + 40)}\r\n>`;
      if (cmd === '020600') return `42 06 00 ${this.hex2((ff.stftBank1 * 128) / 100 + 128)}\r\n>`;
      if (cmd === '020700') return `42 07 00 ${this.hex2((ff.ltftBank1 * 128) / 100 + 128)}\r\n>`;
      if (cmd === '020C00') return `42 0C 00 ${this.hexWord(ff.rpm * 4)}\r\n>`;
      if (cmd === '020D00') return `42 0D 00 ${this.hex2(ff.speed)}\r\n>`;
      if (cmd === '020F00') return `42 0F 00 ${this.hex2((ff.intakeTemp ?? 25) + 40)}\r\n>`;
      if (cmd === '021000') return `42 10 00 ${this.hexWord((ff.mafFlowGps ?? 15) * 100)}\r\n>`;
      if (cmd === '021100') return `42 11 00 ${this.hex2((ff.throttlePos * 255) / 100)}\r\n>`;
      if (cmd === '022300') return `42 23 00 ${this.hexWord((ff.fuelPressureKpa ?? 385) / 10)}\r\n>`;
      return 'NO DATA\r\n>';
    }

    // Mode 09 PID 02: VIN
    if (cmd === '0902' || cmd === '09 02') {
      const hexVin = Array.from(this.simulatedVin).map(c => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(' ');
      return `49 02 01 ${hexVin}\r\n>`;
    }

    // Mode 09 PID 04: Calibration ID (CALID)
    if (cmd === '0904' || cmd === '09 04') {
      const calId = `ASP-${this.simulatedVin.slice(0, 3)}-${this.simulatedVin.slice(-6)}`.padEnd(16, '0');
      const hexCal = Array.from(calId).map(c => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(' ');
      return `49 04 01 ${hexCal}\r\n>`;
    }

    // Mode 09 PID 06: Calibration Verification Number (CVN)
    if (cmd === '0906' || cmd === '09 06') {
      return '49 06 01 A7 4C 9E 2B\r\n>';
    }

    // Mode 04: Clear Diagnostic Trouble Codes & Reset MIL
    if (cmd === '04' || cmd === '0400') {
      this.clearCodes();
      return '44\r\n>';
    }

    // Mode 06: On-Board Monitoring Test Results (CAN 11-bit format: 46 MID TID UASID VAL_H VAL_L MIN_H MIN_L MAX_H MAX_L)
    if (cmd.startsWith('06')) {
      const mid = cmd.slice(2, 4).toUpperCase();
      const hasMisfire = this.activeScenario.dtcActive.some(c => c.startsWith('P030'));
      const hasCat = this.activeScenario.dtcActive.some(c => c === 'P0420');
      const hasLean = this.activeScenario.dtcActive.some(c => c === 'P0171');
      if (mid === 'A2') {
        const val = hasMisfire ? 18 : 1;
        return `46 A2 0B 01 ${this.hexWord(val)} 00 00 00 0A\r\n>`;
      }
      if (mid === 'A3') {
        const val = hasMisfire ? 6 : 0;
        return `46 A3 0B 01 ${this.hexWord(val)} 00 00 00 0A\r\n>`;
      }
      if (mid === 'A4') {
        const val = hasMisfire ? 24 : 2;
        return `46 A4 0B 01 ${this.hexWord(val)} 00 00 00 0A\r\n>`;
      }
      if (mid === 'A5') {
        const val = hasMisfire ? 4 : 0;
        return `46 A5 0B 01 ${this.hexWord(val)} 00 00 00 0A\r\n>`;
      }
      if (mid === '21') {
        // Catalyst monitor ratio (scaled x100)
        const val = hasCat ? 38 : 89;
        return `46 21 80 05 ${this.hexWord(val)} 00 41 00 64\r\n>`;
      }
      if (mid === '01') {
        // O2 Bank 1 Sensor 1 switching threshold (mV)
        const val = hasLean ? 180 : 465;
        return `46 01 01 0A ${this.hexWord(val)} 01 2C 02 BC\r\n>`;
      }
      if (mid === '00') {
        return '46 00 C0 00 80 01\r\n>';
      }
      return 'NO DATA\r\n>';
    }

    return 'NO DATA\r\n>';
  }
}

export const sharedEcuSimulator = new EcuSimulator();
