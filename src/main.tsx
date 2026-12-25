import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { registerServiceWorker } from './lib/pwa';
import './index.css';

// LINE に外のブラウザで開いてもらうための印は、役目が済んだら消す
if (window.location.search.includes('openExternalBrowser')) {
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.hash);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

if (import.meta.env.PROD) {
  window.addEventListener('load', () => {
    registerServiceWorker().catch((error: unknown) => console.error('Service Worker を登録できませんでした', error));
  });
}
