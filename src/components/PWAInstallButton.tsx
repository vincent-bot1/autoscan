import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Suppress install prompt when already running in standalone mobile app mode
  if (isInstalled) {
    return null;
  }

  // Native Chromium / Android install flow
  if (isInstallable) {
    return (
      <button
        onClick={install}
        type="button"
        className={`min-h-[40px] md:min-h-[34px] flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-500/30 text-cyan-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-1.5'
        }`}
        title="Install AutoScan Pro mobile app"
      >
        <Download className="w-3.5 h-3.5 text-cyan-400" />
        <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
      </button>
    );
  }

  // iOS Safari (or fallback install instructions sheet)
  return (
    <>
      <button
        onClick={() => setShowGuide(true)}
        type="button"
        className={`min-h-[40px] md:min-h-[34px] flex items-center gap-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/[0.1] text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-1.5'
        }`}
        title={isIOS ? 'Install on iPhone or iPad' : 'Install AutoScan Pro App'}
      >
        <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {isIOS ? 'Get iOS App' : 'Get App'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#0d121d] border-t sm:border border-white/[0.1] p-5 pb-safe shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-700 rounded-full mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="AutoScan Pro app icon"
                  className="w-11 h-11 rounded-xl border border-white/[0.1]"
                />
                <div>
                  <h3 id="pwa-install-title" className="text-base font-bold text-white">
                    Install AutoScan Pro
                  </h3>
                  <p className="text-xs text-slate-400">
                    Launch full-screen with offline DTC lookup
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-xs text-slate-300 bg-[#080d16] rounded-xl p-3.5 border border-white/[0.06]">
                <p className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Tap the <strong className="text-white inline-flex items-center gap-1">Share <Share className="w-3 h-3 text-cyan-400 inline" /></strong> button in Safari&apos;s toolbar.
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Tap <strong className="text-white">Add</strong> to open AutoScan Pro as a native app.
                  </span>
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs text-slate-300 bg-[#080d16] rounded-xl p-3.5 border border-white/[0.06]">
                <p className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Open your browser menu (<strong>&#8942;</strong> on Android Chrome or address bar install icon on desktop).
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Select <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
                  </span>
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
