/**
 * Phone alerts while the app is closed (Web Push).
 *
 * The database already decides who hears about what (blocks, mutes and each person's own choices), by writing a row
 * in `notifications`. After someone sends a message, comments, likes or follows, their app asks this to pass on
 * the notices that person just caused. Each is claimed first, so it goes out once. What a message says is never
 * included: alerts show on a locked phone.
 */
import { inQuiet, isOff } from '../../src/lib/alertKinds.js';
import { createECDH, hkdfSync } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import webpush from 'web-push';
import { supabaseServiceKey } from './accounts.js';

const CONTACT = 'https://nutiviliai.vercel.app';
const MAX_PHONES = 5;
/** Only the browsers' own push services: the address comes from the person's browser, and the server calls it. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

/** The app's signing keys, worked out from the server's own secret, so there is no extra key to set up. */
export function pushKeys(secret = supabaseServiceKey()): { publicKey: string; privateKey: string } | null {
  if (!secret) return null;
  const d = Buffer.from(hkdfSync('sha256', secret, 'nutivili', 'web-push-signing-v1', 32));
  const ec = createECDH('prime256v1'); ec.setPrivateKey(d);
  return { publicKey: ec.getPublicKey('base64url'), privateKey: d.toString('base64url') };
}

export interface Phone { endpoint: string; p256dh: string; auth: string }
/** A browser's push address, checked. Null when it isn't one. */
export function cleanPhone(raw: unknown): Phone | null {
  const r = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const { endpoint } = r ?? {}, { p256dh, auth } = r?.keys ?? {};
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  if (!/^[\w-]{80,100}={0,2}$/.test(p256dh) || !/^[\w-]{16,40}={0,2}$/.test(auth)) return null;
  try { const u = new URL(endpoint); if (u.protocol !== 'https:' || u.port || !PUSH_HOSTS.test(u.hostname)) return null; } catch { return null; }
  return { endpoint, p256dh, auth };
}

interface NoticeRow { id: number; user_id: string; kind: string; ref: string | null }
export function wording(kind: string, who: string, actor: string, ref: string | null): { title: string; link: string } | null {
  const post = ref?.split('#')[0];
  switch (kind) {
    case 'message': return { title: `${who} sent you a message`, link: `/messages?with=${actor}` };
    case 'request': return { title: `${who} wants to message you`, link: '/messages?tab=requests' };
    case 'request_accepted': return { title: `${who} accepted your message request`, link: `/messages?with=${actor}` };
    case 'follow': return { title: `${who} started following you`, link: `/u/${actor}` };
    case 'follow_request': return { title: `${who} asked to follow you`, link: '/people' };
    case 'follow_accepted': return { title: `${who} accepted your follow request`, link: `/u/${actor}` };
    case 'comment': return { title: `${who} commented on your post`, link: post ? `/post/${post}` : '/feed' };
    case 'reply': return { title: `${who} replied to your comment`, link: post ? `/post/${post}` : '/feed' };
    case 'like': return { title: `${who} liked what you shared`, link: post ? `/post/${post}` : '/feed' };
    default: return null;
  }
}

/** Is the database ready for phone alerts? */
export const alertsReady = async (db: SupabaseClient): Promise<boolean> => !(await db.from('push_subscriptions').select('endpoint').limit(1)).error;

export async function addPhone(db: SupabaseClient, userId: string, p: Phone): Promise<string | null> {
  // The same browser signed in to another account now belongs to that one.
  const { error } = await db.from('push_subscriptions').upsert({ ...p, user_id: userId, created_at: new Date().toISOString() });
  if (error) return error.message;
  const { data } = await db.from('push_subscriptions').select('endpoint').eq('user_id', userId).order('created_at', { ascending: false });
  const old = (data ?? []).slice(MAX_PHONES).map((x) => x.endpoint as string);
  if (old.length) await db.from('push_subscriptions').delete().in('endpoint', old);
  return null;
}
export const removePhone = (db: SupabaseClient, userId: string, endpoint: string) => db.from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', endpoint);

type Send = (p: Phone, body: string) => Promise<void>;
const send: Send = async (p, body) => {
  const keys = pushKeys()!;
  await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, body, { vapidDetails: { subject: CONTACT, ...keys }, TTL: 86_400, timeout: 5000 });
};

/** One alert to each of these phones. */
export const ring = (phones: Phone[], say: { title: string; link: string; tag: string }, deliver: Send = send) => Promise.allSettled(phones.map((p) => deliver(p, JSON.stringify(say))));

/** Pass on the notices this person caused in the last two minutes. Returns how many alerts went out. */
export async function passOn(db: SupabaseClient, actor: string, deliver: Send = send, now = Date.now()): Promise<number> {
  const { data: rows } = await db.from('notifications').update({ pushed_at: new Date(now).toISOString() })
    .eq('actor', actor).is('pushed_at', null).is('read_at', null).gt('created_at', new Date(now - 120_000).toISOString()).select('id, user_id, kind, ref');
  const list = (rows ?? []) as NoticeRow[];
  if (!list.length) return 0;
  const ids = [...new Set(list.map((r) => r.user_id))];
  const [{ data: phones }, { data: me }, { data: prefs }] = await Promise.all([
    db.from('push_subscriptions').select('endpoint, p256dh, auth, user_id').in('user_id', ids),
    db.from('profiles_public').select('display_name').eq('user_id', actor).maybeSingle(),
    // The kinds each person switched off in the app (part of their saved settings).
    db.from('user_data').select('user_id, off:data->settings->reminders->socialOff, quiet:data->settings->reminders->quiet').in('user_id', ids),
  ]);
  const asleep = new Set(((prefs ?? []) as { user_id: string; quiet?: unknown }[]).filter((x) => inQuiet(x.quiet, now)).map((x) => x.user_id));
  const off = new Map(((prefs ?? []) as { user_id: string; off?: unknown }[]).map((x) => [x.user_id, x.off]));
  const who = String((me as { display_name?: string } | null)?.display_name || 'Someone').slice(0, 40);
  const jobs = list.flatMap((r) => {
    if (asleep.has(r.user_id) || isOff(r.kind, off.get(r.user_id))) return [];
    const w = wording(r.kind, who, actor, r.ref);
    return w ? ((phones ?? []) as (Phone & { user_id: string })[]).filter((p) => p.user_id === r.user_id).map((p) => ({ p, body: JSON.stringify({ ...w, tag: `${r.kind}-${actor}` }) })) : [];
  }).slice(0, 50);
  const done = await Promise.allSettled(jobs.map((j) => deliver(j.p, j.body)));
  // A phone that switched alerts off or removed the app: forget its address.
  const gone = done.flatMap((d, i) => (d.status === 'rejected' && [404, 410].includes((d.reason as { statusCode?: number })?.statusCode ?? 0) ? [jobs[i].p.endpoint] : []));
  if (gone.length) await db.from('push_subscriptions').delete().in('endpoint', gone);
  return done.filter((d) => d.status === 'fulfilled').length;
}
