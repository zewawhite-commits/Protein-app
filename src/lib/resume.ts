/**
 * Coming back to the app carries on where the person was. Phones often close a web app that's in
 * the background; on reopening it starts at Home, so we go back to the last screen if it was
 * open in the last few hours. Sign-in itself is kept on the device (Supabase saves the session),
 * so nobody is asked to log in again.
 */
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const KEY = 'nutivili-last-screen';
const KEEP = 6 * 3600_000;
const SKIP = /^\/(r|premium\/success)?$/;
const installed = () => { try { return window.matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone; } catch { return false; } };

export function ResumeRoute() {
  const loc = useLocation();
  const nav = useNavigate();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      // Only on a fresh launch (the phone closed the app). A reload or a link inside the same visit stays put.
      let fresh = true;
      try { fresh = !sessionStorage.getItem('nutivili-visit'); sessionStorage.setItem('nutivili-visit', '1'); } catch { /* storage blocked */ }
      // Only the installed app carries on where it was; a browser tab opens where the link points.
      if (fresh && installed()) try {
        const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { path: string; at: number } | null;
        const launchedAtHome = loc.pathname === '/' && !loc.search;
        if (saved && launchedAtHome && Date.now() - saved.at < KEEP && !SKIP.test(saved.path.split('?')[0])) { nav(saved.path, { replace: true }); return; }
      } catch { /* storage blocked */ }
    }
    try { localStorage.setItem(KEY, JSON.stringify({ path: loc.pathname + loc.search, at: Date.now() })); sessionStorage.setItem('nutivili-in-app', '1'); } catch { /* storage blocked */ }
  }, [loc.pathname, loc.search]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
