import { captureInstallPrompt } from './lib/install';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import App from './App';
import { SafePage } from './components/SafePage';
import { loadFoodDb } from './lib/foods';
import { installErrorReporting } from './lib/errors';
import { registerSW } from 'virtual:pwa-register';
import { installTapFlash } from './lib/tapFlash';
import { moveSavedRecipes } from './lib/savedMove';

installErrorReporting();
moveSavedRecipes();
installTapFlash();
captureInstallPrompt();

// Updates: a new version is downloaded in the background and switched on (with a reload) when
// that can't lose anything: right after launch (nothing typed yet), or while the app is in the
// background. Otherwise a small "Update" banner lets the person switch now. Never during sign-up or
// onboarding, where a reload would wipe what they were doing.
const setupDone = () => {
  try { return !!JSON.parse(localStorage.getItem('protein-app') ?? '{}').state?.profile; } catch { return false; }
};
const safeToReload = () => setupDone() && !/^\/(onboarding|signin|welcome)/.test(location.pathname);
const launchedAt = Date.now();
let waiting = false;
let registration: ServiceWorkerRegistration | undefined;
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    waiting = true;
    // Found within a few seconds of opening the app: switch straight away, before anything is typed.
    if (Date.now() - launchedAt < 8000 && safeToReload()) void updateSW(true);
    else window.dispatchEvent(new Event('nutivili-update'));
  },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    registration = reg;
    const check = () => { if (navigator.onLine) void reg.update().catch(() => undefined); };
    setInterval(check, 30 * 60_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
      else if (waiting && safeToReload()) void updateSW(true);
    });
  },
});
/** Used by the Update banner and "Check for updates" under Profile. */
(window as unknown as { nutiviliUpdate: { apply: () => void; check: () => Promise<boolean> } }).nutiviliUpdate = {
  apply: () => { if (waiting) void updateSW(true); else location.reload(); },
  check: async () => {
    if (!registration) return false;
    await registration.update().catch(() => undefined);
    await new Promise((r) => setTimeout(r, 1500));
    return waiting || !!registration.waiting;
  },
};

// Start fetching the food database immediately so search is instant.
void loadFoodDb().catch(() => {});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <SafePage><App /></SafePage>
    </BrowserRouter>
  </React.StrictMode>,
);
