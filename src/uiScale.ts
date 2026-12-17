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
