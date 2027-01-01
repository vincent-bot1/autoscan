import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  decodeTwoByteDtc,
  lookupDtcInfo,
  parseDtcResponse,
  parseReadinessMonitors,
  sanitizeElmResponse,
} from '../src/services/dtcDecoder';
import { EcuSimulator } from '../src/services/ecuSimulator';
import { ELM327Client } from '../src/services/ELM327Client';
import { VinDecoderService, PRESET_VINS } from '../src/services/vinDecoderService';
import { StorageService } from '../src/services/storageService';
import { computePrePurchaseHealthScore, formatBuyerSummaryText } from '../src/utils/healthScore';
import {
  classifyFuelTrimDiagnosis,
  computeFuelEconomyStats,
  diffScanSessions,
} from '../src/utils/diagnosticWizards';
import {
  convertDistanceKm,
  convertPressureKpa,
  convertSpeed,
  convertTempC,
  evaluatePidFormula,
} from '../src/utils/units';
import {
  decryptBackupJson,
  encryptBackupJson,
  isEncryptedBackupText,
} from '../src/utils/backupCrypto';
import {
  getApiBaseUrl,
  getPlatformLabel,
  isNativeAndroid,
  resolveApiUrl,
} from '../src/services/nativeAndroidBridge';

describe('Safe PID Formula Parser & Unit Conversions', () => {
  it('evaluates arithmetic PID formulas safely without eval/Function', () => {
    assert.equal(evaluatePidFormula('A - 40', [128]), 88);
    assert.equal(evaluatePidFormula('((A * 256) + B) / 10 - 40', [0x18, 0x6a]), 585);
    assert.equal(Math.round(evaluatePidFormula('(A * 100) / 255', [128]) ?? 0), 50);
    assert.equal(evaluatePidFormula('A / 0', [10]), 0);
    assert.throws(() => evaluatePidFormula('process.exit(1)', [10]), /Unsupported character/);
    assert.throws(() => evaluatePidFormula('A + ', [10]), /Malformed expression/);
  });

  it('converts speed, temperature, pressure, and distance cleanly', () => {
    assert.equal(Math.round(convertSpeed(100, 'imperial')), 62);
    assert.equal(convertSpeed(100, 'metric'), 100);
    assert.equal(Math.round(convertTempC(100, 'imperial')), 212);
    assert.equal(convertTempC(90, 'metric'), 90);
    assert.equal(convertPressureKpa(100, 'imperial'), 14.5);
    assert.equal(Math.round(convertDistanceKm(100, 'imperial')), 62);
  });
});

