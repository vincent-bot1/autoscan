/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DtcSystemType = 'P' | 'C' | 'B' | 'U';

export type DtcStatus = 'active' | 'pending' | 'permanent';

export type DtcSeverity = 'Low' | 'Moderate' | 'Severe' | 'Critical';

export type DtcUrgency = 'Safe to Drive' | 'Service Soon' | 'Stop Driving';

export type UnitSystem = 'imperial' | 'metric';

export interface DTCFault {
  code: string;               // e.g. "P0300"
  system: DtcSystemType;      // 'P' | 'C' | 'B' | 'U'
  systemName: string;         // 'Powertrain' | 'Chassis' | 'Body' | 'Network'
  status: DtcStatus;          // active (Mode 03), pending (Mode 07), permanent (Mode 0A)
  description: string;        // SAE standard or generic description
  severity: DtcSeverity;
  category?: string;          // e.g. 'Ignition / Misfire', 'Fuel & Air Metering'
  urgency?: DtcUrgency;
  possibleCauses?: string[];
  symptoms?: string[];
  estRepairDifficulty?: 'Easy' | 'Moderate' | 'Advanced';
  freezeFrame?: FreezeFrameData;
}

export interface FreezeFrameData {
  dtcTrigger: string;         // e.g. "P0300"
  rpm: number;                // Engine RPM
  speed: number;              // Vehicle Speed km/h
  coolantTemp: number;        // °C
  engineLoad: number;         // %
  stftBank1: number;          // %
  ltftBank1: number;          // %
  throttlePos: number;        // %
  fuelPressureKpa?: number;   // kPa
  intakeTemp?: number;        // °C
  mafFlowGps?: number;        // g/s
  timestamp: string;          // ISO string
}

export interface LiveTelemetryPIDs {
  rpm: number;                // 010C: Engine RPM
  speed: number;              // 010D: km/h
  coolantTemp: number;        // 0105: °C
  engineLoad: number;         // 0104: %
  stft1: number;              // 0106: %
  ltft1: number;              // 0107: %
  throttle: number;           // 0111: %
  fuelLevel: number;          // 012F: %
  batteryVoltage: number;     // ATRV: Volts
  milActive: boolean;         // 0101: MIL On/Off
  dtcCount: number;           // 0101: Number of active DTCs
  intakeManifoldPressure?: number; // 010B: kPa
  timingAdvance?: number;     // 010E: ° before TDC
  intakeAirTemp?: number;     // 010F: °C
  mafAirFlow?: number;        // 0110: g/s
  o2Voltage1?: number;        // 0114: Volts (0.1V - 0.9V)
  catalystTemp?: number;      // 013C: °C
  transmissionTemp?: number;  // 2182 / 221E1C: °C
  fuelRailPressure?: number;  // 0123: kPa
  timestamp: number;
}

export interface ReadinessMonitor {
  id: string;
  name: string;
  type: 'Continuous' | 'Non-Continuous';
  supported: boolean;
  ready: boolean;
}

export interface EmissionsReadinessSummary {
  milActive: boolean;
  dtcCount: number;
  ignitionType: 'Spark Ignition' | 'Compression Ignition';
  monitors: ReadinessMonitor[];
  supportedCount: number;
  readyCount: number;
  incompleteCount: number;
  emissionsVerdict: 'PASS' | 'NOT READY' | 'FAIL';
  verdictReason: string;
  rawHex: string;
  capturedAt: string;
}

export interface InspectionAuditMetrics {
  warmupsSinceClear: number;      // 0130: count (0 - 255)
  distanceSinceClearKm: number;   // 0131: km (0 - 65535)
  distanceWithMilKm: number;      // 0121: km (0 - 65535)
  engineRunTimeMilMin: number;    // 014D: minutes
  timeSinceClearMin: number;      // 014E: minutes
  calibrationId: string | null;   // 0904: CALID
  cvn: string | null;             // 0906: Calibration Verification Number
  recentResetSuspected: boolean;  // Heuristic pre-purchase flag
  capturedAt: string;
}

export interface BatteryHealthResult {
  currentVoltage: number;
  minRecordedVoltage: number;
  maxRecordedVoltage: number;
  estimatedSocPct: number;
  alternatorStatus: 'Charging Nominal' | 'Overcharging' | 'Not Charging / KOEO' | 'Weak Output';
  crankingVerdict: 'Pass' | 'Borderline' | 'Replace / Load Test' | 'Awaiting Cranking Sample';
  sampleCount: number;
}

