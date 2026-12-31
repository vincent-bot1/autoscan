/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ConnectionState, VehicleProfile } from '../types/obd';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Activity,
  Scan,
  Sparkles,
  Binary,
  Car,
  AlertTriangle,
  Zap,
  Wifi,
  WifiOff,
  Sun,
  Moon,
} from 'lucide-react';

export type ActiveTab = 'connect' | 'dashboard' | 'diagnostics' | 'ai-assistant' | 'history';

interface NavigationProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  connectionState: ConnectionState;
  batteryVoltage: number;
  milActive: boolean;
  dtcCount: number;
  activeVehicle: VehicleProfile;
  onRunScan?: () => void;
  theme?: 'dark' | 'daylight';
  onToggleTheme?: () => void;
}

interface NavItem {
  id: ActiveTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onSelectTab,
  connectionState,
  batteryVoltage,
  milActive,
  dtcCount,
  activeVehicle,
  onRunScan,
  theme = 'dark',
  onToggleTheme,
}) => {
  const isConnected = connectionState === 'connected';

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Telemetry', mobileLabel: 'Telemetry', icon: Activity },
    { id: 'diagnostics', label: 'Diagnostics', mobileLabel: 'Faults', icon: Scan, badge: dtcCount > 0 ? dtcCount : undefined },
    { id: 'ai-assistant', label: 'AI Copilot', mobileLabel: 'AI Help', icon: Sparkles },
    { id: 'connect', label: 'CAN Protocol', mobileLabel: 'Connect', icon: Binary },
    { id: 'history', label: 'Fleet Garage', mobileLabel: 'Garage', icon: Car },
  ];

  return (
    <>
      {/* Top Bar Contract (1 Row, 3 Zones — Compact on Mobile <= 54px) */}
      <header className="sticky top-0 z-40 bg-[#080d16]/95 border-b border-white/[0.08] backdrop-blur-md px-3 sm:px-4 lg:px-8 py-2 md:py-3 pt-safe">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zone 1: Brand wordmark */}
          <button
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center gap-2 sm:gap-2.5 text-left whitespace-nowrap shrink-0 group focus:outline-none min-h-[36px]"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-emerald-500 p-px flex items-center justify-center shrink-0">
              <div className="w-full h-full bg-[#080d16] rounded-[7px] flex items-center justify-center">
                <Activity className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform" />
              </div>
            </div>
            <div>
              <span className="font-display font-extrabold text-sm sm:text-base tracking-tight text-white whitespace-nowrap block leading-none">
                AutoScan<span className="text-cyan-400">Pro</span>
              </span>
              <span className="hidden sm:block text-[10px] text-slate-500 font-mono tracking-wider mt-0.5">
                ISO 15765-4 &bull; OBD-II
              </span>
              <span className="sm:hidden text-[10px] font-mono tracking-tight mt-0.5 flex items-center gap-1 text-slate-400">
                <span className={isConnected ? 'text-emerald-400' : 'text-slate-500'}>
                  {isConnected ? 'Linked' : 'Offline'}
                </span>
                <span aria-hidden="true">&middot;</span>
                <span className="text-amber-300 tabular-nums">{batteryVoltage.toFixed(1)}V</span>
              </span>
            </div>
          </button>

          {/* Zone 2: Clean single-line desktop navigation links */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-2">
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`relative flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-cyan-400 bg-cyan-950/40 font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold bg-red-500/20 text-red-300 border border-red-500/40 tabular-nums">
                      {item.badge}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-cyan-400 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Telemetry Context, Install Prompt & Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Active Vehicle & Battery Info on Desktop */}
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 font-mono">
              <span className="text-slate-300 font-sans font-medium truncate max-w-[150px]">
                {activeVehicle.year} {activeVehicle.make} {activeVehicle.model}
              </span>
              <span className="text-slate-600" aria-hidden="true">&bull;</span>
              <span className="flex items-center gap-1 text-amber-300 tabular-nums">
                <Zap className="w-3 h-3 text-amber-400" />
                {batteryVoltage.toFixed(1)}V
              </span>
              <span className="text-slate-600" aria-hidden="true">&bull;</span>
              <span className={`flex items-center gap-1 ${isConnected ? 'text-emerald-400' : 'text-slate-500'}`}>
                {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {isConnected ? 'Linked' : 'Offline'}
              </span>
            </div>

            {/* MIL Alert if illuminated */}
            {milActive && (
              <button
                onClick={() => onSelectTab('diagnostics')}
                title="MIL Check Engine Active"
                className="min-h-[36px] flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-md bg-red-950/60 border border-red-500/40 text-red-300 text-xs font-mono font-semibold hover:bg-red-900/60 transition-colors"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                <span className="hidden sm:inline">MIL ACTIVE</span>
              </button>
            )}

            {/* Daylight / Dark Cockpit Theme Toggle */}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                title={theme === 'daylight' ? 'Switch to Dark Cockpit theme' : 'Switch to High-Contrast Daylight theme'}
                aria-label={theme === 'daylight' ? 'Switch to Dark Cockpit theme' : 'Switch to Daylight theme'}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-amber-300 transition-colors shrink-0"
              >
                {theme === 'daylight' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            )}

            {/* In-App PWA Install Prompt */}
            <PWAInstallButton compact />

            {/* Primary Action Button */}
            <button
              onClick={() => {
                if (activeTab !== 'diagnostics') {
                  onSelectTab('diagnostics');
                }
                if (onRunScan) onRunScan();
              }}
              className="min-h-[38px] md:min-h-[34px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] transition-all shadow-sm whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <Scan className="w-3.5 h-3.5" />
              <span className="sm:hidden">Scan</span>
              <span className="hidden sm:inline">Diagnostic Scan</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar (Thumb Zone Navigation Anchor) */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#080d16]/95 border-t border-white/[0.08] backdrop-blur-xl pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors active:scale-[0.96] ${
                  isActive ? 'text-cyan-400 font-semibold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0.5 w-6 h-0.5 rounded-full bg-cyan-400" />
                )}
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full text-[9px] font-mono font-bold bg-red-500 text-white">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] tracking-tight mt-1 whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