describe('DTC Decoder & SAE J1979 Readiness Monitors', () => {
  it('decodes P, C, B, and U 2-byte trouble codes accurately', () => {
    assert.equal(decodeTwoByteDtc(0x03, 0x00), 'P0300');
    assert.equal(decodeTwoByteDtc(0x01, 0x71), 'P0171');
    assert.equal(decodeTwoByteDtc(0x40, 0x35), 'C0035');
    assert.equal(decodeTwoByteDtc(0x80, 0x01), 'B0001');
    assert.equal(decodeTwoByteDtc(0xc1, 0x00), 'U0100');
    assert.equal(decodeTwoByteDtc(0x00, 0x00), null);
  });

  it('enriches decoded DTCs with urgency and offline possibleCauses', () => {
    const p0300 = lookupDtcInfo('P0300');
    assert.equal(p0300.urgency, 'Stop Driving');
    assert.ok(Array.isArray(p0300.possibleCauses) && p0300.possibleCauses.length > 0);
    const u0100 = lookupDtcInfo('U0100');
    assert.equal(u0100.category, 'CAN Bus Communication');
  });

  it('sanitizes ELM327 noise, ISO-TP line prefixes, whitespace, and prompts', () => {
    const cleaned = sanitizeElmResponse('SEARCHING...\r\n0: 43 01 71 03 00\r\n>');
    assert.equal(cleaned, '4301710300');
    assert.equal(sanitizeElmResponse('NO DATA\r\n>'), '');
  });

  it('parses Mode 03, 07, and 0A responses including optional count byte and CAN headers', () => {
    const mode03 = parseDtcResponse('43 01 71 03 00 00 00', 'active');
    assert.deepEqual(
      mode03.map((d) => d.code),
      ['P0171', 'P0300']
    );
    assert.equal(mode03[0].status, 'active');
    assert.equal(mode03[1].severity, 'Critical');

    const withCountByteAndCanHeader = parseDtcResponse('7E8 06 43 02 01 71 03 00', 'active');
    assert.deepEqual(
      withCountByteAndCanHeader.map((d) => d.code),
      ['P0171', 'P0300']
    );

    const mode07 = parseDtcResponse('47 03 03', 'pending');
    assert.equal(mode07.length, 1);
    assert.equal(mode07[0].code, 'P0303');
    assert.equal(mode07[0].status, 'pending');

    const mode0A = parseDtcResponse('4A 04 20', 'permanent');
    assert.equal(mode0A.length, 1);
    assert.equal(mode0A[0].code, 'P0420');
    assert.equal(mode0A[0].status, 'permanent');

    assert.deepEqual(parseDtcResponse('43 00 00 00 00 00 00', 'active'), []);
    assert.deepEqual(parseDtcResponse('NO DATA\r\n>', 'active'), []);
  });

  it('decodes Mode 01 PID 0101 spark and compression ignition readiness bitmasks', () => {
    // 0 DTCs, MIL OFF, Spark (0x07 continuous ready, 0xE5 supported non-continuous, 0x00 all ready)
    const passSummary = parseReadinessMonitors('41 01 00 07 E5 00', 0);
    assert.equal(passSummary.milActive, false);
    assert.equal(passSummary.ignitionType, 'Spark Ignition');
    assert.equal(passSummary.emissionsVerdict, 'PASS');
    assert.equal(passSummary.incompleteCount, 0);

    // 0 DTCs, Catalyst + EVAP incomplete (0x21 = bits 0 + 5)
    const notReadySummary = parseReadinessMonitors('41 01 00 07 E5 21', 0);
    assert.equal(notReadySummary.emissionsVerdict, 'NOT READY');
    assert.ok(notReadySummary.incompleteCount >= 2);

    // 2 confirmed DTCs => FAIL
    const failSummary = parseReadinessMonitors('41 01 82 07 E5 00', 0);
    assert.equal(failSummary.milActive, true);
    assert.equal(failSummary.dtcCount, 2);
    assert.equal(failSummary.emissionsVerdict, 'FAIL');

    // Compression ignition (Byte B bit 3 set -> 0x08)
    const dieselSummary = parseReadinessMonitors('41 01 00 0F E5 00', 0);
    assert.equal(dieselSummary.ignitionType, 'Compression Ignition');
    assert.ok(dieselSummary.monitors.some((m) => m.id === 'pm_filter' && m.supported));
  });
});