export interface CanFramePacket {
  id: string;                 // CAN Arb ID e.g. "7E8", "7EA"
  dlc: number;                // Data Length Code (0-8)
  dataBytes: string[];        // ["03", "41", "0C", "1F", "20", "00", "00", "00"]
  rawHex: string;
  ascii: string;
  timestamp: number;
  source: string;             // ECM, TCM, BCM, ABS
  direction?: 'TX' | 'RX';
}

export interface CustomPidDefinition {
  id: string;
  name: string;
  description: string;
  command: string;            // "2182", "221154", "013C"
  unit: string;
  formula: string;
  sampleValue?: string | number;
  isUserCreated?: boolean;
}

export interface PIDHistoryStats {
  min: number;
  max: number;
  avg: number;
  history: number[];
}

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'initializing'
  | 'connected'
  | 'scanning'
  | 'error';

export type TransportMode = 'simulator' | 'wifi' | 'ble' | 'usb';

export interface ConnectionConfig {
  host: string;               // e.g. '192.168.0.10'
  port: number;               // e.g. 35000
  protocol: string;           // '0' (Auto), '6' (ISO 15765-4 11/500), etc.
  heartbeatIntervalMs: number;// 3000ms
  commandTimeoutMs: number;   // 2500ms
  useEmulator: boolean;       // High-fidelity simulator vs real hardware transport
  transportMode?: TransportMode;
  serialBaudRate?: number;    // 38400 or 115200 for USB ELM327
}

export interface SafetyRecallRecord {
  nhtsaCampaignNumber: string;
  component: string;
  summary: string;
  consequence: string;
  remedy: string;
  reportReceivedDate: string;
  manufacturer: string;
}

export interface OwnerComplaintRecord {
  odiNumber: string;
  component: string;
  summary: string;
  dateOfIncident: string;
  crash: boolean;
  fire: boolean;
  injuries: number;
}

export interface Mode06TestResult {
  mid: string;          // Monitor ID e.g. 'A2' (Misfire Cylinder 1)
  tid: string;          // Test ID e.g. '0B' (EWMA Misfire Count)
  name: string;
  system: string;       // 'Misfire' | 'Catalyst' | 'O2 Sensor' | 'EVAP'
  value: number;
  min: number;
  max: number;
  unit: string;
  passed: boolean;
  rawHex: string;
}

export interface DriveLogFrame {
  t: number;            // elapsed ms from recording start
  rpm: number;
  speed: number;
  coolantTemp: number;
  engineLoad: number;
  throttle: number;
  stft1: number;
  ltft1: number;
  batteryVoltage: number;
  mafAirFlow?: number;
}

export interface DriveLogSession {
  id: string;
  vehicleId: string;
  label: string;
  startedAt: string;
  durationMs: number;
  frameCount: number;
  peakRpm: number;
  peakSpeedKmh: number;
  peakCoolantC: number;
  avgLoadPct: number;
  minVoltage: number;
  frames: DriveLogFrame[];
}

export type RepairStepStatus = 'pending' | 'pass' | 'fail' | 'skipped';

export interface TerminalLogEntry {
  id: string;
  direction: 'TX' | 'RX' | 'INFO' | 'ERR';
  command: string;
  response?: string;
  raw?: string;
  timestamp: number;
}

export interface VehicleProfile {
  id: string;
  make: string;
  model: string;
  year: number;
  vin: string;
  engineType: string;
  fuelType: 'Gasoline' | 'Diesel' | 'Hybrid' | 'Flex-Fuel';
  trim?: string;
  transmission?: string;
  driveType?: string;
  plantCountry?: string;
  gvwr?: string;
  odometerKm?: number;
  horsepowerApprox?: number;
  notes?: string;
  createdAt: string;
}

export interface VinDecodedMetadata {
  vin: string;
  make: string;
  model: string;
  year: number;
  trim: string;
  engineType: string;
  engineDisplacement: string;
  cylinders: number;
  horsepowerApprox: number;
  fuelType: 'Gasoline' | 'Diesel' | 'Hybrid' | 'Flex-Fuel';
  transmission: string;
  driveType: string;
  bodyClass: string;
  plantCountry: string;
  plantCity?: string;
  gvwr: string;
  ecuProtocolExpected: string;
  source?: 'NHTSA vPIC Live' | 'OEM Cache' | 'ISO 3779 Local';
}

