/**
 * Premium (Paystack subscription) — browser side. The server issues a signed pass that
 * the app stores and sends with Premium requests; it is renewed by asking the server,
 * which checks Paystack. Payments only exist when the app is deployed with its api/
 * functions (e.g. Vercel) and Paystack is configured; otherwise everything stays free.
 */
import { useStore } from '@/store/useStore';
import { accessToken } from './account';

export type Tier = 'plus' | 'pro';
export type PlanId = `${Tier}_${'monthly' | 'yearly'}`;
export interface PremiumPass { token: string; exp: number; email: string; plan: string; tier?: Tier; scanLimit?: number }
export interface PlanInfo { id: PlanId; tier: Tier; name: string; amount: number; currency: string; interval: string; scans: number }

async function call<T>(path: string, init?: { body?: unknown; token?: string }): Promise<T> {
  const res = await fetch(`/api/premium/${path}`, {
    method: init?.body !== undefined || init?.token ? 'POST' : 'GET',
    // token is a Premium pass or a Supabase access token, depending on the endpoint
    headers: { 'content-type': 'application/json', ...(init?.token && { authorization: `Bearer ${init.token}` }) },
    body: init?.body !== undefined ? JSON.stringify(init.body) : init?.token ? '{}' : undefined,
  });
  const isJson = res.headers.get('content-type')?.includes('application/json');
  if (!isJson) throw new PaymentsUnavailableError();
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}

export class PaymentsUnavailableError extends Error {
  constructor() {
    super('Payments are not available on this version of the app.');
  }
}

/** Plans with live prices, or null when payments aren't set up on this deployment. */
export async function fetchPlans(): Promise<{ plans: PlanInfo[]; accountRequired: boolean } | null> {
  try {
    const r = await call<{ enabled: boolean; plans: PlanInfo[]; accountRequired?: boolean }>('plans');
    return r.enabled && r.plans.length ? { plans: r.plans, accountRequired: !!r.accountRequired } : null;
  } catch {
    return null;
  }
}

export async function startCheckout(email: string, plan: PlanId): Promise<void> {
  const { url } = await call<{ url: string }>('checkout', { body: { email, plan }, token: await accessToken() });
  // Payment pages refuse to open inside the phone frame on computers, so leave it for the whole tab.
  try { (window.top ?? window).location.assign(url); } catch { window.location.assign(url); }
}

/** Restore Premium for the signed-in account (no receipt needed). */
export async function restoreForAccount(): Promise<PremiumPass> {
  const token = await accessToken();
  if (!token) throw new Error('Sign in first.');
  const pass = await call<PremiumPass>('activate', { body: { account: true }, token });
  useStore.getState().setPremium(pass);
  return pass;
}

export async function activate(input: { reference: string; email?: string }): Promise<PremiumPass> {
  const pass = await call<PremiumPass>('activate', { body: input });
  useStore.getState().setPremium(pass);
  return pass;
}

export async function manageSubscription(): Promise<void> {
  const token = useStore.getState().premium?.token;
  if (!token) return;
  const { url } = await call<{ url: string }>('manage', { token });
  window.open(url, '_blank', 'noopener');
}

/** Cancels renewal in one tap. Plus stays on until the paid period ends. */
export async function cancelSubscription(): Promise<{ until: number }> {
  const token = useStore.getState().premium?.token;
  if (!token) throw new Error('No subscription on this device. Use Restore purchase first.');
  return call<{ until: number }>('cancel', { token });
}

export const isPremiumActive = (p: PremiumPass | null | undefined) => !!p && p.exp > Date.now();

/**
 * Renew the pass when it has expired or is about to (subscriptions renew monthly/yearly).
 * Drops it if Paystack says the subscription ended. Network errors leave it untouched.
 */
export async function refreshPremium(force = false): Promise<void> {
  const { premium, setPremium } = useStore.getState();
  if (!premium) return;
  if (!force && premium.exp - Date.now() > 24 * 3600_000) return;
  try {
    const pass = await call<PremiumPass>('activate', { body: { token: premium.token } });
    setPremium(pass);
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 401 || status === 402) setPremium(null);
  }
}