describe('ECU Simulator', () => {
  it('responds to AT initialization, protocol, and Mode 09 commands', () => {
    const sim = new EcuSimulator();
    assert.match(sim.processCommand('ATZ'), /ELM327/);
    assert.match(sim.processCommand('ATE0'), /OK/);
    assert.match(sim.processCommand('ATL0'), /OK/);
    assert.match(sim.processCommand('ATH0'), /OK/);
    assert.match(sim.processCommand('ATSP0'), /OK/);
    assert.match(sim.processCommand('ATDP'), /ISO 15765-4/);
    assert.match(sim.processCommand('ATRV'), /\d+\.\dV/);
    assert.match(sim.processCommand('0100'), /41 00/);
    assert.match(sim.processCommand('0904'), /49 04/);
    assert.match(sim.processCommand('0906'), /49 06/);
  });

  it('tracks readiness transitions across Mode 04 clear and completeDriveCycle()', () => {
    const sim = new EcuSimulator();
    sim.setScenario('catalyst-degraded');

    const clearRes = sim.processCommand('04');
    assert.match(clearRes, /44/);

    const postClearReadiness = parseReadinessMonitors(sim.processCommand('0101'), 1);
    assert.ok(postClearReadiness.incompleteCount > 0);
    assert.match(sim.processCommand('0131'), /^41 31 00 00/);

    // Permanent DTCs remain until drive cycle passes
    const postClearMode0A = parseDtcResponse(sim.processCommand('0A'), 'permanent');
    assert.deepEqual(
      postClearMode0A.map((d) => d.code),
      ['P0420']
    );

    sim.completeDriveCycle();
    const afterDriveReadiness = parseReadinessMonitors(sim.processCommand('0101'), 0);
    assert.equal(afterDriveReadiness.incompleteCount, 0);
    assert.equal(afterDriveReadiness.emissionsVerdict, 'PASS');
  });

  it('returns dynamic Mode 02 freeze-frame PIDs aligned with active scenario', () => {
    const sim = new EcuSimulator();
    sim.setScenario('coolant-thermostat');
    assert.match(sim.processCommand('020500'), /^42 05/);
    assert.match(sim.processCommand('020C00'), /^42 0C/);
    assert.match(sim.processCommand('022300'), /^42 23/);
  });

  it('updates Mode 09 VIN dynamically via setSimulatedVin()', () => {
    const sim = new EcuSimulator();
    sim.setSimulatedVin('1FTFW1E84NFA00112');
    assert.equal(sim.getSimulatedVin(), '1FTFW1E84NFA00112');
    assert.match(sim.processCommand('0902'), /^49 02 01/);
  });
});

describe('ELM327Client Parsers, Readiness, Audit & CAN Frame Capture', () => {
  it('parses SAE J1979 Mode 01 PID payloads accurately', () => {
    const client = new ELM327Client({ useEmulator: true });
    assert.equal(client.parseRpm('41 0C 1B 58'), 1750);
    assert.equal(client.parseSpeed('41 0D 50'), 80);
    assert.equal(client.parseCoolant('41 05 82'), 90);
    assert.equal(client.parseLoad('41 04 80'), 50);
    assert.equal(client.parseTrim('41 06 80'), 0);
    assert.ok(client.parseTrim('41 06 9A') > 19);
    assert.equal(client.parseThrottle('41 11 FF'), 100);
    assert.equal(client.parseFuelLevel('41 2F 80'), 50);
    assert.equal(client.parseMaf('41 10 04 B0'), 12);
    assert.equal(client.parseO2('41 14 5A 80'), 0.45);
    assert.equal(client.parseVoltage('14.2V'), 14.2);
    assert.equal(client.parseMapKpa('41 0B 22'), 34);
    assert.equal(client.parseTimingAdvance('41 0E 9A'), 13);
    assert.equal(client.parseFuelRailPressure('41 23 01 54'), 3400);
    assert.equal(client.parseIntakeAirTemp('41 0F 48'), 32);
  });

  it('connects, reads Mode 02 freeze frame, readiness, audit metrics, battery health, and CAN frames', async () => {
    const client = new ELM327Client({ useEmulator: true });
    const capturedFrames: string[] = [];
    const unsubCan = client.onCanFrame((f) => capturedFrames.push(`${f.direction}:${f.id}:${f.rawHex}`));

    const connected = await client.connect();
    assert.equal(connected, true);
    assert.equal(client.getState(), 'connected');
    assert.match(client.getDetectedProtocol(), /ISO 15765-4/);

    const telemetry = await client.pollCoreTelemetry();
    assert.ok(telemetry.batteryVoltage > 11);

    const ff = await client.readFreezeFrame('P0300');
    assert.ok(ff && ff.rpm > 0 && ff.dtcTrigger === 'P0300');

    const readiness = await client.readReadinessMonitors(0);
    assert.ok(readiness.monitors.some((m) => m.supported));

    const audit = await client.readInspectionAuditMetrics();
    assert.ok(audit.calibrationId && audit.calibrationId.length > 0);
    assert.ok(audit.cvn && audit.cvn.length > 0);

    const battery = client.getBatteryHealth();
    assert.ok(battery.currentVoltage > 11);

    assert.ok(capturedFrames.length > 0);

    unsubCan();
    client.disconnect();
  });
});