export interface MaintenanceItem {
  id: string;
  vehicleId: string;
  title: string;
  category: 'Powertrain' | 'Fluids' | 'Ignition' | 'Brakes & Chassis' | 'Filters';
  intervalKm: number;
  intervalMonths: number;
  lastServiceOdometerKm: number;
  lastServiceDate: string;
  estimatedDiyCostUsd?: number;
  estimatedShopCostUsd?: number;
  actualCostUsd?: number;
  notes?: string;
}

export interface DynoRunRecord {
  id: string;
  vehicleId: string;
  timestamp: string;
  zeroToThirtyMph: number;
  zeroToSixtyMph: number;
  zeroToHundredKmh: number;
  peakGForce: number;
  peakHp: number;
  peakTorque: number;
}

export interface FuelFillUpRecord {
  id: string;
  vehicleId: string;
  date: string;
  odometerKm: number;
  liters: number;
  totalCost: number;
  fullTank: boolean;
  notes?: string;
}

export interface ScanDiffResult {
  beforeId: string;
  afterId: string;
  resolvedCodes: string[];
  newCodes: string[];
  persistentCodes: string[];
  voltageDeltaV: number;
  milTransition: 'cleared' | 'triggered' | 'unchanged-on' | 'unchanged-off';
  readinessChanged: boolean;
}

export interface FuelTrimDiagnosis {
  verdict: 'normal' | 'vacuum-leak' | 'fuel-delivery' | 'rich-condition' | 'inconclusive';
  title: string;
  summary: string;
  recommendedChecks: string[];
  idleCombinedPct: number;
  loadCombinedPct: number;
  deltaPct: number;
}

export type AlertEventKind = 'coolant' | 'voltage' | 'fuel-trim' | 'mil' | 'rpm';

export interface AlertLogEntry {
  id: string;
  vehicleId: string;
  kind: AlertEventKind;
  severity: 'Warning' | 'Critical';
  title: string;
  measuredValue: string;
  thresholdValue: string;
  timestamp: string;
  acknowledged: boolean;
}

export interface EcuModuleResult {
  id: 'ecm' | 'tcm' | 'abs' | 'srs' | 'bcm';
  name: string;
  shortName: string;
  address: string;
  status: 'ok' | 'fault' | 'no-response';
  latencyMs: number;
  dtcCount: number;
  sampleCodes: string[];
  notes: string;
}

export type DashboardPreset = 'daily' | 'towing' | 'track';

export interface AppSettings {
  unitSystem: UnitSystem;
  coolantAlertC: number;
  redlineRpm: number;
  lowVoltageThresholdV: number;
  maxFuelTrimAbsPct?: number;
  fuelPricePerUnit: number;
  pollingIntervalMs: number;
  theme?: 'dark' | 'daylight';
  dashboardPreset?: DashboardPreset;
  hiddenPidCards?: string[];
  voiceAlertsEnabled?: boolean;
}

export interface ScanSessionRecord {
  id: string;
  vehicleId: string;
  timestamp: string;
  adapterProtocol: string;
  batteryVoltage: number;
  dtcCount: number;
  milStatus: boolean;
  activeDtcCodes: string[];
  pendingDtcCodes: string[];
  permanentDtcCodes: string[];
  readinessVerdict?: 'PASS' | 'NOT READY' | 'FAIL';
  freezeFrameSummary?: FreezeFrameData;
  clearedAt?: string;
  clearedBy?: string;
}

export interface AIRootCause {
  cause: string;
  probabilityPct: number;
  description: string;
  symptoms: string[];
}

export interface AISensorTest {
  sensorName: string;
  testType: string;
  multimeterSpec: string;
  testSteps: string[];
  wireColorOrPin: string;
}

export interface AIDiyStep {
  stepNumber: number;
  title: string;
  toolsNeeded: string[];
  instructions: string;
  safetyWarning?: string;
  estimatedTimeMinutes: number;
}

export interface AIDiagnosticReport {
  dtcCodes: string[];
  analysisTimestamp: string;
  severityAssessment: {
    level: DtcSeverity;
    milState: 'Steady' | 'Flashing' | 'Off';
    catalyticRisk: boolean;
    immediateAction: string;
  };
  summary: string;
  rootCauseProbabilities: AIRootCause[];
  sensorTestingGuidelines: AISensorTest[];
  diyRepairGuide: AIDiyStep[];
  postRepairDriveCycle: {
    summary: string;
    steps: string[];
    monitorsResetAdvice: string;
  };
}
