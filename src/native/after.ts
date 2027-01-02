/** Runs once the app is on screen: the back button, links that open the app, reminders, steps and the status bar. */
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { SplashScreen } from '@capacitor/splash-screen';
import { finishSignIn } from '@/lib/account';
import { alertsAhead, MOST } from '@/lib/ahead';
import { addDays, todayKey } from '@/lib/dates';
import { syncHealth } from '@/lib/healthSync';
import { mealLabel } from '@/lib/meals';
import { ramadanOf } from '@/lib/ramadan';
import { planItems, routineItems } from '@/lib/planReminders';
import { screenFor, setOpener, signInReturn } from '@/lib/web';
import { useStore } from '@/store/useStore';
import { toast } from '@/components/fx';

/** Move to a screen without reloading: the router listens for this. */
function go(path: string) { window.history.pushState({}, '', path); window.dispatchEvent(new PopStateEvent('popstate', { state: {} })); }

async function opened(url: string) {
  const back = signInReturn(url);
  if (back) {
    void Browser.close().catch(() => undefined);
    const wrong = await finishSignIn(back);
    if (wrong) toast(wrong);
    return;
  }
  const screen = screenFor(url);
  if (screen) go(screen);
}

/** Hand the phone the next week of reminders, replacing the ones it had. */
async function schedule() {
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
  const st = useStore.getState(), r = st.settings.reminders, today = todayKey(), days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const routines = routineItems(days, st.settings.routineTimes, st.routineDays);
  const plans = r?.planOn ? planItems(days, { entries: st.entries, plans: st.scheduledWorkouts, exercises: st.exercises, workoutLogs: st.workoutLogs }, mealLabel, (m) => r[m as 'lunch']) : [];
  const list = st.profile ? alertsAhead(new Date(), days, r, { entries: st.entries, plans: [...plans, ...routines], workedOut: st.exercises.some((e) => e.date === today), weighed: st.weights.some((w) => w.date === today), ramadan: ramadanOf(st.settings.ramadan) }) : [];
  await LocalNotifications.cancel({ notifications: Array.from({ length: MOST }, (_, i) => ({ id: i + 1 })) }).catch(() => undefined);
  if (list.length) await LocalNotifications.schedule({ notifications: list.map((a, i) => ({ id: i + 1, title: a.title, body: a.body, isExactNotification: false, schedule: { at: a.at, allowWhileIdle: true }, extra: { link: a.link } })) });
}
let waiting: ReturnType<typeof setTimeout> | undefined, running: Promise<void> = Promise.resolve();
const soon = () => { clearTimeout(waiting); waiting = setTimeout(() => { running = running.then(schedule).catch(() => undefined); }, 1200); };

export function after() {
  setOpener((url) => Browser.open({ url }));

  const bars = () => void SystemBars.setStyle({ style: document.documentElement.dataset.theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined);
  bars();
  new MutationObserver(bars).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  void App.addListener('appUrlOpen', (e) => void opened(e.url));
  // The phone's back button: close what's on top, then go back a screen, then leave the app.
  if (Capacitor.getPlatform() === 'android') void App.addListener('backButton', ({ canGoBack }) => {
    const top = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].pop();
    if (top) {
      const close = top.querySelector<HTMLElement>('[aria-label="Close"], [aria-label^="Close"]');
      if (close) close.click(); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    } else if (canGoBack && location.pathname !== '/') window.history.back();
    else void App.minimizeApp();
  });
  void LocalNotifications.addListener('localNotificationActionPerformed', (e) => { const link = (e.notification.extra as { link?: string } | undefined)?.link; if (link?.startsWith('/')) go(link); });

  let was = useStore.getState();
  useStore.subscribe((s) => {
    if (s.settings.reminders !== was.settings.reminders || s.settings.routineTimes !== was.settings.routineTimes || s.routineDays !== was.routineDays || s.entries !== was.entries || s.scheduledWorkouts !== was.scheduledWorkouts || s.exercises !== was.exercises || s.weights !== was.weights || s.profile !== was.profile) soon();
    was = s;
  });
  const fresh = () => { soon(); void syncHealth().catch(() => undefined); };
  void App.addListener('resume', fresh);
  setTimeout(fresh, 1500);

  requestAnimationFrame(() => setTimeout(() => void SplashScreen.hide().catch(() => undefined), 120));
}
