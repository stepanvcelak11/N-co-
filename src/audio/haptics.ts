// Short vibration cues for phones and tablets (no-op where unsupported).
export type HapticKind = 'tap' | 'fail' | 'battle' | 'captured' | 'produced' | 'ending';

const PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 12,
  fail: [35, 45, 35],
  battle: [25, 60, 25],
  captured: [90, 70, 180],
  produced: [18, 50, 18],
  ending: [200, 120, 200, 120, 320],
};

let enabled = true;

export const haptics = {
  setEnabled(v: boolean) {
    enabled = v;
  },
  play(kind: HapticKind) {
    if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(PATTERNS[kind]);
    } catch {
      /* some browsers throw without a user gesture */
    }
  },
  get supported() {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  },
};
