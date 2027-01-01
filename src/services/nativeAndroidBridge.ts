/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Capacitor, registerPlugin } from '@capacitor/core';

export interface ElmTcpBridgeStatusResult {
  success: boolean;
  message?: string;
  error?: string;
}

export interface ElmTcpBridgeCommandResult {
  success: boolean;
  response?: string;
  error?: string;
}

export interface ElmTcpBridgePlugin {
  checkStatus(options: {
    host: string;
    port: number;
    timeoutMs?: number;
  }): Promise<ElmTcpBridgeStatusResult>;
  sendCommand(options: {
    host: string;
    port: number;
    command: string;
    timeoutMs?: number;
  }): Promise<ElmTcpBridgeCommandResult>;
  disconnect(): Promise<{ success: boolean }>;
}

const ElmTcpBridge = registerPlugin<ElmTcpBridgePlugin>('ElmTcpBridge');

const API_BASE_STORAGE_KEY = 'autoscan_android_api_base_url';
const DEFAULT_CLOUD_API_URL =
  'https://ais-pre-hzhrwtnyyuoks2fmxamekb-248565956755.europe-west2.run.app';

export function isNativePlatform(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isNativeAndroid(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android'
    );
  } catch {
    return false;
  }
}

export function getPlatformLabel(): 'android-native' | 'ios-native' | 'web' {
  try {
    if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
      const p = Capacitor.getPlatform();
      if (p === 'android') return 'android-native';
      if (p === 'ios') return 'ios-native';
    }
  } catch {
    // Node or web fallback
  }
  return 'web';
}

export function getApiBaseUrl(): string {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const envUrl = env?.VITE_API_BASE_URL ? String(env.VITE_API_BASE_URL).trim() : '';

  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      const saved = window.localStorage.getItem(API_BASE_STORAGE_KEY);
      if (saved && saved.trim()) {
        const cleaned = saved.trim().replace(/\/+$/, '');
        if (/^https?:\/\//i.test(cleaned)) {
          return cleaned;
        }
      }
    }
  } catch {
    // Restricted storage context (e.g. sandboxed iframe / private mode)
  }

  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }

  if (isNativePlatform()) {
    return DEFAULT_CLOUD_API_URL;
  }

  return '';
}

export function setApiBaseUrl(url: string): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return;
    }
    const cleaned = url.trim().replace(/\/+$/, '');
    if (!cleaned) {
      window.localStorage.removeItem(API_BASE_STORAGE_KEY);
    } else if (/^https?:\/\//i.test(cleaned)) {
      window.localStorage.setItem(API_BASE_STORAGE_KEY, cleaned);
    } else {
      throw new Error('Server URL must start with http:// or https://');
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Server URL must')) {
      throw err;
    }
    // Ignore storage SecurityError/QuotaExceededError in restricted contexts
  }
}

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export const nativeElmTcpBridge = {
  async checkStatus(host: string, port: number, timeoutMs = 2500): Promise<ElmTcpBridgeStatusResult> {
    return ElmTcpBridge.checkStatus({ host, port, timeoutMs });
  },
  async sendCommand(
    host: string,
    port: number,
    command: string,
    timeoutMs = 3000
  ): Promise<ElmTcpBridgeCommandResult> {
    return ElmTcpBridge.sendCommand({ host, port, command, timeoutMs });
  },
  async disconnect(): Promise<void> {
    try {
      await ElmTcpBridge.disconnect();
    } catch {
      // Non-fatal on web or uninitialized bridge
    }
  },
};

// --- Native & Mobile Cockpit UX Helpers (Wake Lock, Haptics, Orientation) ---

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

let activeWakeLock: WakeLockSentinelLike | null = null;

export async function requestScreenWakeLock(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      const wl = (navigator as unknown as { wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock;
      if (activeWakeLock && !activeWakeLock.released) return true;
      activeWakeLock = await wl.request('screen');
      return true;
    }
  } catch {
    // Non-fatal: browser or battery saver blocked wake lock
  }
  return false;
}

export async function releaseScreenWakeLock(): Promise<void> {
  try {
    if (activeWakeLock && !activeWakeLock.released) {
      await activeWakeLock.release();
    }
  } catch {
    // Ignore release error
  } finally {
    activeWakeLock = null;
  }
}

export function triggerHapticFeedback(pattern: number | number[] = 18): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration API unavailable or blocked
  }
}

export async function lockScreenOrientation(mode: 'landscape' | 'portrait' | 'any'): Promise<boolean> {
  try {
    if (typeof screen !== 'undefined' && screen.orientation && typeof (screen.orientation as unknown as { lock?: (m: string) => Promise<void> }).lock === 'function') {
      await (screen.orientation as unknown as { lock: (m: string) => Promise<void> }).lock(mode);
      return true;
    }
  } catch {
    // Orientation lock requires fullscreen/installed PWA on many browsers
  }
  return false;
}

export function unlockScreenOrientation(): void {
  try {
    if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.unlock === 'function') {
      screen.orientation.unlock();
    }
  } catch {
    // Ignore
  }
}
