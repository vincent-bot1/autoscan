/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AlertLogEntry,
  AppSettings,
  CustomPidDefinition,
  DriveLogSession,
  DynoRunRecord,
  FreezeFrameData,
  FuelFillUpRecord,
  MaintenanceItem,
  ScanSessionRecord,
  VehicleProfile,
} from '../types/obd';
import { SAE_DTC_DATABASE } from './dtcDecoder';

const VEHICLES_KEY = 'autoscan_vehicles_v1';
const SESSIONS_KEY = 'autoscan_sessions_v1';
const ACTIVE_VEHICLE_KEY = 'autoscan_active_vehicle_v1';
const SETTINGS_KEY = 'autoscan_settings_v1';
const DYNO_RUNS_KEY = 'autoscan_dyno_runs_v1';
const CUSTOM_PIDS_KEY = 'autoscan_custom_pids_v1';
const MAINTENANCE_KEY = 'autoscan_maintenance_v1';
const DRIVE_LOGS_KEY = 'autoscan_drive_logs_v1';
const FUEL_LOGS_KEY = 'autoscan_fuel_logs_v1';
const ALERT_LOGS_KEY = 'autoscan_alert_logs_v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  unitSystem: 'imperial',
  coolantAlertC: 105,
  redlineRpm: 6000,
  lowVoltageThresholdV: 11.8,
  maxFuelTrimAbsPct: 15,
  fuelPricePerUnit: 3.65,
  pollingIntervalMs: 180,
  theme: 'dark',
  dashboardPreset: 'daily',
  hiddenPidCards: [],
  voiceAlertsEnabled: false,
};

export const PRESET_CUSTOM_PIDS: CustomPidDefinition[] = [
  {
    id: 'toyota-atf-temp',
    name: 'Toyota/Lexus Transmission Temp',
    description: 'Automatic Transmission Fluid (ATF) temperature sensor',
    command: '2182',
    unit: '°C',
    formula: 'A - 40',
    sampleValue: '88°C',
  },
  {
    id: 'gm-oil-temp',
    name: 'GM Engine Oil Temperature',
    description: 'Direct engine oil sump temperature sensor',
    command: '221154',
    unit: '°C',
    formula: 'A - 40',
    sampleValue: '96°C',
  },
  {
    id: 'catalyst-temp-b1',
    name: 'Catalyst Temperature (Bank 1)',
    description: 'Exhaust catalyst bed temperature calculated from EGT',
    command: '013C',
    unit: '°C',
    formula: '((A * 256) + B) / 10 - 40',
    sampleValue: '585°C',
  },
  {
    id: 'hybrid-hv-soc',
    name: 'Fuel Tank Level (Normalized)',
    description: 'Primary fuel tank level percentage via SAE Mode 01',
    command: '012F',
    unit: '%',
    formula: '(A * 100) / 255',
    sampleValue: '68%',
  },
];

export const DEFAULT_VEHICLE: VehicleProfile = {
  id: 'veh-001',
  make: 'Toyota',
  model: 'Tacoma TRD Off-Road',
  year: 2021,
  vin: '3TMCZ5AN8MM192842',
  engineType: '3.5L V6 2GR-FKS DOHC',
  fuelType: 'Gasoline',
  odometerKm: 68400,
  horsepowerApprox: 278,
  notes: 'Fleet Vehicle #14 - Scheduled inspection',
  createdAt: new Date().toISOString(),
};

/**
 * Persistent Offline Storage Service for vehicles, scan archives, settings, custom PIDs, dyno logs, and maintenance
 */
export class StorageService {
  private memoryFallback = new Map<string, string>();

  constructor() {
    this.initDefaults();
  }

  private getItem(key: string): string | null {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
    return this.memoryFallback.get(key) ?? null;
  }