describe('VIN Decoder Service', () => {
  it('validates ISO 3779 17-character VIN rules', () => {
    assert.equal(VinDecoderService.isValidVin('3TMCZ5AN8MM192842'), true);
    assert.equal(VinDecoderService.isValidVin('3tmcz5an8mm192842'), true);
    assert.equal(VinDecoderService.isValidVin('TOO_SHORT'), false);
    assert.equal(VinDecoderService.isValidVin('3TMCZ5AN8MM19284I'), false);
    assert.equal(VinDecoderService.isValidVin('3TMCZ5AN8MM19284O'), false);
    assert.equal(VinDecoderService.isValidVin('3TMCZ5AN8MM19284Q'), false);
  });

  it('decodes preset VINs and converts metadata to VehicleProfile', async () => {
    const target = PRESET_VINS[0];
    const decoded = await VinDecoderService.decodeVin(target.vin);
    assert.equal(decoded.make, 'Toyota');
    assert.equal(decoded.model, 'Tacoma');
    assert.equal(decoded.year, 2021);

    const profile = VinDecoderService.toVehicleProfile(decoded);
    assert.equal(profile.vin, target.vin);
    assert.equal(profile.make, 'Toyota');
  });

  it('rejects invalid VIN on decodeVin', async () => {
    await assert.rejects(() => VinDecoderService.decodeVin('INVALIDVIN'), /Invalid VIN format/);
  });
});

