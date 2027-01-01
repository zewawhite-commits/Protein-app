/** Phone alerts while the app is closed: switched on per phone, for messages, comments, likes and followers. */
import { aiHeaders } from './premium';

const has = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApple = () => /iphone|ipad/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const installed = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

async function post(body: unknown): Promise<boolean> {
  const res = await fetch('/api/account', { method: 'POST', headers: await aiHeaders(), body: JSON.stringify(body), keepalive: true });
  return res.ok;
}
const current = async () => (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null;

export type AlertState = { state: 'hidden' } | { state: 'install' } | { state: 'blocked' } | { state: 'off' | 'on'; key: string };
export async function alertState(): Promise<AlertState> {
  const res = await fetch('/api/account?alerts=1').catch(() => null);
  const key = res?.ok && res.headers.get('content-type')?.includes('json') ? ((await res.json()) as { key?: string | null }).key : null;
  if (!key) return { state: 'hidden' };
  // iPhones only allow this for an app added to the Home Screen.
  if (!has()) return { state: isApple() && !installed() ? 'install' : 'hidden' };
  if (Notification.permission === 'denied') return { state: 'blocked' };
  return { state: Notification.permission === 'granted' && (await current()) ? 'on' : 'off', key };
}

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export async function alertsOn(key: string): Promise<'on' | 'blocked' | 'failed'> {
  if ((await Notification.requestPermission()) !== 'granted') return 'blocked';
  try {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, no) => { setTimeout(() => no(new Error('slow')), 8000); })]);
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    if (await post({ on: sub.toJSON() })) return 'on';
    await sub.unsubscribe();
  } catch { /* told below */ }
  return 'failed';
}
/** Also on sign out, so the next person on this phone never sees someone else's alerts. */
export async function alertsOff(): Promise<void> {
  if (!has()) return;
  const sub = await current().catch(() => null);
  if (!sub) return;
  await Promise.allSettled([post({ off: sub.endpoint }), sub.unsubscribe()]);
}

/** After sending something to someone: ask the server to alert them. Never holds up or fails the sending. */
export function tellThem(): void { void post({ sent: true }).catch(() => undefined); }
/** Something was just posted: have its photos and words looked at. Never holds up the posting; the daily run catches what this misses. */
export function haveChecked(id: string): void { void post({ post: id }).catch(() => undefined); }
