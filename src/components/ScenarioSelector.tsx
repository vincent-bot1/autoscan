/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ECU_PRESET_SCENARIOS, EcuState } from '../services/ecuSimulator';
import { Power, Sliders, ChevronDown, ChevronUp, Gauge } from 'lucide-react';

interface ScenarioSelectorProps {
  currentScenarioId: string;
  onSelectScenario: (id: string) => void;
  ecuState: EcuState;
  onToggleEcuState: () => void;
  throttle: number;
  onChangeThrottle: (val: number) => void;
  isEmulator: boolean;
}

export const ScenarioSelector: React.FC<ScenarioSelectorProps> = ({
  currentScenarioId,
  onSelectScenario,
  ecuState,
  onToggleEcuState,
  throttle,
  onChangeThrottle,
  isEmulator,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  if (!isEmulator) return null;

  const currentScenario = ECU_PRESET_SCENARIOS.find(s => s.id === currentScenarioId) || ECU_PRESET_SCENARIOS[0];

  return (
    <div className="mb-4 rounded-xl border border-white/[0.06] bg-[#0c121e]/90 text-xs font-sans transition-all">
      {/* Compact Quick-Bar */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-3.5 py-2">
        <div className="flex items-center gap-2 text-slate-300 min-w-0">
          <Sliders className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="font-semibold text-white truncate">ECU Bench</span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">&bull;</span>
          <span className="text-slate-400 hidden sm:inline truncate">{currentScenario.name}</span>
          <span className="text-slate-600" aria-hidden="true">&bull;</span>
          <span className={`font-mono font-medium whitespace-nowrap ${ecuState === 'KOER' ? 'text-emerald-400' : 'text-amber-400'}`}>
            {ecuState}
          </span>
          <span className="text-slate-600" aria-hidden="true">&bull;</span>
          <span className="font-mono text-cyan-400 whitespace-nowrap tabular-nums">{throttle}%</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Quick Ignition Toggle */}
          <button
            onClick={onToggleEcuState}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition-colors flex items-center gap-1 ${
              ecuState === 'KOER'
                ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-900/60'
                : 'bg-amber-950/60 text-amber-300 border border-amber-500/40 hover:bg-amber-900/60'
            }`}
          >
            <Power className="w-3 h-3" />
            <span>{ecuState}</span>
          </button>

          {/* Expand/Collapse Toggle */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            title={isExpanded ? 'Collapse bench controls' : 'Expand bench controls'}
            aria-label={isExpanded ? 'Collapse bench controls' : 'Expand bench controls'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Controls Drawer */}
      {isExpanded && (
        <div className="px-3.5 pb-3 pt-1 border-t border-white/[0.04] grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-7 flex flex-col gap-1">
            <label className="text-[10px] text-slate-400 font-medium">
              Active Vehicle Fault Injection Scenario:
            </label>
            <select
              value={currentScenarioId}
              onChange={e => onSelectScenario(e.target.value)}
              className="w-full bg-[#080d16] text-slate-200 border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:border-cyan-500"
            >
              {ECU_PRESET_SCENARIOS.map(sc => (
                <option key={sc.id} value={sc.id}>
                  {sc.name} — {sc.subtitle}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span className="flex items-center gap-1">
                <Gauge className="w-3 h-3 text-cyan-400" />
                Pedal Position:
              </span>
              <span className="text-cyan-400 font-bold">{throttle}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={throttle}
              disabled={ecuState === 'KOEO'}
              onChange={e => onChangeThrottle(parseInt(e.target.value, 10))}
              className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
};
