/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Maximize2,
  Share,
  Smartphone,
  Terminal,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

type InstallTab = 'android' | 'ios' | 'apk';

const PUBLISHED_FALLBACK_URL =
  'https://ais-pre-hzhrwtnyyuoks2fmxamekb-248565956755.europe-west2.run.app';

interface InstallSheetProps {
  isOpen: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isIOS: boolean;
  isSafari: boolean;
  isInAppBrowser: boolean;
  onInstall: () => Promise<boolean>;
}

const PhoneInstallSheet: React.FC<InstallSheetProps> = ({
  isOpen,
  onClose,
  isInstallable,
  isIOS,
  isSafari,
  isInAppBrowser,
  onInstall,
}) => {
  const [activeTab, setActiveTab] = useState<InstallTab>(isIOS ? 'ios' : 'android');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedAdb, setCopiedAdb] = useState(false);
  const [installing, setInstalling] = useState(false);

  const rawOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(rawOrigin);
  // Phones scanning a QR code cannot reach localhost, so route to the public HTTPS app URL
  const baseShareUrl = isLocalhost || !rawOrigin ? PUBLISHED_FALLBACK_URL : rawOrigin;
  const shareUrl = `${baseShareUrl.replace(/\/+$/, '')}/?install=1`;

  useEffect(() => {
    if (isOpen) {
      setActiveTab(isIOS ? 'ios' : 'android');
    }
  }, [isIOS, isOpen]);

  // Lazy-load QR code library only when sheet opens
  useEffect(() => {
    if (!isOpen || !shareUrl) return;
    let cancelled = false;
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(shareUrl, {
          width: 220,
          margin: 1,
          color: { dark: '#0f172a', light: '#f8fafc' },
        })
      )
      .then(url => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, shareUrl]);

  // Lock page scroll and close on Escape while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const copyText = async (text: string, setFlag: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      setTimeout(() => setFlag(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleShareLink = async () => {
    if (!canNativeShare) {
      await copyText(shareUrl, setCopiedLink);
      return;
    }
    try {
      await navigator.share({
        title: 'AutoScan Pro',
        text: 'Install AutoScan Pro OBD-II diagnostics on your phone',
        url: shareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleSaveQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'autoscan-pro-phone-qr.png';
    a.click();
  };

  const handleOneTapInstall = async () => {
    setInstalling(true);
    try {
      const ok = await onInstall();
      if (ok) onClose();
    } finally {
      setInstalling(false);
    }
  };

  // Render in document.body portal so parent header backdrop-filter never clips fixed modal
  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#0d121d] border-t sm:border border-white/[0.12] p-5 pb-safe shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-700 rounded-full mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="AutoScan Pro app icon"
              className="w-12 h-12 rounded-xl border border-white/[0.12] shrink-0"
            />
            <div>
              <h3 id="pwa-install-title" className="text-base font-bold text-white leading-tight">
                Download AutoScan Pro
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Install straight to your phone&apos;s home screen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Close download modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Highlights Strip */}
        <div className="grid grid-cols-3 gap-2 text-[11px]">
          <div className="rounded-lg bg-[#080d16] border border-white/[0.06] px-2.5 py-2 flex items-center gap-1.5 text-slate-300">
            <Maximize2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="leading-tight">Full screen</span>
          </div>
          <div className="rounded-lg bg-[#080d16] border border-white/[0.06] px-2.5 py-2 flex items-center gap-1.5 text-slate-300">
            <WifiOff className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="leading-tight">Offline DTCs</span>
          </div>
          <div className="rounded-lg bg-[#080d16] border border-white/[0.06] px-2.5 py-2 flex items-center gap-1.5 text-slate-300">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="leading-tight">App shortcuts</span>
          </div>
        </div>

        {/* In-App Browser Warning */}
        {isInAppBrowser && (
          <div className="rounded-xl bg-amber-950/50 border border-amber-500/40 p-3 flex items-start gap-2.5 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p className="font-semibold text-amber-100">
                Open in {isIOS ? 'Safari' : 'Chrome'} to install
              </p>
              <p className="text-[11px] text-amber-200/90 leading-snug">
                In-app browsers block app installation. Copy this link and open it in {isIOS ? 'Safari' : 'Chrome'}.
              </p>
            </div>
          </div>
        )}

        {/* iOS Non-Safari Hint */}
        {isIOS && !isSafari && !isInAppBrowser && (
          <div className="rounded-xl bg-cyan-950/40 border border-cyan-500/30 p-3 flex items-start gap-2.5 text-xs text-cyan-100">
            <AlertTriangle className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-snug">
              On iPhone, installation works best in <strong className="text-white">Safari</strong>. Tap Share or copy the link below and open it in Safari.
            </p>
          </div>
        )}

        {/* One-Tap Native Install CTA */}
        {isInstallable && (
          <button
            type="button"
            disabled={installing}
            onClick={() => void handleOneTapInstall()}
            className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-slate-950 font-bold text-xs uppercase tracking-wider transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>{installing ? 'Opening Install Prompt...' : 'Install Now (One Tap)'}</span>
          </button>
        )}

        {/* Scannable QR Code for Desktop-to-Phone Download */}
        <div className="p-3.5 rounded-xl bg-[#080d16] border border-white/[0.06] flex items-center gap-3.5">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Scan to open AutoScan Pro on your phone"
              className="w-24 h-24 rounded-lg bg-slate-50 p-1 shrink-0 border border-white/10"
            />
          ) : (
            <div className="w-24 h-24 rounded-lg bg-slate-900 border border-white/[0.08] flex items-center justify-center text-[10px] font-mono text-slate-500 shrink-0 text-center px-2">
              Loading QR...
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <div className="text-xs font-semibold text-white">
                Scan with Phone Camera
              </div>
              <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                {isLocalhost
                  ? 'Uses the published HTTPS app link so your phone can install immediately.'
                  : 'Opens this install sheet directly on Android or iPhone.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void copyText(shareUrl, setCopiedLink)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-white/[0.08] text-[11px] font-mono font-semibold transition-colors"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
              {canNativeShare && (
                <button
                  type="button"
                  onClick={() => void handleShareLink()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-[11px] font-mono font-semibold transition-colors"
                >
                  <Share className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Share</span>
                </button>
              )}
              {qrDataUrl && (
                <button
                  type="button"
                  onClick={handleSaveQr}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08] text-[11px] font-mono font-semibold transition-colors"
                >
                  <Download className="w-3 h-3 text-emerald-400" />
                  <span>Save QR</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Platform Guide Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-[#080d16] rounded-lg p-0.5 border border-white/[0.08] text-[11px] font-mono">
          {(
            [
              { id: 'android', label: 'Android' },
              { id: 'ios', label: 'iPhone' },
              { id: 'apk', label: 'Native APK' },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[36px] rounded-md font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'android' && (
          <div className="space-y-2.5 text-xs text-slate-300 bg-[#080d16] rounded-xl p-3.5 border border-white/[0.06]">
            <p className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Open the link in <strong className="text-white">Chrome</strong> on your Android phone (or scan the QR code above).
              </span>
            </p>
            <p className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Tap <strong className="text-white">Install Now</strong>, or open Chrome&apos;s menu (<strong>&#8942;</strong>) &rarr; <strong className="text-white">Install app / Add to Home screen</strong>.
              </span>
            </p>
            <p className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Launches full screen with <strong className="text-white">BLE</strong> &amp; <strong className="text-white">USB Serial</strong> OBD-II support and long-press shortcuts.
              </span>
            </p>
          </div>
        )}

        {activeTab === 'ios' && (
          <div className="space-y-2.5 text-xs text-slate-300 bg-[#080d16] rounded-xl p-3.5 border border-white/[0.06]">
            <p className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Open the link in <strong className="text-white">Safari</strong> on your iPhone or iPad.
              </span>
            </p>
            <p className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Tap <strong className="text-white inline-flex items-center gap-1">Share <Share className="w-3 h-3 text-cyan-400 inline" /></strong> in Safari&apos;s bottom toolbar.
              </span>
            </p>
            <p className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-400 font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Scroll down, tap <strong className="text-white">Add to Home Screen</strong>, then <strong className="text-white">Add</strong>.
              </span>
            </p>
          </div>
        )}

        {activeTab === 'apk' && (
          <div className="space-y-2.5 text-xs text-slate-300 bg-[#080d16] rounded-xl p-3.5 border border-white/[0.06]">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold">
              <Terminal className="w-3.5 h-3.5 shrink-0" />
              <span>Capacitor Android project synced &amp; ready</span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Build an installable <code className="text-white font-mono">.apk</code> on a computer with Android Studio / JDK 17+:
            </p>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.08] font-mono text-[11px] text-cyan-300">
              <span className="truncate">npm run android:apk</span>
              <button
                type="button"
                onClick={() => void copyText('npm run android:apk', setCopiedCmd)}
                className="shrink-0 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px]"
              >
                {copiedCmd ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-[11px] text-slate-400 pt-0.5">
              Install directly onto a USB-connected phone:
            </p>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#0d121d] border border-white/[0.08] font-mono text-[10px] text-emerald-300">
              <span className="truncate">adb install -r android/app/build/outputs/apk/debug/app-debug.apk</span>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    'adb install -r android/app/build/outputs/apk/debug/app-debug.apk',
                    setCopiedAdb
                  )
                }
                className="shrink-0 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px]"
              >
                {copiedAdb ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Zero-setup option: use the <strong className="text-slate-300">Android</strong> or <strong className="text-slate-300">iPhone</strong> tab above.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[42px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-white font-semibold text-xs transition-colors"
        >
          Done
        </button>
      </div>
    </div>,
    document.body
  );
};

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isSafari, isInAppBrowser, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Auto-open install sheet when arriving from a QR code / share link with ?install=1
  useEffect(() => {
    if (typeof window === 'undefined' || isInstalled) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('install') === '1') {
      setShowGuide(true);
      params.delete('install');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, [isInstalled]);

  // Suppress install prompt when already running in standalone mobile app mode
  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        onClick={() => setShowGuide(true)}
        type="button"
        className={`min-h-[36px] md:min-h-[34px] flex items-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          isInstallable
            ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
            : 'bg-slate-800/90 hover:bg-slate-700 border-cyan-500/30 text-cyan-300'
        } ${compact ? 'px-2 sm:px-3 py-1.5' : 'px-3 py-1.5'}`}
        title="Download AutoScan Pro to your phone"
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="sm:hidden">App</span>
        <span className="hidden sm:inline">
          {isInstallable ? 'Install App' : 'Get App'}
        </span>
      </button>

      <PhoneInstallSheet
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
        isInstallable={isInstallable}
        isIOS={isIOS}
        isSafari={isSafari}
        isInAppBrowser={isInAppBrowser}
        onInstall={install}
      />
    </>
  );
};

/**
 * Compact inline card placed on ConnectView so users immediately see how to download
 * AutoScan Pro onto their Android or iPhone. Automatically hides when already installed.
 */
export const DownloadAppCard: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isSafari, isInAppBrowser, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  return (
    <>
      <div className="p-4 bg-[#0d121d] rounded-2xl border border-cyan-500/25 shadow-xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-cyan-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-white">
              Download AutoScan Pro to Your Phone
            </h3>
            <p className="text-[11px] text-slate-400">
              Install on Android or iPhone for full-screen diagnostics, offline DTC lookup, and quick QR setup.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="min-h-[38px] px-3.5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install Now</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              isInstallable
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/[0.08]'
                : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>{isInstallable ? 'QR / Steps' : 'Download App'}</span>
          </button>
        </div>
      </div>

      <PhoneInstallSheet
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
        isInstallable={isInstallable}
        isIOS={isIOS}
        isSafari={isSafari}
        isInAppBrowser={isInAppBrowser}
        onInstall={install}
      />
    </>
  );
};