  private setItem(key: string, value: string): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    } else {
      this.memoryFallback.set(key, value);
    }
  }

  private initDefaults() {
    if (!this.getItem(VEHICLES_KEY)) {
      const initialVehicles: VehicleProfile[] = [
        DEFAULT_VEHICLE,
        {
          id: 'veh-002',
          make: 'Ford',
          model: 'F-150 EcoBoost',
          year: 2020,
          vin: '1FTFW1E84LFA49102',
          engineType: '3.5L EcoBoost Twin-Turbo V6',
          fuelType: 'Gasoline',
          odometerKm: 92100,
          horsepowerApprox: 375,
          notes: 'Customer reported check engine light after highway drive',
          createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
        },
        {
          id: 'veh-003',
          make: 'Honda',
          model: 'Civic Sport',
          year: 2022,
          vin: '2HGFC2F75NH504931',
          engineType: '2.0L i-VTEC K20C2 I4',
          fuelType: 'Gasoline',
          odometerKm: 41250,
          horsepowerApprox: 180,
          notes: 'Routine pre-emissions test inspection',
          createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
        },
      ];
      this.setItem(VEHICLES_KEY, JSON.stringify(initialVehicles));
    }

    if (!this.getItem(ACTIVE_VEHICLE_KEY)) {
      this.setItem(ACTIVE_VEHICLE_KEY, DEFAULT_VEHICLE.id);
    }

    if (!this.getItem(SETTINGS_KEY)) {
      this.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_APP_SETTINGS));
    }

    if (!this.getItem(CUSTOM_PIDS_KEY)) {
      this.setItem(CUSTOM_PIDS_KEY, JSON.stringify(PRESET_CUSTOM_PIDS));
    }

    if (!this.getItem(MAINTENANCE_KEY)) {
      const initialMaintenance: MaintenanceItem[] = [
        {
          id: 'maint-001',
          vehicleId: 'veh-001',
          title: 'Full Synthetic Oil & Filter (0W-20)',
          category: 'Fluids',
          intervalKm: 8000,
          intervalMonths: 6,
          lastServiceOdometerKm: 61000,
          lastServiceDate: new Date(Date.now() - 86400000 * 120).toISOString().slice(0, 10),
          estimatedDiyCostUsd: 42,
          estimatedShopCostUsd: 110,
          actualCostUsd: 45,
        },
        {
          id: 'maint-002',
          vehicleId: 'veh-001',
          title: 'Engine Air & Cabin Filter Replacement',
          category: 'Filters',
          intervalKm: 24000,
          intervalMonths: 18,
          lastServiceOdometerKm: 48000,
          lastServiceDate: new Date(Date.now() - 86400000 * 240).toISOString().slice(0, 10),
          estimatedDiyCostUsd: 38,
          estimatedShopCostUsd: 125,
        },
        {
          id: 'maint-003',
          vehicleId: 'veh-001',
          title: 'Iridium Spark Plug & Coil Inspection',
          category: 'Ignition',
          intervalKm: 96000,
          intervalMonths: 60,
          lastServiceOdometerKm: 0,
          lastServiceDate: '2021-06-01',
          estimatedDiyCostUsd: 78,
          estimatedShopCostUsd: 380,
        },
      ];
      this.setItem(MAINTENANCE_KEY, JSON.stringify(initialMaintenance));
    }
  }

  // --- App Settings ---
  public getSettings(): AppSettings {
    try {
      const raw = this.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_APP_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_APP_SETTINGS };
    } catch {
      return { ...DEFAULT_APP_SETTINGS };
    }
  }

  public saveSettings(partial: Partial<AppSettings>): AppSettings {
    const updated = { ...this.getSettings(), ...partial };
    this.setItem(SETTINGS_KEY, JSON.stringify(updated));
    return updated;
  }

  // --- Vehicles CRUD ---
  public getVehicles(): VehicleProfile[] {
    try {
      const data = this.getItem(VEHICLES_KEY);
      return data ? JSON.parse(data) : [DEFAULT_VEHICLE];
    } catch {
      return [DEFAULT_VEHICLE];
    }
  }

  public saveVehicle(vehicle: VehicleProfile): void {
    const list = this.getVehicles();
    const index = list.findIndex(v => v.id === vehicle.id);
    if (index >= 0) {
      list[index] = vehicle;
    } else {
      list.unshift(vehicle);
    }
    this.setItem(VEHICLES_KEY, JSON.stringify(list));
  }

  public deleteVehicle(id: string): void {
    const list = this.getVehicles().filter(v => v.id !== id);
    if (list.length === 0) return;
    this.setItem(VEHICLES_KEY, JSON.stringify(list));
    if (this.getItem(ACTIVE_VEHICLE_KEY) === id) {
      this.setItem(ACTIVE_VEHICLE_KEY, list[0].id);
    }
  }

  public getActiveVehicle(): VehicleProfile {
    const activeId = this.getItem(ACTIVE_VEHICLE_KEY);
    const list = this.getVehicles();
    return list.find(v => v.id === activeId) || list[0] || DEFAULT_VEHICLE;
  }

  public setActiveVehicle(id: string): void {
    this.setItem(ACTIVE_VEHICLE_KEY, id);
  }

  // --- Scan Sessions CRUD ---
  public getScanSessions(): ScanSessionRecord[] {
    try {
      const data = this.getItem(SESSIONS_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  public saveScanSession(session: ScanSessionRecord): void {
    const sessions = this.getScanSessions();
    sessions.unshift(session);
    if (sessions.length > 100) {
      sessions.pop();
    }
    this.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  }

  /**
   * Mandatory Pre-Clear Backup with live adapter protocol and real battery voltage
   */
  public createPreClearBackup(
    vehicleId: string,
    activeDtcCodes: string[],
    pendingDtcCodes: string[],
    permanentDtcCodes: string[],
    freezeFrame?: FreezeFrameData,
    batteryVoltage: number = 12.6,
    adapterProtocol: string = 'ISO 15765-4 (CAN 11/500)'
  ): ScanSessionRecord {
    const backupRecord: ScanSessionRecord = {
      id: `pre-clear-backup-${Date.now()}`,
      vehicleId,
      timestamp: new Date().toISOString(),
      adapterProtocol,
      batteryVoltage,
      dtcCount: activeDtcCodes.length,
      milStatus: activeDtcCodes.length > 0,
      activeDtcCodes,
      pendingDtcCodes,
      permanentDtcCodes,
      freezeFrameSummary: freezeFrame,
      clearedAt: new Date().toISOString(),
      clearedBy: 'AutoScan Pro Safety Interlock',
    };

    this.saveScanSession(backupRecord);
    return backupRecord;
  }

  // --- Dyno Sprint Runs CRUD ---
  public getDynoRuns(vehicleId?: string): DynoRunRecord[] {
    try {
      const data = this.getItem(DYNO_RUNS_KEY);
      const runs: DynoRunRecord[] = data ? JSON.parse(data) : [];
      return vehicleId ? runs.filter(r => r.vehicleId === vehicleId) : runs;
    } catch {
      return [];
    }
  }

  public saveDynoRun(run: DynoRunRecord): DynoRunRecord[] {
    const runs = this.getDynoRuns();
    runs.unshift(run);
    if (runs.length > 50) runs.pop();
    this.setItem(DYNO_RUNS_KEY, JSON.stringify(runs));
    return runs;
  }

  public clearDynoRuns(vehicleId?: string): void {
    if (!vehicleId) {
      this.setItem(DYNO_RUNS_KEY, JSON.stringify([]));
      return;
    }
    const remaining = this.getDynoRuns().filter(r => r.vehicleId !== vehicleId);
    this.setItem(DYNO_RUNS_KEY, JSON.stringify(remaining));
  }

  // --- Custom Extended PIDs CRUD ---
  public getCustomPids(): CustomPidDefinition[] {
    try {
      const data = this.getItem(CUSTOM_PIDS_KEY);
      return data ? JSON.parse(data) : PRESET_CUSTOM_PIDS;
    } catch {
      return PRESET_CUSTOM_PIDS;
    }
  }

  public saveCustomPid(pid: CustomPidDefinition): CustomPidDefinition[] {
    const list = this.getCustomPids();
    const idx = list.findIndex(p => p.id === pid.id);
    if (idx >= 0) list[idx] = pid;
    else list.push(pid);
    this.setItem(CUSTOM_PIDS_KEY, JSON.stringify(list));
    return list;
  }

  public deleteCustomPid(id: string): CustomPidDefinition[] {
    const list = this.getCustomPids().filter(p => p.id !== id);
    this.setItem(CUSTOM_PIDS_KEY, JSON.stringify(list));
    return list;
  }

  // --- Vehicle Maintenance CRUD ---
  public getMaintenanceItems(vehicleId?: string): MaintenanceItem[] {
    try {
      const data = this.getItem(MAINTENANCE_KEY);
      const items: MaintenanceItem[] = data ? JSON.parse(data) : [];
      return vehicleId ? items.filter(i => i.vehicleId === vehicleId) : items;
    } catch {
      return [];
    }
  }

  public saveMaintenanceItem(item: MaintenanceItem): MaintenanceItem[] {
    const items = this.getMaintenanceItems();
    const idx = items.findIndex(i => i.id === item.id);
    if (idx >= 0) items[idx] = item;
    else items.unshift(item);
    this.setItem(MAINTENANCE_KEY, JSON.stringify(items));
    return items;
  }

  public deleteMaintenanceItem(id: string): MaintenanceItem[] {
    const items = this.getMaintenanceItems().filter(i => i.id !== id);
    this.setItem(MAINTENANCE_KEY, JSON.stringify(items));
    return items;
  }

  /**
   * Search offline SAE generic DTC database
   */
  public searchDtcReference(query: string): Array<{ code: string; description: string; category: string; urgency?: string }> {
    const q = query.trim().toUpperCase();
    if (!q) return [];

    return Object.entries(SAE_DTC_DATABASE)
      .filter(([code, info]) => code.includes(q) || info.description.toUpperCase().includes(q) || info.category.toUpperCase().includes(q))
      .map(([code, info]) => ({
        code,
        description: info.description,
        category: info.category,
        urgency: info.urgency,
      }));
  }

  public exportHistoryToCsv(): string {
    const sessions = this.getScanSessions();
    const vehicles = this.getVehicles();
    const vehMap = new Map(vehicles.map(v => [v.id, `${v.year} ${v.make} ${v.model}`]));

    const headers = [
      'Session ID',
      'Timestamp',
      'Vehicle',
      'Protocol',
      'Battery V',
      'DTC Count',
      'Active DTCs',
      'Pending DTCs',
      'Permanent DTCs',
      'MIL Status',
      'Readiness Verdict',
      'Freeze Frame Trigger',
      'Cleared At',
    ];

    const rows = sessions.map(s => [
      s.id,
      s.timestamp,
      vehMap.get(s.vehicleId) || 'Unknown',
      s.adapterProtocol,
      s.batteryVoltage.toFixed(1),
      s.dtcCount,
      s.activeDtcCodes.join(', '),
      s.pendingDtcCodes.join(', '),
      s.permanentDtcCodes.join(', '),
      s.milStatus ? 'ON' : 'OFF',
      s.readinessVerdict || 'Unknown',
      s.freezeFrameSummary?.dtcTrigger || 'None',
      s.clearedAt || 'N/A',
    ].map(v => this.escapeCsvCell(v)));

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  public exportFullGarageBackupJson(): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        appVersion: '2.2',
        settings: this.getSettings(),
        vehicles: this.getVehicles(),
        activeVehicleId: this.getActiveVehicle().id,
        sessions: this.getScanSessions(),
        customPids: this.getCustomPids(),
        maintenance: this.getMaintenanceItems(),
        dynoRuns: this.getDynoRuns(),
        driveLogs: this.getDriveLogs(),
        fuelFillUps: this.getFuelFillUps(),
        alertLogs: this.getAlertLogs(),
      },
      null,
      2
    );
  }

  public importGarageBackupJson(jsonText: string): {
    vehiclesImported: number;
    sessionsImported: number;
    driveLogsImported: number;
    fuelFillUpsImported: number;
    alertLogsImported: number;
  } {
    const parsed = JSON.parse(jsonText);
    if (!parsed || !Array.isArray(parsed.vehicles) || parsed.vehicles.length === 0) {
      throw new Error('Invalid AutoScan Pro backup file.');
    }
    this.setItem(VEHICLES_KEY, JSON.stringify(parsed.vehicles));
    const hasMatchingActive =
      typeof parsed.activeVehicleId === 'string' &&
      parsed.vehicles.some((v: { id?: string }) => v?.id === parsed.activeVehicleId);
    const nextActiveId = hasMatchingActive ? parsed.activeVehicleId : parsed.vehicles[0]?.id;
    if (typeof nextActiveId === 'string' && nextActiveId) {
      this.setItem(ACTIVE_VEHICLE_KEY, nextActiveId);
    }
    if (Array.isArray(parsed.sessions)) this.setItem(SESSIONS_KEY, JSON.stringify(parsed.sessions));
    if (parsed.settings) this.saveSettings(parsed.settings);
    if (Array.isArray(parsed.customPids)) this.setItem(CUSTOM_PIDS_KEY, JSON.stringify(parsed.customPids));
    if (Array.isArray(parsed.maintenance)) this.setItem(MAINTENANCE_KEY, JSON.stringify(parsed.maintenance));
    if (Array.isArray(parsed.dynoRuns)) this.setItem(DYNO_RUNS_KEY, JSON.stringify(parsed.dynoRuns));
    if (Array.isArray(parsed.driveLogs)) this.setItem(DRIVE_LOGS_KEY, JSON.stringify(parsed.driveLogs));
    if (Array.isArray(parsed.fuelFillUps)) this.setItem(FUEL_LOGS_KEY, JSON.stringify(parsed.fuelFillUps));
    if (Array.isArray(parsed.alertLogs)) this.setItem(ALERT_LOGS_KEY, JSON.stringify(parsed.alertLogs));

    return {
      vehiclesImported: parsed.vehicles.length,
      sessionsImported: Array.isArray(parsed.sessions) ? parsed.sessions.length : 0,
      driveLogsImported: Array.isArray(parsed.driveLogs) ? parsed.driveLogs.length : 0,
      fuelFillUpsImported: Array.isArray(parsed.fuelFillUps) ? parsed.fuelFillUps.length : 0,
      alertLogsImported: Array.isArray(parsed.alertLogs) ? parsed.alertLogs.length : 0,
    };
  }

  // --- RFC 4180 Safe CSV Exports ---
  private escapeCsvCell(value: unknown): string {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  public exportMaintenanceToCsv(vehicleId?: string): string {
    const items = this.getMaintenanceItems(vehicleId);
    const vehicles = this.getVehicles();
    const vehMap = new Map(vehicles.map(v => [v.id, `${v.year} ${v.make} ${v.model}`]));

    const headers = [
      'Vehicle',
      'Service Item',
      'Category',
      'Interval (km)',
      'Interval (months)',
      'Last Service Odometer (km)',
      'Last Service Date',
      'Est DIY Cost (USD)',
      'Est Shop Cost (USD)',
      'Actual Cost (USD)',
      'Notes',
    ];

    const rows = items.map(item =>
      [
        vehMap.get(item.vehicleId) || item.vehicleId,
        item.title,
        item.category,
        item.intervalKm,
        item.intervalMonths,
        item.lastServiceOdometerKm,
        item.lastServiceDate,
        item.estimatedDiyCostUsd ?? '',
        item.estimatedShopCostUsd ?? '',
        item.actualCostUsd ?? '',
        item.notes || '',
      ]
        .map(v => this.escapeCsvCell(v))
        .join(',')
    );

    return [headers.join(','), ...rows].join('\n');
  }

  public exportDynoRunsToCsv(vehicleId?: string): string {
    const runs = this.getDynoRuns(vehicleId);
    const headers = [
      'Run ID',
      'Vehicle ID',
      'Timestamp',
      '0-30 mph (s)',
      '0-60 mph (s)',
      '0-100 km/h (s)',
      'Peak G-Force',
      'Peak HP',
      'Peak Torque (lb-ft)',
    ];

    const rows = runs.map(run =>
      [
        run.id,
        run.vehicleId,
        run.timestamp,
        run.zeroToThirtyMph.toFixed(2),
        run.zeroToSixtyMph.toFixed(2),
        run.zeroToHundredKmh.toFixed(2),
        run.peakGForce.toFixed(2),
        Math.round(run.peakHp),
        Math.round(run.peakTorque),
      ]
        .map(v => this.escapeCsvCell(v))
        .join(',')
    );

    return [headers.join(','), ...rows].join('\n');
  }

  // --- Interactive AI Repair Checklist Persistence ---
  public getRepairChecklist(checklistKey: string): Record<string, 'pending' | 'pass' | 'fail' | 'skipped'> {
    try {
      const raw = this.getItem(`autoscan_repair_checklist_${checklistKey}`);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  public saveRepairChecklist(
    checklistKey: string,
    state: Record<string, 'pending' | 'pass' | 'fail' | 'skipped'>
  ): void {
    this.setItem(`autoscan_repair_checklist_${checklistKey}`, JSON.stringify(state));
  }

  // --- Drive Session Recorder Logs CRUD & CSV Export ---
  public getDriveLogs(vehicleId?: string): DriveLogSession[] {
    try {
      const raw = this.getItem(DRIVE_LOGS_KEY);
      const list: DriveLogSession[] = raw ? JSON.parse(raw) : [];
      return vehicleId ? list.filter(s => s.vehicleId === vehicleId) : list;
    } catch {
      return [];
    }
  }

  public saveDriveLog(session: DriveLogSession): DriveLogSession[] {
    const list = this.getDriveLogs();
    list.unshift(session);
    // Cap stored sessions at 15 so localStorage stays compact and fast
    if (list.length > 15) list.length = 15;
    this.setItem(DRIVE_LOGS_KEY, JSON.stringify(list));
    return list;
  }

  public deleteDriveLog(id: string): DriveLogSession[] {
    const list = this.getDriveLogs().filter(s => s.id !== id);
    this.setItem(DRIVE_LOGS_KEY, JSON.stringify(list));
    return list;
  }

  public exportDriveLogToCsv(session: DriveLogSession): string {
    const headers = [
      'Elapsed (s)',
      'RPM',
      'Speed (km/h)',
      'Coolant (C)',
      'Load (%)',
      'Throttle (%)',
      'STFT B1 (%)',
      'LTFT B1 (%)',
      'Battery (V)',
      'MAF (g/s)',
    ];
    const rows = session.frames.map(f =>
      [
        (f.t / 1000).toFixed(2),
        f.rpm,
        f.speed,
        f.coolantTemp,
        f.engineLoad,
        f.throttle,
        f.stft1,
        f.ltft1,
        f.batteryVoltage.toFixed(2),
        f.mafAirFlow !== undefined ? f.mafAirFlow.toFixed(2) : '',
      ]
        .map(v => this.escapeCsvCell(v))
        .join(',')
    );
    return [headers.join(','), ...rows].join('\n');
  }
  // --- Fuel Fill-Up Logs CRUD & CSV Export ---
  public getFuelFillUps(vehicleId?: string): FuelFillUpRecord[] {
    try {
      const raw = this.getItem(FUEL_LOGS_KEY);
      const list: FuelFillUpRecord[] = raw ? JSON.parse(raw) : [];
      const sorted = [...list].sort((a, b) => b.odometerKm - a.odometerKm || b.date.localeCompare(a.date));
      return vehicleId ? sorted.filter(f => f.vehicleId === vehicleId) : sorted;
    } catch {
      return [];
    }
  }

  public saveFuelFillUp(entry: FuelFillUpRecord): FuelFillUpRecord[] {
    const list = this.getFuelFillUps();
    const idx = list.findIndex(f => f.id === entry.id);
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    this.setItem(FUEL_LOGS_KEY, JSON.stringify(list));
    return this.getFuelFillUps(entry.vehicleId);
  }

  public deleteFuelFillUp(id: string, vehicleId?: string): FuelFillUpRecord[] {
    const list = this.getFuelFillUps().filter(f => f.id !== id);
    this.setItem(FUEL_LOGS_KEY, JSON.stringify(list));
    return this.getFuelFillUps(vehicleId);
  }

  public exportFuelFillUpsToCsv(vehicleId?: string): string {
    const headers = ['Date', 'Vehicle ID', 'Odometer (km)', 'Volume (L)', 'Total Cost', 'Full Tank', 'Notes'];
    const rows = this.getFuelFillUps(vehicleId).map(f =>
      [
        f.date,
        f.vehicleId,
        f.odometerKm.toFixed(0),
        f.liters.toFixed(2),
        f.totalCost.toFixed(2),
        f.fullTank ? 'Yes' : 'Partial',
        f.notes || '',
      ]
        .map(v => this.escapeCsvCell(v))
        .join(',')
    );
    return [headers.join(','), ...rows].join('\n');
  }

  // --- Timestamped Driving Alert History Log ---
  public getAlertLogs(vehicleId?: string): AlertLogEntry[] {
    try {
      const raw = this.getItem(ALERT_LOGS_KEY);
      const list: AlertLogEntry[] = raw ? JSON.parse(raw) : [];
      const sorted = [...list].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      return vehicleId ? sorted.filter(a => a.vehicleId === vehicleId) : sorted;
    } catch {
      return [];
    }
  }

  public logAlertEvent(entry: AlertLogEntry): AlertLogEntry[] {
    const list = this.getAlertLogs();
    // Deduplicate bursts of the same alert kind for the same vehicle within 60 seconds
    const entryTime = new Date(entry.timestamp).getTime();
    const isDuplicate = list.some(
      existing =>
        existing.vehicleId === entry.vehicleId &&
        existing.kind === entry.kind &&
        Math.abs(entryTime - new Date(existing.timestamp).getTime()) < 60000
    );
    if (!isDuplicate) {
      list.unshift(entry);
      this.setItem(ALERT_LOGS_KEY, JSON.stringify(list.slice(0, 150)));
    }
    return this.getAlertLogs(entry.vehicleId);
  }

  public acknowledgeAlert(id: string, vehicleId?: string): AlertLogEntry[] {
    const list = this.getAlertLogs().map(a => (a.id === id ? { ...a, acknowledged: true } : a));
    this.setItem(ALERT_LOGS_KEY, JSON.stringify(list));
    return this.getAlertLogs(vehicleId);
  }

  public clearAlertLogs(vehicleId?: string): AlertLogEntry[] {
    if (!vehicleId) {
      this.setItem(ALERT_LOGS_KEY, JSON.stringify([]));
      return [];
    }
    const remaining = this.getAlertLogs().filter(a => a.vehicleId !== vehicleId);
    this.setItem(ALERT_LOGS_KEY, JSON.stringify(remaining));
    return [];
  }

  public exportAlertLogsToCsv(vehicleId?: string): string {
    const headers = ['Timestamp', 'Vehicle ID', 'Severity', 'Type', 'Title', 'Measured', 'Threshold', 'Acknowledged'];
    const rows = this.getAlertLogs(vehicleId).map(a =>
      [
        a.timestamp,
        a.vehicleId,
        a.severity,
        a.kind,
        a.title,
        a.measuredValue,
        a.thresholdValue,
        a.acknowledged ? 'Yes' : 'No',
      ]
        .map(v => this.escapeCsvCell(v))
        .join(',')
    );
    return [headers.join(','), ...rows].join('\n');
  }
}

export const sharedStorage = new StorageService();