describe('Storage Service', () => {
  it('manages vehicles, settings, dyno runs, custom PIDs, maintenance, and full JSON backup', () => {
    const storage = new StorageService();
    const vehicles = storage.getVehicles();
    assert.ok(vehicles.length >= 3);

    const active = storage.getActiveVehicle();
    assert.equal(active.id, vehicles[0].id);

    const updatedSettings = storage.saveSettings({ unitSystem: 'metric', coolantAlertC: 108 });
    assert.equal(updatedSettings.unitSystem, 'metric');
    assert.equal(storage.getSettings().coolantAlertC, 108);

    const dynoRuns = storage.saveDynoRun({
      id: 'run-test-1',
      vehicleId: active.id,
      timestamp: '10:00:00',
      zeroToThirtyMph: 2.4,
      zeroToSixtyMph: 6.1,
      zeroToHundredKmh: 6.3,
      peakGForce: 0.72,
      peakHp: 265,
      peakTorque: 255,
    });
    assert.equal(dynoRuns.length, 1);

    const pids = storage.saveCustomPid({
      id: 'user-pid-test',
      name: 'Custom Oil Pressure',
      description: 'Test PID',
      command: '221200',
      unit: 'kPa',
      formula: 'A * 4',
      isUserCreated: true,
    });
    assert.ok(pids.some((p) => p.id === 'user-pid-test'));
    assert.equal(storage.deleteCustomPid('user-pid-test').some((p) => p.id === 'user-pid-test'), false);

    const maint = storage.saveMaintenanceItem({
      id: 'maint-test-1',
      vehicleId: active.id,
      title: 'Oil Filter',
      category: 'Filters',
      intervalKm: 8000,
      intervalMonths: 6,
      lastServiceOdometerKm: 10000,
      lastServiceDate: '2026-01-01',
    });
    assert.ok(maint.some((m) => m.id === 'maint-test-1'));

    const backup = storage.createPreClearBackup(
      active.id,
      ['P0300', 'P0171'],
      ['P0303'],
      [],
      undefined,
      13.8,
      'ISO 15765-4'
    );
    assert.equal(backup.dtcCount, 2);

    const jsonBackup = storage.exportFullGarageBackupJson();
    const restoreRes = storage.importGarageBackupJson(jsonBackup);
    assert.ok(restoreRes.vehiclesImported >= 3);
    assert.ok(restoreRes.sessionsImported >= 1);

    const csv = storage.exportHistoryToCsv();
    assert.match(csv, /Session ID,Timestamp,Vehicle/);
    assert.match(csv, /P0300, P0171/);

    const searchResults = storage.searchDtcReference('misfire');
    assert.ok(searchResults.some((r) => r.code === 'P0300'));

    const maintCsv = storage.exportMaintenanceToCsv(active.id);
    assert.match(maintCsv, /Vehicle,Service Item,Category/);
    assert.match(maintCsv, /Est DIY Cost \(USD\),Est Shop Cost \(USD\),Actual Cost \(USD\)/);
    assert.match(maintCsv, /Oil Filter/);

    const dynoCsv = storage.exportDynoRunsToCsv(active.id);
    assert.match(dynoCsv, /Run ID,Vehicle ID,Timestamp/);
    assert.match(dynoCsv, /run-test-1/);

    storage.saveRepairChecklist('veh-001_P0300', { 'diy-1': 'pass', 'diy-2': 'fail' });
    const loadedChecklist = storage.getRepairChecklist('veh-001_P0300');
    assert.equal(loadedChecklist['diy-1'], 'pass');
    assert.equal(loadedChecklist['diy-2'], 'fail');

    const driveSession = {
      id: 'drive-test-1',
      vehicleId: active.id,
      label: 'Morning Commute',
      startedAt: new Date().toISOString(),
      durationMs: 12000,
      frameCount: 2,
      peakRpm: 3200,
      peakSpeedKmh: 92,
      peakCoolantC: 91,
      avgLoadPct: 44,
      minVoltage: 13.7,
      frames: [
        { t: 0, rpm: 850, speed: 0, coolantTemp: 88, engineLoad: 22, throttle: 12, stft1: 0.8, ltft1: 1.5, batteryVoltage: 14.1 },
        { t: 12000, rpm: 3200, speed: 92, coolantTemp: 91, engineLoad: 66, throttle: 48, stft1: 2.1, ltft1: 1.8, batteryVoltage: 13.7 },
      ],
    };
    storage.saveDriveLog(driveSession);
    assert.equal(storage.getDriveLogs(active.id).length, 1);
    const driveCsv = storage.exportDriveLogToCsv(driveSession);
    assert.match(driveCsv, /Elapsed \(s\),RPM,Speed/);
    assert.match(driveCsv, /3200,92,91/);
    storage.deleteDriveLog('drive-test-1');
    assert.equal(storage.getDriveLogs(active.id).length, 0);
  });
});

describe('Mode 06 On-Board Monitoring Tests', () => {
  it('returns per-cylinder misfire, catalyst, and O2 Mode 06 test results from ECU simulator', () => {
    const sim = new EcuSimulator();
    sim.setScenario('misfire-lean');
    assert.match(sim.processCommand('06A2'), /^46 A2 0B 01/);
    assert.match(sim.processCommand('0601'), /^46 01 01 0A/);
    assert.match(sim.processCommand('0621'), /^46 21 80 05/);
  });
});

