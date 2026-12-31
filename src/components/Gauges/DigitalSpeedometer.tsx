/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { UnitSystem } from '../../types/obd';

interface DigitalSpeedometerProps {
  speedKmh: number;
  engineLoad: number;
  unitSystem?: UnitSystem;
  onChangeUnitSystem?: (unitSystem: UnitSystem) => void;
}

export const DigitalSpeedometer: React.FC<DigitalSpeedometerProps> = ({
  speedKmh,
  engineLoad,
  unitSystem,
  onChangeUnitSystem,
}) => {
  const [localUnit, setLocalUnit] = useState<'kmh' | 'mph'>('mph');

  const unit: 'kmh' | 'mph' = unitSystem
    ? unitSystem === 'imperial'
      ? 'mph'
      : 'kmh'
    : localUnit;

  const handleSetUnit = (next: 'kmh' | 'mph') => {
    setLocalUnit(next);
    if (onChangeUnitSystem) {
      onChangeUnitSystem(next === 'mph' ? 'imperial' : 'metric');
    }
  };

  const displaySpeed = unit === 'mph' ? Math.round(speedKmh * 0.621371) : Math.round(speedKmh);
  const maxSpeed = unit === 'mph' ? 140 : 220;
  const speedRatio = Math.min(1, displaySpeed / maxSpeed);

  return (
    <div className="relative flex flex-col justify-between p-5 bg-[#0d121d] rounded-2xl border border-white/[0.07] shadow-xl overflow-hidden min-h-[220px]">
      <div className="w-full flex items-center justify-between z-10 pb-2 border-b border-white/[0.04]">
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">
            Ground Velocity
          </span>
          <span className="text-[10px] font-mono text-slate-500">PID 010D</span>
        </div>
        <div className="flex items-center bg-[#080d16] rounded-md p-0.5 border border-white/[0.06] text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => handleSetUnit('kmh')}
            className={`px-2.5 py-0.5 rounded transition-colors ${
              unit === 'kmh' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            KM/H
          </button>
          <button
            type="button"
            onClick={() => handleSetUnit('mph')}
            className={`px-2.5 py-0.5 rounded transition-colors ${
              unit === 'mph' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            MPH
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center my-auto z-10 py-3">
        <div className="text-6xl md:text-7xl font-black tracking-tight text-white font-mono tabular-nums leading-none">
          {displaySpeed}
        </div>
        <div className="text-[11px] font-bold tracking-widest text-cyan-400 mt-2 font-mono uppercase">
          {unit === 'kmh' ? 'KILOMETERS PER HOUR' : 'MILES PER HOUR'}
        </div>
      </div>

      <div className="w-full z-10 pt-2 border-t border-white/[0.04]">
        <div className="w-full bg-[#080d16] h-2 rounded-full overflow-hidden p-0.5 border border-white/[0.04]">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-amber-400"
            initial={false}
            animate={{ width: `${Math.max(2, speedRatio * 100)}%` }}
            transition={{ type: 'spring', stiffness: 220, damping: 26 }}
          />
        </div>
        <div className="flex justify-between items-center text-[11px] text-slate-400 font-mono mt-1.5 px-0.5 tabular-nums">
          <span>0</span>
          <span>
            Load: <strong className="text-emerald-400 font-semibold">{engineLoad}%</strong>
          </span>
          <span>{maxSpeed} {unit.toUpperCase()}</span>
        </div>
      </div>
    </div>
  );
};
