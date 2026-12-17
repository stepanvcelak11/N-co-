// UI size on big screens: auto-fit by default, the player can make it smaller or larger.
export const UI_SCALE_KEY = 'balance-of-iron-uiscale';
export const UI_SCALES = [0.85, 1, 1.15, 1.3] as const;

export function uiScale(): number {
  return Number(localStorage.getItem(UI_SCALE_KEY) || 1) || 1;
}

export function setUiScale(v: number) {
  localStorage.setItem(UI_SCALE_KEY, String(v));
  window.dispatchEvent(new Event('boi-uiscale'));
}

/** Current CSS zoom of the app (1 on phones); viewport sizes divided by it are layout pixels. */
export function uiZoom(): number {
  if (typeof document === 'undefined') return 1;
  return Number(document.documentElement.style.getPropertyValue('--ui-zoom')) || 1;
}