describe('Pre-Purchase Health Score Engine', () => {
  it('scores a clean vehicle 100 BUY and flags misfire + recent reset as WALK AWAY', () => {
    const clean = computePrePurchaseHealthScore({
      activeDTCs: [],
      pendingDTCs: [],
      permanentDTCs: [],
      mode06Results: [],
      recallCount: 0,
    });
    assert.equal(clean.score, 100);
    assert.equal(clean.verdict, 'BUY');
    assert.equal(clean.deductions.length, 0);

    const rough = computePrePurchaseHealthScore({
      activeDTCs: [
        {
          code: 'P0300',
          system: 'P',
          systemName: 'Powertrain',
          status: 'active',
          description: 'Random/Multiple Cylinder Misfire',
          severity: 'Critical',
        },
        {
          code: 'P0171',
          system: 'P',
          systemName: 'Powertrain',
          status: 'active',
          description: 'System Too Lean Bank 1',
          severity: 'Moderate',
        },
      ],
      pendingDTCs: [],
      permanentDTCs: [],
      inspectionAudit: {
        warmupsSinceClear: 1,
        distanceSinceClearKm: 12,
        distanceWithMilKm: 0,
        engineRunTimeMilMin: 0,
        timeSinceClearMin: 25,
        calibrationId: 'CAL1',
        cvn: 'A74C9E2B',
        recentResetSuspected: true,
        capturedAt: new Date().toISOString(),
      },
      recallCount: 2,
    });
    assert.equal(rough.verdict, 'WALK AWAY');
    assert.ok(rough.score < 55);
    assert.ok(rough.estNegotiationMaxUsd > rough.estNegotiationMinUsd);

    const text = formatBuyerSummaryText(
      {
        id: 'veh-test',
        make: 'Toyota',
        model: 'Tacoma',
        year: 2021,
        vin: '3TMCZ5AN8MM192842',
        engineType: '3.5L V6',
        fuelType: 'Gasoline',
        createdAt: new Date().toISOString(),
      },
      rough,
      'ISO 15765-4'
    );
    assert.match(text, /WALK AWAY/);
    assert.match(text, /P0300/);
  });
});

describe('Android Native Bridge & Hardware Transport Config', () => {
  it('safely detects web/Node environment and resolves relative API URLs cleanly', () => {
    assert.equal(isNativeAndroid(), false);
    assert.equal(getPlatformLabel(), 'web');
    assert.equal(getApiBaseUrl(), '');
    assert.equal(resolveApiUrl('/api/ai/diagnose'), '/api/ai/diagnose');
    assert.equal(resolveApiUrl('api/health'), '/api/health');

    const transportClient = new ELM327Client();
    assert.equal(transportClient.getEffectiveTransport(), 'simulator');
    transportClient.setConfig({ transportMode: 'ble' });
    assert.equal(transportClient.getEffectiveTransport(), 'ble');
    assert.equal(transportClient.getConfig().useEmulator, false);
    transportClient.setConfig({ transportMode: 'usb', serialBaudRate: 115200 });
    assert.equal(transportClient.getEffectiveTransport(), 'usb');
    assert.equal(transportClient.getConfig().serialBaudRate, 115200);
    transportClient.setConfig({ transportMode: 'simulator' });
    assert.equal(transportClient.getConfig().useEmulator, true);
  });
});

