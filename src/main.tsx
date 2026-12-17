import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';
import { uiScale } from './uiScale';

// Offline support where the browser allows a service worker (not inside sandboxed frames).
try {
  if ('serviceWorker' in navigator && window.self === window.top) registerSW({ immediate: true, onRegisterError: () => {} });
} catch {
  /* no offline mode here */
}

// The app fills exactly the visible window. On some Android tablets 100dvh counts the
// status bar too, which pushed the bottom of every screen off the display.
// On big screens the whole UI is scaled up (CSS zoom) so a PC shows the same layout as a
// laptop, only larger and readable; the player can override it in Settings.
function fitHeight() {
  const w = Math.round(window.visualViewport?.width ?? window.innerWidth);
  const h = Math.round(window.visualViewport?.height ?? window.innerHeight);
  if (!(h > 0 && w > 0)) return;
  // A PC shows the tablet layout, only bigger: about 1280×800 layout pixels, scaled up.
  const auto = w >= 1100 && h >= 640 ? Math.max(1, Math.min(w / 1280, h / 800, 1.9)) : 1;
  const z = Math.max(0.75, uiScale() * auto);
  const root = document.getElementById('root');
  if (root) root.style.zoom = z === 1 ? '' : String(z);
  const st = document.documentElement.style;
  st.setProperty('--app-h', `${h / z}px`);
  st.setProperty('--app-w', `${w / z}px`);
  st.setProperty('--ui-zoom', String(z));
  // Extra desktop columns only when the layout itself is wide (e.g. "Smaller" UI on a big screen).
  document.documentElement.classList.toggle('desk', w / z >= 1400);
}
fitHeight();
window.addEventListener('resize', fitHeight);
window.addEventListener('orientationchange', () => setTimeout(fitHeight, 250));
window.visualViewport?.addEventListener('resize', fitHeight);
window.addEventListener('boi-uiscale', fitHeight);

// Ctrl + wheel and trackpad pinch would zoom the whole page; the game zooms only where it
// can (the skill tree, the map) and the UI size is a setting instead.
window.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey) e.preventDefault();
  },
  { passive: false },
);
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
