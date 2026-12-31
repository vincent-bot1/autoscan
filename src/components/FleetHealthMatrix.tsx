/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { MaintenanceItem, ScanSessionRecord, UnitSystem, VehicleProfile } from '../types/obd';
import { sharedStorage } from '../services/storageService';
import { computeFuelEconomyStats } from '../utils/diagnosticWizards';
import { convertDistanceKm, distanceUnitLabel } from '../utils/units';
import { AlertTriangle, CheckCircle2, Layers, ShieldAlert } from 'lucide-react';

interface FleetHealthMatrixProps {
  vehicles: VehicleProfile[];
  activeVehicleId: string;
  sessions: ScanSessionRecord[];
  unitSystem: UnitSystem;
  onSelectVehicle: (v: VehicleProfile) => void;
  revision?: number;
}

export const FleetHealthMatrix: React.FC<FleetHealthMatrixProps> = ({
  vehicles,
  activeVehicleId,
  sessions,
  unitSystem,
  onSelectVehicle,
  revision,
}) => {
  void revision;
  const allMaintenance: MaintenanceItem[] = sharedStorage.getMaintenanceItems();
  const unitLbl = distanceUnitLabel(unitSystem);

  return (
    <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.04]">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Fleet Health Triage Matrix ({vehicles.length} Vehicles)
          </h3>
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          Live status, overdue services &amp; fuel economy across garage
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs font-mono min-w-[680px]">
          <thead>
            <tr className="text-[10px] text-slate-500 uppercase border-b border-white/[0.06]">
              <th className="py-2 pr-3 font-semibold">Vehicle / VIN</th>
              <th className="py-2 px-3 font-semibold">Odometer</th>
              <th className="py-2 px-3 font-semibold">Last Scan / MIL</th>
              <th className="py-2 px-3 font-semibold">Service Status</th>
              <th className="py-2 px-3 font-semibold">Fuel / MPG</th>
              <th className="py-2 pl-3 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {vehicles.map(v => {
              const isSelected = v.id === activeVehicleId;
              const vehSessions = sessions.filter(s => s.vehicleId === v.id);
              const latest = vehSessions[0] || null;
              const vehMaint = allMaintenance.filter(m => m.vehicleId === v.id);
              const odoKm = v.odometerKm || 0;
              const overdueCount = vehMaint.filter(
                m => m.lastServiceOdometerKm + m.intervalKm - odoKm <= 0
              ).length;
              const dueSoonCount = vehMaint.filter(m => {
                const rem = m.lastServiceOdometerKm + m.intervalKm - odoKm;
                return rem > 0 && rem <= 1000;
              }).length;
              const fuelLogs = sharedStorage.getFuelFillUps(v.id);
              const fuelStats = computeFuelEconomyStats(fuelLogs);
              const econLabel =
                unitSystem === 'imperial'
                  ? fuelStats.avgMpg !== null
                    ? `${fuelStats.avgMpg} MPG`
                    : '—'
                  : fuelStats.avgLPer100Km !== null
                  ? `${fuelStats.avgLPer100Km} L/100km`
                  : '—';

              return (
                <tr
                  key={v.id}
                  className={isSelected ? 'bg-cyan-950/20' : 'hover:bg-white/[0.02]'}
                >
                  <td className="py-2.5 pr-3 font-sans">
                    <div className="font-semibold text-white">
                      {v.year} {v.make} {v.model}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">{v.vin}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-300 tabular-nums">
                    {Math.round(convertDistanceKm(odoKm, unitSystem)).toLocaleString()} {unitLbl}
                  </td>
                  <td className="py-2.5 px-3">
                    {latest ? (
                      <div className="flex items-center gap-1.5">
                        {latest.milStatus || latest.dtcCount > 0 ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                        <span className={latest.milStatus ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                          {latest.milStatus ? `MIL (${latest.dtcCount})` : 'Clear'}
                        </span>
                        <span className="text-slate-500 text-[10px] tabular-nums">
                          {latest.batteryVoltage.toFixed(1)}V
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-500">Not scanned</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    {overdueCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-red-400 font-bold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {overdueCount} Overdue
                      </span>
                    ) : dueSoonCount > 0 ? (
                      <span className="text-amber-400 font-semibold">{dueSoonCount} Due Soon</span>
                    ) : (
                      <span className="text-emerald-400">Up to date</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-300 tabular-nums">
                    <span>{econLabel}</span>
                    {fuelStats.totalCost > 0 && (
                      <span className="text-slate-500 text-[10px] block">
                        ${fuelStats.totalCost.toFixed(0)} spent
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        sharedStorage.setActiveVehicle(v.id);
                        onSelectVehicle(v);
                      }}
                      className={`px-2.5 py-1 min-h-[30px] rounded-md text-[11px] font-bold transition-colors ${
                        isSelected
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08]'
                      }`}
                    >
                      {isSelected ? 'Active' : 'Inspect'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
