import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';

// Offline support where the browser allows a service worker (not inside sandboxed frames).
try {
  if ('serviceWorker' in navigator && window.self === window.top) registerSW({ immediate: true, onRegisterError: () => {} });
} catch {
  /* no offline mode here */
}

// The app fills exactly the visible window. On some Android tablets 100dvh counts the
// status bar too, which pushed the bottom of every screen off the display.
function fitHeight() {
  const h = Math.round(window.visualViewport?.height ?? window.innerHeight);
  if (h > 0) document.documentElement.style.setProperty('--app-h', `${h}px`);
}
fitHeight();
window.addEventListener('resize', fitHeight);
window.addEventListener('orientationchange', () => setTimeout(fitHeight, 250));
window.visualViewport?.addEventListener('resize', fitHeight);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
