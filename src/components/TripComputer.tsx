/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { LiveTelemetryPIDs, UnitSystem } from '../types/obd';
import {
  Fuel,
  TrendingUp,
  Clock,
  RotateCcw,
  Play,
  Pause,
  Compass,
  Leaf,
  Activity,
  Zap,
} from 'lucide-react';

interface TripComputerProps {
  telemetry: LiveTelemetryPIDs;
  isConnected: boolean;
  unitSystem?: UnitSystem;
  fuelPricePerUnit?: number;
  onChangeUnit?: (unit: UnitSystem) => void;
  onChangeFuelPrice?: (price: number) => void;
}

export const TripComputer: React.FC<TripComputerProps> = ({
  telemetry,
  isConnected,
  unitSystem: propUnitSystem,
  fuelPricePerUnit: propFuelPrice,
  onChangeUnit,
  onChangeFuelPrice,
}) => {
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [distanceKm, setDistanceKm] = useState<number>(0);
  const [fuelConsumedLiters, setFuelConsumedLiters] = useState<number>(0);
  const [localFuelPrice, setLocalFuelPrice] = useState<number>(3.65);
  const [localUnitSystem, setLocalUnitSystem] = useState<UnitSystem>('imperial');
  const [ecoScore, setEcoScore] = useState<number>(85);

  const unitSystem = propUnitSystem ?? localUnitSystem;
  const fuelPricePerUnit = propFuelPrice ?? localFuelPrice;

  const lastUpdateRef = useRef<number>(Date.now());
  const telemetryRef = useRef<LiveTelemetryPIDs>(telemetry);
  telemetryRef.current = telemetry;

  const handleSetUnit = (u: UnitSystem) => {
    setLocalUnitSystem(u);
    onChangeUnit?.(u);
  };

  const handleSetPrice = (p: number) => {
    setLocalFuelPrice(p);
    onChangeFuelPrice?.(p);
  };

  const handleResetTrip = () => {
    setElapsedSeconds(0);
    setDistanceKm(0);
    setFuelConsumedLiters(0);
    lastUpdateRef.current = Date.now();
  };

  useEffect(() => {
    if (!isConnected || !isRunning) {
      lastUpdateRef.current = Date.now();
      return;
    }

    lastUpdateRef.current = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      const dtSeconds = Math.max(0.05, (now - lastUpdateRef.current) / 1000);
      lastUpdateRef.current = now;
      const t = telemetryRef.current;

      setElapsedSeconds(prev => prev + dtSeconds);

      const speedKmH = t.speed || 0;
      const dDistKm = (speedKmH / 3600) * dtSeconds;
      setDistanceKm(prev => prev + dDistKm);

      const maf = t.mafAirFlow && t.mafAirFlow > 0
        ? t.mafAirFlow
        : Math.max(1.5, (t.rpm / 600) * 0.8);
      const fuelLitersPerSec = maf / (14.7 * 720);
      setFuelConsumedLiters(prev => prev + fuelLitersPerSec * dtSeconds);

      const rpmPenalty = Math.max(0, (t.rpm - 2200) / 40);
      const throttlePenalty = Math.max(0, (t.throttle - 35) * 0.6);
      const trimPenalty = (Math.abs(t.stft1) + Math.abs(t.ltft1)) * 0.4;
      const targetScore = Math.max(25, Math.min(98, 100 - (rpmPenalty + throttlePenalty + trimPenalty)));
      setEcoScore(prev => Math.round(prev * 0.85 + targetScore * 0.15));
    }, 250);

    return () => clearInterval(interval);
  }, [isConnected, isRunning]);

  const speedKmH = telemetry.speed || 0;
  const maf = telemetry.mafAirFlow && telemetry.mafAirFlow > 0
    ? telemetry.mafAirFlow
    : Math.max(1.5, (telemetry.rpm / 600) * 0.8);
  const instFuelRateLhr = (maf / (14.7 * 720)) * 3600;
  const instFuelRateGalHr = instFuelRateLhr * 0.264172;

  let instL100km = 0;
  let instMpg = 0;
  if (speedKmH > 1 && instFuelRateLhr > 0.05) {
    instL100km = (instFuelRateLhr * 100) / speedKmH;
    instMpg = Math.min(99.9, 235.215 / instL100km);
  }

  const distanceMiles = distanceKm * 0.621371;
  const fuelConsumedGallons = fuelConsumedLiters * 0.264172;

  let avgSpeedKmH = 0;
  let avgSpeedMph = 0;
  if (elapsedSeconds > 2) {
    avgSpeedKmH = distanceKm / (elapsedSeconds / 3600);
    avgSpeedMph = avgSpeedKmH * 0.621371;
  }

  let avgL100km = 0;
  let avgMpg = 0;
  if (distanceKm > 0.05 && fuelConsumedLiters > 0.005) {
    avgL100km = (fuelConsumedLiters * 100) / distanceKm;
    avgMpg = Math.min(99.9, 235.215 / avgL100km);
  }

  const tripCost = unitSystem === 'imperial'
    ? fuelConsumedGallons * fuelPricePerUnit
    : fuelConsumedLiters * fuelPricePerUnit;

  const formatTime = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = Math.floor(totalSeconds % 60);
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Top Controls & Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Fuel className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Trip Telemetry &amp; Fuel Computer
              </h3>
              <span className="text-slate-600" aria-hidden="true">&bull;</span>
              <span className="text-[11px] text-emerald-300 font-mono">
                AFR 14.7:1 Stoichiometric
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              Live MAF airflow mass &amp; throttle-integrated fuel metering
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 rounded-lg bg-[#080d16] border border-white/[0.08] text-xs font-mono">
            <button
              type="button"
              onClick={() => handleSetUnit('imperial')}
              className={`min-h-[34px] px-2.5 py-1 rounded-md font-bold transition-colors ${
                unitSystem === 'imperial'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              US (MPG)
            </button>
            <button
              type="button"
              onClick={() => handleSetUnit('metric')}
              className={`min-h-[34px] px-2.5 py-1 rounded-md font-bold transition-colors ${
                unitSystem === 'metric'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Metric (L/100km)
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsRunning(!isRunning)}
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border text-xs font-bold transition-colors ${
              isRunning
                ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                : 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
            }`}
            title={isRunning ? 'Pause trip timer' : 'Resume trip timer'}
          >
            {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleResetTrip}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-xs font-semibold transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Trip</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Instantaneous Fuel Economy */}
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-emerald-400" />
                Instantaneous Economy
              </span>
              <span className="text-[11px] font-mono text-emerald-400">Live</span>
            </div>

            <div className="my-4 text-center">
              <div className="text-4xl sm:text-5xl font-black font-mono text-emerald-400 tracking-tight tabular-nums">
                {unitSystem === 'imperial'
                  ? (speedKmH < 2 ? '0.0' : instMpg.toFixed(1))
                  : (speedKmH < 2 ? '---' : instL100km.toFixed(1))}
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                {unitSystem === 'imperial' ? 'Miles Per Gallon (MPG)' : 'Liters / 100 KM'}
              </span>
            </div>
          </div>

          <div className="space-y-1 pt-2 border-t border-white/[0.04] font-mono text-[11px] tabular-nums">
            <div className="flex justify-between text-slate-400">
              <span>Fuel Rate:</span>
              <span className="text-slate-200 font-bold">
                {unitSystem === 'imperial'
                  ? `${instFuelRateGalHr.toFixed(2)} gal/hr`
                  : `${instFuelRateLhr.toFixed(2)} L/hr`}
              </span>
            </div>
            <div className="w-full bg-[#080d16] h-2 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-amber-500 rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(5, (unitSystem === 'imperial' ? (instMpg / 50) * 100 : (1 - instL100km / 20) * 100)))}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Trip Average Fuel Economy */}
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                Trip Average Economy
              </span>
              <span className="text-[11px] font-mono text-cyan-400">Average</span>
            </div>

            <div className="my-4 text-center">
              <div className="text-4xl sm:text-5xl font-black font-mono text-cyan-300 tracking-tight tabular-nums">
                {unitSystem === 'imperial'
                  ? (avgMpg === 0 ? '--.-' : avgMpg.toFixed(1))
                  : (avgL100km === 0 ? '--.-' : avgL100km.toFixed(1))}
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                {unitSystem === 'imperial' ? 'Trip Average MPG' : 'Trip Average L/100km'}
              </span>
            </div>
          </div>

          <div className="space-y-1 pt-2 border-t border-white/[0.04] font-mono text-[11px] tabular-nums">
            <div className="flex justify-between text-slate-400">
              <span>Total Consumed:</span>
              <span className="text-slate-200 font-bold">
                {unitSystem === 'imperial'
                  ? `${fuelConsumedGallons.toFixed(2)} Gallons`
                  : `${fuelConsumedLiters.toFixed(2)} Liters`}
              </span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Avg Speed:</span>
              <span className="text-slate-200 font-bold">
                {unitSystem === 'imperial'
                  ? `${Math.round(avgSpeedMph)} MPH`
                  : `${Math.round(avgSpeedKmH)} KM/H`}
              </span>
            </div>
          </div>
        </div>

        {/* Eco Driving Index & Editable Fuel Price */}
        <div className="p-4 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.04]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Leaf className="w-4 h-4 text-emerald-400" />
              Eco Driving Rating
            </span>
            <span className={`text-[11px] font-mono font-bold ${
              ecoScore >= 80 ? 'text-emerald-400' :
              ecoScore >= 60 ? 'text-amber-400' :
              'text-red-400'
            }`}>
              {ecoScore >= 80 ? 'Optimal' : ecoScore >= 60 ? 'Moderate' : 'Aggressive'}
            </span>
          </div>

          <div className="my-3 flex items-center justify-center gap-4">
            <div className="relative flex items-center justify-center">
              <svg className="w-24 h-24 transform -rotate-90">
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-slate-800"
                  fill="transparent"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeDasharray={238}
                  strokeDashoffset={238 - (238 * ecoScore) / 100}
                  strokeLinecap="round"
                  className={`${
                    ecoScore >= 80 ? 'text-emerald-400' :
                    ecoScore >= 60 ? 'text-amber-400' : 'text-red-400'
                  } transition-all duration-500`}
                  fill="transparent"
                />
              </svg>
              <div className="absolute text-center">
                <span className="text-2xl font-black font-mono text-white block tabular-nums">
                  {ecoScore}
                </span>
                <span className="text-[9px] uppercase font-bold text-slate-400 block -mt-1">
                  / 100
                </span>
              </div>
            </div>

            <div className="text-xs space-y-1.5">
              <div className="text-slate-400 text-[10px] uppercase font-bold">Estimated Cost</div>
              <div className="text-2xl font-black text-amber-300 font-mono tabular-nums">
                ${tripCost.toFixed(2)}
              </div>
              <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono">
                <span>$</span>
                <input
                  type="number"
                  step={0.05}
                  min={0.1}
                  value={fuelPricePerUnit}
                  onChange={e => {
                    const p = parseFloat(e.target.value);
                    if (!Number.isNaN(p) && p > 0) handleSetPrice(p);
                  }}
                  aria-label="Fuel price per unit"
                  className="w-14 bg-[#080d16] text-slate-200 px-1.5 py-0.5 rounded border border-white/[0.08] font-mono tabular-nums"
                />
                <span>/{unitSystem === 'imperial' ? 'gal' : 'L'}</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-white/[0.04] flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
            <span>RPM: <strong className="text-slate-200">{telemetry.rpm}</strong></span>
            <span>Throttle: <strong className="text-slate-200">{telemetry.throttle}%</strong></span>
          </div>
        </div>
      </div>

      {/* Comprehensive Secondary Trip Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-1 font-mono">
          <div className="flex items-center justify-between text-[10px] text-slate-400 uppercase font-bold">
            <span className="flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              Trip Distance
            </span>
            <span className="text-slate-600">ODO-A</span>
          </div>
          <div className="text-2xl font-black text-white tabular-nums">
            {unitSystem === 'imperial' ? distanceMiles.toFixed(2) : distanceKm.toFixed(2)}
            <span className="text-xs text-slate-400 ml-1 font-normal font-sans">
              {unitSystem === 'imperial' ? 'mi' : 'km'}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 tabular-nums">
            {unitSystem === 'imperial' ? `(${distanceKm.toFixed(1)} km)` : `(${distanceMiles.toFixed(1)} mi)`}
          </div>
        </div>

        <div className="p-3.5 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-1 font-mono">
          <div className="flex items-center justify-between text-[10px] text-slate-400 uppercase font-bold">
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              Trip Run Time
            </span>
            <span className="text-slate-600">TIMER</span>
          </div>
          <div className="text-2xl font-black text-emerald-400 tabular-nums">
            {formatTime(elapsedSeconds)}
          </div>
          <div className="text-[10px] text-slate-500">
            {isRunning ? 'Integrating telemetry' : 'Timer paused'}
          </div>
        </div>

        <div className="p-3.5 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-1 font-mono">
          <div className="flex items-center justify-between text-[10px] text-slate-400 uppercase font-bold">
            <span className="flex items-center gap-1">
              <Fuel className="w-3.5 h-3.5 text-amber-400" />
              Fuel Burned
            </span>
            <span className="text-slate-600">VOL</span>
          </div>
          <div className="text-2xl font-black text-amber-300 tabular-nums">
            {unitSystem === 'imperial' ? fuelConsumedGallons.toFixed(2) : fuelConsumedLiters.toFixed(2)}
            <span className="text-xs text-slate-400 ml-1 font-normal font-sans">
              {unitSystem === 'imperial' ? 'gal' : 'L'}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 tabular-nums">
            Remaining tank: {telemetry.fuelLevel}%
          </div>
        </div>

        <div className="p-3.5 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl space-y-1 font-mono">
          <div className="flex items-center justify-between text-[10px] text-slate-400 uppercase font-bold">
            <span className="flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-purple-400" />
              Airflow (MAF)
            </span>
            <span className="text-slate-600">0110</span>
          </div>
          <div className="text-2xl font-black text-purple-300 tabular-nums">
            {telemetry.mafAirFlow ? telemetry.mafAirFlow.toFixed(1) : '4.5'}
            <span className="text-xs text-slate-400 ml-1 font-normal font-sans">g/s</span>
          </div>
          <div className="text-[10px] text-slate-500 tabular-nums">
            Engine Load: {telemetry.engineLoad}%
          </div>
        </div>
      </div>
    </div>
  );
};
