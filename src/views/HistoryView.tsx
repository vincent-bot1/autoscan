/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { MaintenanceItem, ScanSessionRecord, UnitSystem, VehicleProfile } from '../types/obd';
import { sharedStorage } from '../services/storageService';
import { convertDistanceKm, convertTempC, distanceUnitLabel, tempUnitLabel } from '../utils/units';
import { ScanDiffCard } from '../components/ScanDiffCard';
import { FuelLogPanel } from '../components/FuelLogPanel';
import { FleetHealthMatrix } from '../components/FleetHealthMatrix';
import { AlertHistoryPanel } from '../components/AlertHistoryPanel';
import { decryptBackupJson, encryptBackupJson, isEncryptedBackupText } from '../utils/backupCrypto';
import {
  AlertTriangle,
  Car,
  Search,
  BookOpen,
  Plus,
  FileSpreadsheet,
  X,
  History,
  Trash2,
  Wrench,
  CheckCircle2,
  Download,
  Upload,
  Lock,
} from 'lucide-react';

interface HistoryViewProps {
  activeVehicle: VehicleProfile;
  onSelectVehicle: (v: VehicleProfile) => void;
  unitSystem?: UnitSystem;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  activeVehicle,
  onSelectVehicle,
  unitSystem = 'imperial',
}) => {
  const [vehicles, setVehicles] = useState<VehicleProfile[]>([]);
  const [sessions, setSessions] = useState<ScanSessionRecord[]>([]);
  const [maintenanceItems, setMaintenanceItems] = useState<MaintenanceItem[]>([]);
  const [searchDtcQuery, setSearchDtcQuery] = useState('');
  const [dtcSearchResults, setDtcSearchResults] = useState<Array<{ code: string; description: string; category: string; urgency?: string }>>([]);
  const [showAddVehicleModal, setShowAddVehicleModal] = useState(false);
  const [showAddMaintenanceModal, setShowAddMaintenanceModal] = useState(false);
  const [odometerInput, setOdometerInput] = useState<string>('');
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupVersion, setBackupVersion] = useState(0);
  const [cryptoMode, setCryptoMode] = useState<'none' | 'encrypt' | 'decrypt'>('none');
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [pendingEncryptedText, setPendingEncryptedText] = useState<string | null>(null);
  const [cryptoBusy, setCryptoBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // New vehicle form state
  const [newMake, setNewMake] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newYear, setNewYear] = useState(2022);
  const [newVin, setNewVin] = useState('');
  const [newEngine, setNewEngine] = useState('');
  const [newOdometer, setNewOdometer] = useState(45000);

  // New maintenance form state
  const [maintTitle, setMaintTitle] = useState('');
  const [maintCategory, setMaintCategory] = useState<MaintenanceItem['category']>('Fluids');
  const [maintInterval, setMaintInterval] = useState(8000);
  const [maintIntervalMonths, setMaintIntervalMonths] = useState(6);
  const [maintLastOdo, setMaintLastOdo] = useState(activeVehicle.odometerKm || 0);
  const [maintDiyCost, setMaintDiyCost] = useState('');
  const [maintShopCost, setMaintShopCost] = useState('');
  const [maintActualCost, setMaintActualCost] = useState('');
  const [maintNotes, setMaintNotes] = useState('');

  const loadData = () => {
    setVehicles(sharedStorage.getVehicles());
    setSessions(sharedStorage.getScanSessions());
    setMaintenanceItems(sharedStorage.getMaintenanceItems(activeVehicle.id));
    const displayOdo = Math.round(convertDistanceKm(activeVehicle.odometerKm || 0, unitSystem));
    setOdometerInput(String(displayOdo));
    setMaintLastOdo(displayOdo);
  };

  useEffect(() => {
    loadData();
  }, [activeVehicle.id, activeVehicle.odometerKm, unitSystem]);

  const handleSearchDtc = (q: string) => {
    setSearchDtcQuery(q);
    if (!q.trim()) {
      setDtcSearchResults([]);
      return;
    }
    setDtcSearchResults(sharedStorage.searchDtcReference(q));
  };

  const handleExportCsv = () => {
    const csvContent = sharedStorage.exportHistoryToCsv();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `autoscan_pro_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportMaintenanceCsv = () => {
    const csvContent = sharedStorage.exportMaintenanceToCsv(activeVehicle.id);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `autoscan_maintenance_${activeVehicle.id}_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Maintenance schedule CSV downloaded.');
  };

  const handleExportDynoCsv = () => {
    const csvContent = sharedStorage.exportDynoRunsToCsv(activeVehicle.id);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `autoscan_dyno_runs_${activeVehicle.id}_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Performance dyno runs CSV downloaded.');
  };

  const handleExportJsonBackup = () => {
    const json = sharedStorage.exportFullGarageBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `autoscan_garage_backup_${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Full garage JSON backup downloaded.');
  };

  const handleExportEncryptedBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setCryptoBusy(true);
    try {
      const json = sharedStorage.exportFullGarageBackupJson();
      const encrypted = await encryptBackupJson(json, backupPassphrase);
      const blob = new Blob([encrypted], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `autoscan_garage_backup_${Date.now()}.enc.json`;
      link.click();
      URL.revokeObjectURL(url);
      setBackupMessage('Encrypted AES-256 garage backup downloaded.');
      setBackupPassphrase('');
      setCryptoMode('none');
    } catch (err: unknown) {
      setBackupMessage(err instanceof Error ? err.message : 'Failed to encrypt backup.');
    } finally {
      setCryptoBusy(false);
    }
  };

  const applyRestoredJson = (plainJson: string) => {
    const res = sharedStorage.importGarageBackupJson(plainJson);
    loadData();
    setBackupVersion(v => v + 1);
    onSelectVehicle(sharedStorage.getActiveVehicle());
    setBackupMessage(
      `Restored ${res.vehiclesImported} vehicles, ${res.sessionsImported} scans, ${res.fuelFillUpsImported} fuel logs, ${res.driveLogsImported} drive logs, and ${res.alertLogsImported} alerts.`
    );
  };

  const handleDecryptAndRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedText) return;
    setCryptoBusy(true);
    try {
      const plainJson = await decryptBackupJson(pendingEncryptedText, backupPassphrase);
      applyRestoredJson(plainJson);
      setPendingEncryptedText(null);
      setBackupPassphrase('');
      setCryptoMode('none');
    } catch (err: unknown) {
      setBackupMessage(err instanceof Error ? err.message : 'Failed to decrypt backup.');
    } finally {
      setCryptoBusy(false);
    }
  };

  const handleImportJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (isEncryptedBackupText(text)) {
        setPendingEncryptedText(text);
        setBackupPassphrase('');
        setCryptoMode('decrypt');
        setBackupMessage('Encrypted backup detected. Enter your passphrase to restore.');
        return;
      }
      try {
        applyRestoredJson(text);
      } catch (err: unknown) {
        setBackupMessage(err instanceof Error ? err.message : 'Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMake.trim() || !newModel.trim()) return;

    const odometerKm = unitSystem === 'imperial'
      ? Math.round(newOdometer / 0.621371)
      : Math.round(newOdometer);

    const v: VehicleProfile = {
      id: `veh-${Date.now()}`,
      make: newMake.trim(),
      model: newModel.trim(),
      year: newYear,
      vin: newVin.trim() || `VIN${Math.random().toString(36).substring(2, 10).toUpperCase()}`,
      engineType: newEngine.trim() || '2.5L 4-Cylinder DOHC',
      fuelType: 'Gasoline',
      odometerKm,
      createdAt: new Date().toISOString(),
    };

    sharedStorage.saveVehicle(v);
    sharedStorage.setActiveVehicle(v.id);
    onSelectVehicle(v);
    loadData();
    setShowAddVehicleModal(false);
    setNewMake('');
    setNewModel('');
    setNewVin('');
  };

  const handleDeleteVehicle = (e: React.MouseEvent, vehicleId: string) => {
    e.stopPropagation();
    sharedStorage.deleteVehicle(vehicleId);
    const remaining = sharedStorage.getVehicles();
    setVehicles(remaining);
    if (vehicleId === activeVehicle.id && remaining.length > 0) {
      onSelectVehicle(sharedStorage.getActiveVehicle());
    }
  };

  const handleUpdateOdometer = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(odometerInput);
    if (Number.isNaN(parsed) || parsed < 0) return;
    const odometerKm = unitSystem === 'imperial'
      ? Math.round(parsed / 0.621371)
      : Math.round(parsed);
    const updated: VehicleProfile = { ...activeVehicle, odometerKm };
    sharedStorage.saveVehicle(updated);
    onSelectVehicle(updated);
    setBackupMessage('Vehicle odometer updated.');
  };

  const handleSaveMaintenance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintTitle.trim()) return;
    const toKm = (v: number) => unitSystem === 'imperial' ? Math.round(v / 0.621371) : Math.round(v);
    sharedStorage.saveMaintenanceItem({
      id: `maint-${Date.now()}`,
      vehicleId: activeVehicle.id,
      title: maintTitle.trim(),
      category: maintCategory,
      intervalKm: Math.max(500, toKm(maintInterval)),
      intervalMonths: Math.max(1, maintIntervalMonths),
      lastServiceOdometerKm: Math.max(0, toKm(maintLastOdo)),
      lastServiceDate: new Date().toISOString().split('T')[0],
      estimatedDiyCostUsd: maintDiyCost ? Math.max(0, parseFloat(maintDiyCost) || 0) : undefined,
      estimatedShopCostUsd: maintShopCost ? Math.max(0, parseFloat(maintShopCost) || 0) : undefined,
      actualCostUsd: maintActualCost ? Math.max(0, parseFloat(maintActualCost) || 0) : undefined,
      notes: maintNotes.trim() || undefined,
    });
    setMaintTitle('');
    setMaintDiyCost('');
    setMaintShopCost('');
    setMaintActualCost('');
    setMaintNotes('');
    setShowAddMaintenanceModal(false);
    loadData();
  };

  const handleCompleteService = (item: MaintenanceItem) => {
    const currentKm = activeVehicle.odometerKm || item.lastServiceOdometerKm;
    sharedStorage.saveMaintenanceItem({
      ...item,
      lastServiceOdometerKm: currentKm,
      lastServiceDate: new Date().toISOString().split('T')[0],
    });
    loadData();
  };

  const handleDeleteMaintenance = (id: string) => {
    sharedStorage.deleteMaintenanceItem(id);
    loadData();
  };

  const activeOdometerKm = activeVehicle.odometerKm || 0;

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl">
        <div>
          <h2 className="text-base font-bold text-white tracking-tight">
            Fleet Garage, Maintenance &amp; Audit History
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Local vehicle profiles, service intervals, pre-clear archives, JSON backups, and SAE dictionary
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
            title="Export Scan History CSV"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>Scans CSV</span>
          </button>

          <button
            onClick={handleExportMaintenanceCsv}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
            title="Export Maintenance Log CSV"
          >
            <Wrench className="w-4 h-4 text-emerald-400" />
            <span>Service CSV</span>
          </button>

          <button
            onClick={handleExportDynoCsv}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
            title="Export Dyno Sprint Runs CSV"
          >
            <FileSpreadsheet className="w-4 h-4 text-cyan-400" />
            <span>Dyno CSV</span>
          </button>

          <button
            onClick={handleExportJsonBackup}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
          >
            <Download className="w-4 h-4 text-cyan-400" />
            <span>Backup JSON</span>
          </button>

          <button
            onClick={() => {
              setBackupPassphrase('');
              setCryptoMode(prev => (prev === 'encrypt' ? 'none' : 'encrypt'));
            }}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
            title="Export AES-256 Encrypted Backup"
          >
            <Lock className="w-4 h-4 text-amber-400" />
            <span>Encrypted</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
          >
            <Upload className="w-4 h-4 text-cyan-400" />
            <span>Restore</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJsonBackup}
            className="hidden"
          />

          <button
            onClick={() => setShowAddVehicleModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Vehicle</span>
          </button>
        </div>
      </div>

      {backupMessage && (
        <div className="p-3 rounded-xl bg-[#0d121d] border border-cyan-500/30 text-xs text-cyan-300 flex items-center justify-between">
          <span>{backupMessage}</span>
          <button onClick={() => setBackupMessage(null)} className="text-slate-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {cryptoMode !== 'none' && (
        <form
          onSubmit={e => void (cryptoMode === 'encrypt' ? handleExportEncryptedBackup(e) : handleDecryptAndRestore(e))}
          className="p-3.5 rounded-xl bg-[#0d121d] border border-amber-500/30 flex flex-wrap items-center gap-2.5 text-xs"
        >
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-slate-200 font-semibold">
            {cryptoMode === 'encrypt' ? 'Encrypt Backup:' : 'Decrypt Backup:'}
          </span>
          <input
            type="password"
            value={backupPassphrase}
            onChange={e => setBackupPassphrase(e.target.value)}
            placeholder="Passphrase (min 4 chars)"
            className="flex-1 min-w-[180px] min-h-[36px] px-3 rounded-lg bg-[#080d16] border border-white/[0.1] text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            autoFocus
          />
          <button
            type="submit"
            disabled={cryptoBusy || backupPassphrase.trim().length < 4}
            className="min-h-[36px] px-3.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-bold text-xs"
          >
            {cryptoBusy ? 'Working...' : cryptoMode === 'encrypt' ? 'Download .enc.json' : 'Unlock & Restore'}
          </button>
          <button
            type="button"
            onClick={() => {
              setCryptoMode('none');
              setBackupPassphrase('');
              setPendingEncryptedText(null);
            }}
            className="min-h-[36px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Multi-Vehicle Fleet Health Triage Matrix */}
      <FleetHealthMatrix
        vehicles={vehicles}
        activeVehicleId={activeVehicle.id}
        sessions={sessions}
        unitSystem={unitSystem}
        onSelectVehicle={onSelectVehicle}
        revision={backupVersion}
      />

      {/* Timestamped Alert & Threshold Event Log */}
      <AlertHistoryPanel vehicleId={activeVehicle.id} revision={backupVersion} />

      {/* Vehicle Profile Switcher */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Vehicle Profiles ({vehicles.length})
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            Select vehicle to load VIN &amp; service logs
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {vehicles.map(v => {
            const isSelected = v.id === activeVehicle.id;
            return (
              <div
                key={v.id}
                onClick={() => {
                  sharedStorage.setActiveVehicle(v.id);
                  onSelectVehicle(v);
                }}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[#080d16] border-cyan-500/50 text-white shadow-sm'
                    : 'bg-[#080d16] border-white/[0.04] text-slate-400 hover:border-white/[0.1]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-semibold text-xs text-white truncate">
                    {v.year} {v.make} {v.model}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {isSelected && (
                      <span className="text-[10px] font-mono font-bold text-cyan-400 uppercase">
                        Active
                      </span>
                    )}
                    {vehicles.length > 1 && (
                      <button
                        type="button"
                        onClick={e => handleDeleteVehicle(e, v.id)}
                        className="p-1 rounded text-slate-500 hover:text-red-400 transition-colors"
                        title="Delete vehicle"
                        aria-label={`Delete ${v.year} ${v.make} ${v.model}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-xs font-mono text-slate-400 space-y-0.5">
                  <div>Engine: {v.engineType}</div>
                  <div className="truncate">VIN: {v.vin}</div>
                  <div>
                    Odometer: {Math.round(convertDistanceKm(v.odometerKm || 0, unitSystem)).toLocaleString()} {distanceUnitLabel(unitSystem)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Vehicle Maintenance Schedule Tracker */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/[0.04]">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Maintenance &amp; Service Schedule ({activeVehicle.year} {activeVehicle.make} {activeVehicle.model})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleUpdateOdometer} className="flex items-center gap-1.5 text-xs font-mono">
              <span className="text-slate-400 text-[11px]">Odo ({distanceUnitLabel(unitSystem)}):</span>
              <input
                type="number"
                value={odometerInput}
                onChange={e => setOdometerInput(e.target.value)}
                className="w-24 bg-[#080d16] text-white px-2 py-1.5 rounded-lg border border-white/[0.08] text-xs focus:outline-none focus:border-cyan-500 tabular-nums"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/[0.08] text-xs font-semibold"
              >
                Update
              </button>
            </form>

            <button
              type="button"
              onClick={() => setShowAddMaintenanceModal(true)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5 text-cyan-400" />
              <span>Add Task</span>
            </button>
          </div>
        </div>

        {(() => {
          const overdueItems = maintenanceItems.filter(
            i => i.lastServiceOdometerKm + i.intervalKm - activeOdometerKm <= 0
          );
          if (overdueItems.length === 0) return null;
          const diyTotal = overdueItems.reduce((s, i) => s + (i.estimatedDiyCostUsd || 0), 0);
          const shopTotal = overdueItems.reduce((s, i) => s + (i.estimatedShopCostUsd || 0), 0);
          return (
            <div className="p-3 rounded-xl bg-red-950/25 border border-red-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-red-200 font-semibold">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>
                  {overdueItems.length} overdue service item{overdueItems.length > 1 ? 's' : ''} require attention
                </span>
              </div>
              {(diyTotal > 0 || shopTotal > 0) && (
                <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                  Est. DIY ${diyTotal.toFixed(0)} vs Shop ${shopTotal.toFixed(0)}
                </span>
              )}
            </div>
          );
        })()}

        {maintenanceItems.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">
            No maintenance intervals tracked for this vehicle yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {maintenanceItems.map(item => {
              const nextDueKm = item.lastServiceOdometerKm + item.intervalKm;
              const remainingKm = nextDueKm - activeOdometerKm;
              const isOverdue = remainingKm <= 0;
              const isDueSoon = !isOverdue && remainingKm <= 1000;
              const displayRemaining = Math.round(convertDistanceKm(Math.abs(remainingKm), unitSystem));
              const displayInterval = Math.round(convertDistanceKm(item.intervalKm, unitSystem));
              const unitLbl = distanceUnitLabel(unitSystem);

              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-[#080d16] border border-white/[0.05] flex flex-col justify-between gap-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white">{item.title}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        Every {displayInterval.toLocaleString()} {unitLbl} &bull; Last: {item.lastServiceDate}
                      </div>
                      {(item.estimatedDiyCostUsd !== undefined ||
                        item.estimatedShopCostUsd !== undefined ||
                        item.actualCostUsd !== undefined) && (
                        <div className="text-[11px] font-mono text-cyan-300/90 mt-0.5 tabular-nums">
                          {item.estimatedDiyCostUsd !== undefined && `DIY ~$${item.estimatedDiyCostUsd}`}
                          {item.estimatedDiyCostUsd !== undefined && item.estimatedShopCostUsd !== undefined && ' • '}
                          {item.estimatedShopCostUsd !== undefined && `Shop ~$${item.estimatedShopCostUsd}`}
                          {item.actualCostUsd !== undefined && ` • Paid $${item.actualCostUsd}`}
                        </div>
                      )}
                      {item.notes && <div className="text-[11px] text-slate-500 mt-0.5">{item.notes}</div>}
                    </div>
                    <span className={`font-mono text-xs font-bold shrink-0 tabular-nums ${
                      isOverdue ? 'text-red-400' : isDueSoon ? 'text-amber-400' : 'text-emerald-400'
                    }`}>
                      {isOverdue
                        ? `Overdue ${displayRemaining.toLocaleString()} ${unitLbl}`
                        : `Due in ${displayRemaining.toLocaleString()} ${unitLbl}`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => handleCompleteService(item)}
                      className="flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-semibold text-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Log Completed Today</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMaintenance(item.id)}
                      className="text-slate-500 hover:text-red-400 transition-colors p-1"
                      title="Delete maintenance task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Offline SAE Generic DTC Dictionary Search */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-white/[0.04]">
          <BookOpen className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Offline SAE Generic DTC Dictionary
          </h3>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchDtcQuery}
            onChange={e => handleSearchDtc(e.target.value)}
            placeholder="Search trouble codes or descriptions (e.g. P0300, Misfire, O2, C0035, U0100)..."
            className="w-full bg-[#080d16] text-white font-mono text-xs pl-9 pr-3 py-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
          />
        </div>

        {dtcSearchResults.length > 0 && (
          <div className="max-h-52 overflow-y-auto space-y-1.5 pt-1">
            {dtcSearchResults.map(res => (
              <div
                key={res.code}
                className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04] flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5 font-mono min-w-0">
                  <span className="font-bold text-cyan-400 shrink-0">{res.code}</span>
                  <span className="text-slate-300 font-sans truncate">{res.description}</span>
                </div>
                <div className="flex items-center gap-2 font-mono shrink-0 text-[11px]">
                  {res.urgency && (
                    <span className={
                      res.urgency === 'Stop Driving'
                        ? 'text-red-400'
                        : res.urgency === 'Service Soon'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }>
                      {res.urgency}
                    </span>
                  )}
                  <span className="text-slate-500">{res.category}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Fuel Fill-Up Log & True MPG / Cost Tracker */}
      <FuelLogPanel
        key={`${activeVehicle.id}-${backupVersion}`}
        vehicle={activeVehicle}
        unitSystem={unitSystem}
        maintenanceSpendUsd={maintenanceItems.reduce((sum, i) => sum + (i.actualCostUsd || 0), 0)}
        onLogsChange={() => setBackupVersion(v => v + 1)}
      />

      {/* Before & After Scan Comparison Diff View */}
      <ScanDiffCard sessions={sessions} />

      {/* Past Scan Sessions History */}
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Audit Logs &amp; Pre-Clear Archives ({sessions.length})
            </h3>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            Persisted to local storage
          </span>
        </div>

        {sessions.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            No scan sessions recorded yet. Run a scan from the Diagnostics tab.
          </p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {sessions.map(s => {
              const isPreClearBackup = s.id.startsWith('pre-clear-backup');
              const dateStr = new Date(s.timestamp).toLocaleString();

              return (
                <div
                  key={s.id}
                  className="p-3 rounded-lg bg-[#080d16] border border-white/[0.04] space-y-1 text-xs font-mono"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-semibold ${isPreClearBackup ? 'text-red-400' : 'text-cyan-400'}`}>
                        {isPreClearBackup ? 'Pre-Clear Safety Archive' : 'Diagnostic Scan'}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">&bull;</span>
                      <span className="text-slate-400 font-sans">{dateStr}</span>
                      {s.readinessVerdict && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">&bull;</span>
                          <span className="text-slate-300">Smog: {s.readinessVerdict}</span>
                        </>
                      )}
                    </div>

                    <span className={`font-semibold shrink-0 ${s.milStatus ? 'text-red-400' : 'text-emerald-400'}`}>
                      MIL: {s.milStatus ? 'ON' : 'OFF'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <span className="text-slate-500">Active Codes:</span>
                    {s.activeDtcCodes.length > 0 ? (
                      s.activeDtcCodes.map(c => (
                        <span key={c} className="font-bold text-red-300">
                          {c}
                        </span>
                      ))
                    ) : (
                      <span className="text-emerald-400">None (Nominal)</span>
                    )}

                    {s.freezeFrameSummary && (
                      <span className="text-slate-400 ml-auto font-sans">
                        Freeze Frame: {s.freezeFrameSummary.rpm} RPM &bull; {Math.round(convertTempC(s.freezeFrameSummary.coolantTemp, unitSystem))}{tempUnitLabel(unitSystem)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Vehicle Modal */}
      {showAddVehicleModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0d121d] rounded-2xl border border-white/[0.08] p-5 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
              <h3 className="text-sm font-semibold text-white">Add Vehicle Profile</h3>
              <button
                onClick={() => setShowAddVehicleModal(false)}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVehicle} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Make</label>
                <input
                  type="text"
                  required
                  value={newMake}
                  onChange={e => setNewMake(e.target.value)}
                  placeholder="e.g. Ford, Toyota, BMW"
                  className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Model</label>
                <input
                  type="text"
                  required
                  value={newModel}
                  onChange={e => setNewModel(e.target.value)}
                  placeholder="e.g. F-150, Tacoma, M3"
                  className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">Model Year</label>
                  <input
                    type="number"
                    value={newYear}
                    onChange={e => setNewYear(parseInt(e.target.value, 10) || 2022)}
                    className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Odometer ({distanceUnitLabel(unitSystem)})</label>
                  <input
                    type="number"
                    value={newOdometer}
                    onChange={e => setNewOdometer(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Engine Type</label>
                <input
                  type="text"
                  value={newEngine}
                  onChange={e => setNewEngine(e.target.value)}
                  placeholder="e.g. 3.5L V6 EcoBoost"
                  className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">VIN (Optional)</label>
                <input
                  type="text"
                  value={newVin}
                  onChange={e => setNewVin(e.target.value.toUpperCase())}
                  placeholder="17-character VIN"
                  maxLength={17}
                  className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500 font-mono uppercase"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddVehicleModal(false)}
                  className="px-3.5 py-2 min-h-[40px] rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 min-h-[40px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold"
                >
                  Save Vehicle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Maintenance Task Modal */}
      {showAddMaintenanceModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0d121d] rounded-2xl border border-white/[0.08] p-5 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
              <h3 className="text-sm font-semibold text-white">Add Maintenance Interval</h3>
              <button
                onClick={() => setShowAddMaintenanceModal(false)}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMaintenance} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Service Item Title</label>
                <input
                  type="text"
                  required
                  value={maintTitle}
                  onChange={e => setMaintTitle(e.target.value)}
                  placeholder="e.g. Transmission ATF Drain & Fill"
                  className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">Category</label>
                  <select
                    value={maintCategory}
                    onChange={e => setMaintCategory(e.target.value as MaintenanceItem['category'])}
                    className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
                  >
                    <option value="Fluids">Fluids</option>
                    <option value="Filters">Filters</option>
                    <option value="Ignition">Ignition</option>
                    <option value="Brakes & Chassis">Brakes &amp; Chassis</option>
                    <option value="Powertrain">Powertrain</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Time Interval (Months)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={maintIntervalMonths}
                    onChange={e => setMaintIntervalMonths(parseInt(e.target.value, 10) || 6)}
                    className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">Interval ({distanceUnitLabel(unitSystem)})</label>
                  <input
                    type="number"
                    required
                    value={maintInterval}
                    onChange={e => setMaintInterval(parseInt(e.target.value, 10) || 5000)}
                    className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Last Service ({distanceUnitLabel(unitSystem)})</label>
                  <input
                    type="number"
                    required
                    value={maintLastOdo}
                    onChange={e => setMaintLastOdo(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">Est DIY ($)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={maintDiyCost}
                    onChange={e => setMaintDiyCost(e.target.value)}
                    placeholder="45"
                    className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Est Shop ($)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={maintShopCost}
                    onChange={e => setMaintShopCost(e.target.value)}
                    placeholder="120"
                    className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Paid ($)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={maintActualCost}
                    onChange={e => setMaintActualCost(e.target.value)}
                    placeholder="0"
                    className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Notes (Part #, Fluid Spec)</label>
                <input
                  type="text"
                  value={maintNotes}
                  onChange={e => setMaintNotes(e.target.value)}
                  placeholder="e.g. Toyota WS ATF, crush washer 90430-12031"
                  className="w-full bg-[#080d16] text-white p-2 rounded-lg border border-white/[0.08] focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddMaintenanceModal(false)}
                  className="px-3.5 py-2 min-h-[40px] rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 min-h-[40px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold"
                >
                  Save Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