describe('Diagnostic Wizards, Scan Diff & Fuel Fill-Up Economy', () => {
  it('classifies fuel trim vacuum leaks vs weak fuel delivery vs normal', () => {
    assert.equal(classifyFuelTrimDiagnosis(2.1, -1.5).verdict, 'normal');
    assert.equal(classifyFuelTrimDiagnosis(18.5, 4.0).verdict, 'vacuum-leak');
    assert.equal(classifyFuelTrimDiagnosis(13.0, 20.5).verdict, 'fuel-delivery');
    assert.equal(classifyFuelTrimDiagnosis(-14.0, -11.5).verdict, 'rich-condition');
  });

  it('diffs before and after scan sessions accurately', () => {
    const diff = diffScanSessions(
      {
        id: 'scan-1',
        vehicleId: 'veh-001',
        timestamp: '2026-12-01T10:00:00.000Z',
        adapterProtocol: 'ISO 15765-4',
        batteryVoltage: 12.1,
        dtcCount: 2,
        milStatus: true,
        activeDtcCodes: ['P0300', 'P0171'],
        pendingDtcCodes: [],
        permanentDtcCodes: [],
        readinessVerdict: 'FAIL',
      },
      {
        id: 'scan-2',
        vehicleId: 'veh-001',
        timestamp: '2026-12-10T10:00:00.000Z',
        adapterProtocol: 'ISO 15765-4',
        batteryVoltage: 12.6,
        dtcCount: 1,
        milStatus: false,
        activeDtcCodes: ['P0171'],
        pendingDtcCodes: ['P0420'],
        permanentDtcCodes: [],
        readinessVerdict: 'PASS',
      }
    );
    assert.deepEqual(diff.resolvedCodes, ['P0300']);
    assert.deepEqual(diff.newCodes, ['P0420']);
    assert.deepEqual(diff.persistentCodes, ['P0171']);
    assert.equal(diff.voltageDeltaV, 0.5);
    assert.equal(diff.milTransition, 'cleared');
    assert.equal(diff.readinessChanged, true);
  });

  it('calculates pump-to-pump MPG and persists fuel fill-up CSV exports', () => {
    const storage = new StorageService();
    storage.saveFuelFillUp({
      id: 'f-1',
      vehicleId: 'veh-001',
      date: '2026-12-01',
      odometerKm: 10000,
      liters: 50,
      totalCost: 60,
      fullTank: true,
    });
    storage.saveFuelFillUp({
      id: 'f-2',
      vehicleId: 'veh-001',
      date: '2026-12-08',
      odometerKm: 10482.8, // ~300 miles
      liters: 37.8541, // 10 US gal
      totalCost: 40,
      fullTank: true,
    });
    const list = storage.getFuelFillUps('veh-001');
    assert.equal(list.length, 2);
    const backup = storage.exportFullGarageBackupJson();
    storage.deleteFuelFillUp('f-1', 'veh-001');
    storage.deleteFuelFillUp('f-2', 'veh-001');
    assert.equal(storage.getFuelFillUps('veh-001').length, 0);
    const restored = storage.importGarageBackupJson(backup);
    assert.equal(restored.fuelFillUpsImported, 2);
    assert.equal(storage.getFuelFillUps('veh-001').length, 2);
    const stats = computeFuelEconomyStats(storage.getFuelFillUps('veh-001'));
    assert.equal(stats.avgMpg, 30);
    assert.equal(stats.totalCost, 100);
    const csv = storage.exportFuelFillUpsToCsv('veh-001');
    assert.match(csv, /Date,Vehicle ID,Odometer \(km\)/);
    assert.match(csv, /2026-12-08/);
    storage.deleteFuelFillUp('f-1', 'veh-001');
    storage.deleteFuelFillUp('f-2', 'veh-001');
    assert.equal(storage.getFuelFillUps('veh-001').length, 0);
  });
});

describe('ELM327Client Optional PID Backoff', () => {
  it('skips optional PIDs returning NO DATA until disconnect resets the cache', async () => {
    const client = new ELM327Client();
    const calls: string[] = [];
    const origSend = client.sendCommand.bind(client);
    client.sendCommand = async (cmd: string, timeoutMs?: number) => {
      calls.push(cmd);
      if (cmd === '0110' || cmd === '0123') return 'NO DATA';
      if (cmd === '0114') return '?';
      return origSend(cmd, timeoutMs);
    };

    await client.pollCoreTelemetry();
    const firstPassUnsupportedCount = calls.filter(c => c === '0110' || c === '0114' || c === '0123').length;
    assert.equal(firstPassUnsupportedCount, 3);

    calls.length = 0;
    await client.pollCoreTelemetry();
    const secondPassUnsupportedCount = calls.filter(c => c === '0110' || c === '0114' || c === '0123').length;
    assert.equal(secondPassUnsupportedCount, 0);

    client.disconnect();
    calls.length = 0;
    await client.pollCoreTelemetry();
    const afterDisconnectCount = calls.filter(c => c === '0110' || c === '0114' || c === '0123').length;
    assert.equal(afterDisconnectCount, 3);
    client.disconnect();
  });
});

