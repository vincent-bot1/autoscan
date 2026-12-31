/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { FuelFillUpRecord, UnitSystem, VehicleProfile } from '../types/obd';
import { sharedStorage } from '../services/storageService';
import { computeFuelEconomyStats } from '../utils/diagnosticWizards';
import { convertDistanceKm, distanceUnitLabel } from '../utils/units';
import { FileSpreadsheet, Fuel, Plus, Trash2 } from 'lucide-react';

interface FuelLogPanelProps {
  vehicle: VehicleProfile;
  unitSystem: UnitSystem;
  maintenanceSpendUsd?: number;
  onLogsChange?: () => void;
}

const LITERS_PER_GAL = 3.78541;
const KM_PER_MILE = 1.60934;

export const FuelLogPanel: React.FC<FuelLogPanelProps> = ({
  vehicle,
  unitSystem,
  maintenanceSpendUsd = 0,
  onLogsChange,
}) => {
  const [entries, setEntries] = useState<FuelFillUpRecord[]>(() =>
    sharedStorage.getFuelFillUps(vehicle.id)
  );
  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [odoInput, setOdoInput] = useState(
    String(Math.round(convertDistanceKm(vehicle.odometerKm || 0, unitSystem)))
  );
  const [volumeInput, setVolumeInput] = useState('');
  const [costInput, setCostInput] = useState('');
  const [fullTank, setFullTank] = useState(true);
  const [notes, setNotes] = useState('');

  // Reload if active vehicle changes
  React.useEffect(() => {
    setEntries(sharedStorage.getFuelFillUps(vehicle.id));
    setOdoInput(String(Math.round(convertDistanceKm(vehicle.odometerKm || 0, unitSystem))));
  }, [vehicle.id, vehicle.odometerKm, unitSystem]);

  const stats = useMemo(() => computeFuelEconomyStats(entries), [entries]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const odoVal = parseFloat(odoInput);
    const volVal = parseFloat(volumeInput);
    const costVal = parseFloat(costInput);
    if (Number.isNaN(odoVal) || Number.isNaN(volVal) || volVal <= 0 || Number.isNaN(costVal) || costVal < 0) {
      return;
    }

    const odometerKm = unitSystem === 'imperial' ? odoVal * KM_PER_MILE : odoVal;
    const liters = unitSystem === 'imperial' ? volVal * LITERS_PER_GAL : volVal;

    const updated = sharedStorage.saveFuelFillUp({
      id: `fuel-${Date.now()}`,
      vehicleId: vehicle.id,
      date,
      odometerKm: Math.round(odometerKm),
      liters: Number(liters.toFixed(2)),
      totalCost: Number(costVal.toFixed(2)),
      fullTank,
      notes: notes.trim() || undefined,
    });
    setEntries(updated);
    onLogsChange?.();
    setVolumeInput('');
    setCostInput('');
    setNotes('');
    setShowForm(false);
  };

  const handleDelete = (id: string) => {
    setEntries(sharedStorage.deleteFuelFillUp(id, vehicle.id));
    onLogsChange?.();
  };

  const handleExportCsv = () => {
    const csv = sharedStorage.exportFuelFillUpsToCsv(vehicle.id);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `autoscan_fuel_log_${vehicle.id}_${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const volLabel = unitSystem === 'imperial' ? 'gal' : 'L';
  const economyPrimary =
    unitSystem === 'imperial'
      ? stats.avgMpg !== null
        ? `${stats.avgMpg.toFixed(1)} MPG`
        : '—'
      : stats.avgLPer100Km !== null
      ? `${stats.avgLPer100Km.toFixed(1)} L/100km`
      : '—';
  const costPerDist =
    unitSystem === 'imperial'
      ? stats.costPerMile !== null
        ? `$${stats.costPerMile.toFixed(2)}/mi`
        : '—'
      : stats.costPerKm !== null
      ? `$${stats.costPerKm.toFixed(2)}/km`
      : '—';

  return (
    <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
        <div className="flex items-center gap-2">
          <Fuel className="w-4 h-4 text-emerald-400" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Fuel Fill-Up Log &amp; True {unitSystem === 'imperial' ? 'MPG' : 'L/100km'} Tracker
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {entries.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-[11px] font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Fuel CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowForm(v => !v)}
            className="flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Cancel' : 'Log Fill-Up'}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">True Economy</span>
          <span className="text-emerald-400 font-bold text-base tabular-nums">{economyPrimary}</span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Fuel Spend</span>
          <span className="text-white font-bold text-base tabular-nums">${stats.totalCost.toFixed(2)}</span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Cost / {distanceUnitLabel(unitSystem)}</span>
          <span className="text-cyan-400 font-bold text-base tabular-nums">{costPerDist}</span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Combined TCO</span>
          <span className="text-amber-300 font-bold text-base tabular-nums">
            ${(stats.totalCost + maintenanceSpendUsd).toFixed(2)}
          </span>
        </div>
        <div className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.05]">
          <span className="text-[10px] text-slate-500 uppercase block">Fill-Ups Logged</span>
          <span className="text-slate-200 font-bold text-base tabular-nums">{entries.length}</span>
        </div>
      </div>

      {/* Inline SVG Fuel Economy & Cost Trend Chart */}
      {stats.segments.length >= 2 && (() => {
        const ordered = [...stats.segments].reverse();
        const vals = ordered.map(s => (unitSystem === 'imperial' ? s.mpg : s.lPer100Km));
        const minV = Math.max(0, Math.min(...vals) - 2);
        const maxV = Math.max(...vals) + 2;
        const span = Math.max(1, maxV - minV);
        const points = ordered.map((s, idx) => {
          const x = (idx / Math.max(1, ordered.length - 1)) * 100;
          const v = unitSystem === 'imperial' ? s.mpg : s.lPer100Km;
          const y = 92 - ((v - minV) / span) * 80;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        });
        const polyLine = `M ${points.join(' L ')}`;
        const areaPath = `${polyLine} L 100,100 L 0,100 Z`;
        return (
          <div className="p-3 rounded-xl bg-[#080d16] border border-white/[0.05] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span className="uppercase font-semibold">
                {unitSystem === 'imperial' ? 'MPG' : 'L/100km'} Trend ({ordered.length} Full-Tank Cycles)
              </span>
              <span className="tabular-nums text-emerald-400">
                Range: {Math.min(...vals).toFixed(1)} – {Math.max(...vals).toFixed(1)}{' '}
                {unitSystem === 'imperial' ? 'MPG' : 'L/100km'}
              </span>
            </div>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-24">
              <path d={areaPath} fill="#10b981" fillOpacity="0.12" />
              <path d={polyLine} fill="none" stroke="#10b981" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
            <div className="flex items-end gap-1 h-8 pt-1 border-t border-white/[0.04]">
              {entries.slice(0, 12).reverse().map((e) => {
                const maxCost = Math.max(1, ...entries.map((x) => x.totalCost));
                const hPct = Math.max(12, Math.round((e.totalCost / maxCost) * 100));
                return (
                  <div
                    key={e.id}
                    title={`${e.date}: $${e.totalCost.toFixed(2)}`}
                    className="flex-1 rounded-t bg-cyan-500/40 hover:bg-cyan-400/70 transition-colors"
                    style={{ height: `${hPct}%` }}
                  />
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>{ordered[0].date}</span>
              <span className="text-slate-600">Bars: Fill-up $</span>
              <span>{ordered[ordered.length - 1].date}</span>
            </div>
          </div>
        );
      })()}

      {/* Inline Entry Form */}
      {showForm && (
        <form onSubmit={handleSave} className="p-3 rounded-xl bg-[#080d16] border border-white/[0.06] grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs font-mono">
          <div>
            <label className="text-[10px] text-slate-500 uppercase block mb-1">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full bg-[#0d121d] text-white px-2 py-1.5 rounded-lg border border-white/[0.08]"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 uppercase block mb-1">
              Odo ({distanceUnitLabel(unitSystem)})
            </label>
            <input
              type="number"
              required
              value={odoInput}
              onChange={e => setOdoInput(e.target.value)}
              className="w-full bg-[#0d121d] text-white px-2 py-1.5 rounded-lg border border-white/[0.08] tabular-nums"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 uppercase block mb-1">Volume ({volLabel})</label>
            <input
              type="number"
              step="0.01"
              required
              placeholder={unitSystem === 'imperial' ? '14.5' : '55.0'}
              value={volumeInput}
              onChange={e => setVolumeInput(e.target.value)}
              className="w-full bg-[#0d121d] text-white px-2 py-1.5 rounded-lg border border-white/[0.08] tabular-nums"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 uppercase block mb-1">Total ($)</label>
            <input
              type="number"
              step="0.01"
              required
              placeholder="52.40"
              value={costInput}
              onChange={e => setCostInput(e.target.value)}
              className="w-full bg-[#0d121d] text-white px-2 py-1.5 rounded-lg border border-white/[0.08] tabular-nums"
            />
          </div>
          <div className="col-span-2 sm:col-span-1 flex flex-col justify-end gap-1.5">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={fullTank}
                onChange={e => setFullTank(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Full tank</span>
            </label>
            <button
              type="submit"
              className="w-full py-1.5 min-h-[32px] rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Entries List */}
      {entries.length === 0 ? (
        <p className="text-xs text-slate-500 py-3 text-center">
          Log two or more full-tank fill-ups to calculate true pump-to-pump economy and cost per mile.
        </p>
      ) : (
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {entries.map(entry => {
            const seg = stats.segments.find(s => s.fillUpId === entry.id);
            const displayVol =
              unitSystem === 'imperial'
                ? (entry.liters / LITERS_PER_GAL).toFixed(2)
                : entry.liters.toFixed(1);
            const displayOdo = Math.round(convertDistanceKm(entry.odometerKm, unitSystem)).toLocaleString();
            return (
              <div
                key={entry.id}
                className="p-2.5 rounded-lg bg-[#080d16] border border-white/[0.04] flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-300 font-semibold">{entry.date}</span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-slate-400">{displayOdo} {distanceUnitLabel(unitSystem)}</span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-cyan-300">{displayVol} {volLabel}</span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-white">${entry.totalCost.toFixed(2)}</span>
                  {seg && (
                    <>
                      <span className="text-slate-600">&bull;</span>
                      <span className="text-emerald-400 font-bold">
                        {unitSystem === 'imperial'
                          ? `${seg.mpg} MPG`
                          : `${seg.lPer100Km} L/100km`}
                      </span>
                    </>
                  )}
                  {!entry.fullTank && (
                    <span className="text-amber-400 text-[10px]">PARTIAL</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(entry.id)}
                  className="p-1 text-slate-500 hover:text-red-400 rounded"
                  aria-label="Delete fill-up"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