/** Prices shown in the app (always US dollars), by plan id. */
/** Text for a planned price: "$8.99" / "per month", or "$44.99" / "per year · $3.75 a month" with the saving. */
export function plannedPrice(tier: Tier, billing: 'monthly' | 'yearly'): { price: string; sub: string; save: number } {
  const m = USD_PRICES[`${tier}_monthly`], y = USD_PRICES[`${tier}_yearly`];
  if (billing === 'monthly') return { price: `$${m.toFixed(2)}`, sub: `per month · or $${y.toFixed(2)} a year (save ${Math.round((1 - y / (m * 12)) * 100)}%)`, save: 0 };
  return { price: `$${y.toFixed(2)}`, sub: `per year instead of $${(m * 12).toFixed(2)} · about $${(y / 12).toFixed(2)} a month`, save: Math.round((1 - y / (m * 12)) * 100) };
}

import { USD_PRICES } from './prices';
export { USD_PRICES };

/** Price as shown to people: the dollar price for known plans, otherwise the provider's own. */
export function displayPrice(p: PlanInfo): string {
  // A dollar plan shows exactly what Paystack will charge; other currencies show the dollar price with a note.
  if (p.currency === 'USD') return `$${p.amount.toFixed(2)}`;
  const usd = USD_PRICES[p.id];
  return usd != null ? `$${usd.toFixed(2)}` : formatPrice(p);
}

/** True when checkout will be in a different currency than the dollar price shown. */
export const chargedInOtherCurrency = (p?: PlanInfo) => !!p && USD_PRICES[p.id] != null && p.currency !== 'USD';

export function formatPrice(p: PlanInfo): string {
  try {
    const whole = Number.isInteger(p.amount);
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(p.amount);
  } catch {
    return `${p.currency} ${p.amount.toLocaleString()}`;
  }
}

export const intervalLabel = (i: string) => ({ monthly: 'month', annually: 'year', quarterly: 'quarter', weekly: 'week', biannually: '6 months', daily: 'day' })[i] ?? i;

/** Headers for AI requests: who you are (account) and your plan (pass), if any. */
/** A random id for this phone/browser (no personal data): helps spot one account shared by many devices. */
function deviceId(): string {
  try {
    let id = localStorage.getItem('nutivili-device');
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('nutivili-device', id); }
    return id;
  } catch { return 'unknown'; }
}

export async function aiHeaders(): Promise<Record<string, string>> {
  const { requireOnline } = await import('./online');
  requireOnline();
  const { accessToken } = await import('./account');
  const token = useStore.getState().premium?.token;
  const user = await accessToken();
  return { 'content-type': 'application/json', 'x-device-id': deviceId(), ...(token && { authorization: `Bearer ${token}` }), ...(user && { 'x-user-token': user }) };
}

export interface Usage { tier: 'free' | 'plus' | 'pro'; admin: boolean; perks?: { proUntil: number; freePro: boolean; trialUsed: boolean; referrals: number; maxReferrals: number; referralDays: number; code: string }; features: Record<'scan' | 'coach' | 'workout' | 'recipe' | 'plan' | 'ideas', { used: number; limit: number | null }>; credits?: { total: number; used: number; left: number; resetsAt: number; costs: Record<string, number>; scansPerDay: number; scansToday: number; monthlyCaps?: Record<string, number> } }

/** This month's AI usage for the signed-in user, or null. */
export async function fetchUsage(): Promise<Usage | null> {
  try {
    const res = await fetch('/api/usage', { headers: await aiHeaders() });
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return null;
    return (await res.json()) as Usage;
  } catch {
    return null;
  }
}

export interface Billing {
  status: string;
  plan: string | null;
  interval: string | null;
  amount: number;
  currency: string;
  nextPayment: string | null;
  card: { brand: string; last4: string; expMonth: string; expYear: string } | null;
}

/** Subscription and card on file (from Paystack), or null if unavailable. */
export async function fetchBilling(): Promise<Billing | null> {
  const token = useStore.getState().premium?.token;
  if (!token) return null;
  try {
    return await call<Billing>('billing', { token });
  } catch {
    return null;
  }
}
