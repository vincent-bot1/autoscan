/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Hands-free spoken alert engine using Web Speech Synthesis.
 * Enforces per-category cooldowns so continuous live telemetry never spams the driver.
 */
const lastSpokenAt = new Map<string, number>();

export function speakDrivingAlert(
  categoryKey: string,
  message: string,
  cooldownMs = 15000
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  const now = Date.now();
  const prev = lastSpokenAt.get(categoryKey) || 0;
  if (now - prev < cooldownMs) {
    return false;
  }

  try {
    lastSpokenAt.set(categoryKey, now);
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = 1.05;
    utterance.pitch = 1.0;
    utterance.volume = 0.9;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function resetVoiceAlertCooldowns(): void {
  lastSpokenAt.clear();
}
