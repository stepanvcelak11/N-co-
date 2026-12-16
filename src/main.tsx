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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
