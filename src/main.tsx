import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

// Prevent Vite chunk-preload errors from triggering automatic full-page reloads.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
});

if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      for (const reg of regs) {
        reg.unregister().catch(() => {});
      }
    })
    .catch(() => {});
} else if ('serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () => {
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) => {
            for (const key of keys) {
              if (/^nissy-glow-(shell|assets)-v[1234]$/.test(key)) {
                caches.delete(key).catch(() => {});
              }
            }
          })
          .catch(() => {});
      }
      navigator.serviceWorker
        .register('/sw.js', {scope: '/', updateViaCache: 'none'})
        .then((reg) => {
          reg.update().catch(() => {});
          let lastUpdateCheck = Date.now();
          const checkForUpdatesQuietly = () => {
            if (document.visibilityState !== 'visible') return;
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
            const now = Date.now();
            if (now - lastUpdateCheck < 15 * 60 * 1000) return;
            lastUpdateCheck = now;
            reg.update().catch(() => {});
          };
          document.addEventListener('visibilitychange', checkForUpdatesQuietly);
          window.addEventListener('pageshow', checkForUpdatesQuietly);
        })
        .catch(() => {});
    },
    {once: true}
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