describe('Backup Restore Integrity', () => {
  it('rejects empty vehicle arrays and falls back dangling activeVehicleId', () => {
    const storage = new StorageService();
    assert.throws(() => storage.importGarageBackupJson(JSON.stringify({ vehicles: [] })), /Invalid AutoScan Pro backup/);
    const orig = storage.exportFullGarageBackupJson();
    const parsed = JSON.parse(orig);
    parsed.activeVehicleId = 'veh-does-not-exist';
    storage.importGarageBackupJson(JSON.stringify(parsed));
    assert.equal(storage.getActiveVehicle().id, parsed.vehicles[0].id);
  });
});

describe('Encrypted Backups & Alert History Log', () => {
  it('encrypts and decrypts garage backup JSON with Web Crypto AES-256-GCM and rejects wrong passphrases', async () => {
    const sample = JSON.stringify({ vehicles: [{ id: 'v1', make: 'Toyota' }], secret: 'garage-data' });
    const encrypted = await encryptBackupJson(sample, 'my-secret-pass');
    assert.equal(isEncryptedBackupText(encrypted), true);
    assert.equal(isEncryptedBackupText(sample), false);
    const decrypted = await decryptBackupJson(encrypted, 'my-secret-pass');
    assert.equal(decrypted, sample);
    await assert.rejects(() => decryptBackupJson(encrypted, 'wrong-pass'), /Wrong passphrase/);
  });

  it('deduplicates alert bursts within 60 seconds, acknowledges, exports CSV, and round-trips in backup', () => {
    const storage = new StorageService();
    storage.clearAlertLogs('veh-001');
    const baseTime = new Date('2027-01-01T12:00:00.000Z').toISOString();
    const soonTime = new Date('2027-01-01T12:00:30.000Z').toISOString();
    const laterTime = new Date('2027-01-01T12:02:00.000Z').toISOString();

    storage.logAlertEvent({
      id: 'a-1',
      vehicleId: 'veh-001',
      kind: 'coolant',
      severity: 'Warning',
      title: 'High Coolant Temperature',
      measuredValue: '107°C',
      thresholdValue: '105°C',
      timestamp: baseTime,
      acknowledged: false,
    });
    storage.logAlertEvent({
      id: 'a-2',
      vehicleId: 'veh-001',
      kind: 'coolant',
      severity: 'Warning',
      title: 'High Coolant Temperature',
      measuredValue: '108°C',
      thresholdValue: '105°C',
      timestamp: soonTime,
      acknowledged: false,
    });
    storage.logAlertEvent({
      id: 'a-3',
      vehicleId: 'veh-001',
      kind: 'coolant',
      severity: 'Critical',
      title: 'High Coolant Temperature',
      measuredValue: '112°C',
      thresholdValue: '105°C',
      timestamp: laterTime,
      acknowledged: false,
    });

    const list = storage.getAlertLogs('veh-001');
    assert.equal(list.length, 2);
    storage.acknowledgeAlert('a-3', 'veh-001');
    assert.equal(storage.getAlertLogs('veh-001').find(a => a.id === 'a-3')?.acknowledged, true);

    const csv = storage.exportAlertLogsToCsv('veh-001');
    assert.match(csv, /Timestamp,Vehicle ID,Severity/);
    assert.match(csv, /High Coolant Temperature/);

    const backup = storage.exportFullGarageBackupJson();
    storage.clearAlertLogs('veh-001');
    assert.equal(storage.getAlertLogs('veh-001').length, 0);
    const restored = storage.importGarageBackupJson(backup);
    assert.equal(restored.alertLogsImported, 2);
    storage.clearAlertLogs('veh-001');
  });
});

