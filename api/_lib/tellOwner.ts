/**
 * Tells the owner when something breaks: a phone alert (if they switched phone alerts on), at most one an hour per kind.
 * Only fixed wording is sent, never text from the error, so nobody can write to the owner's phone through it.
 */
import { admin, useScan } from './accounts.js';
import { ring, type Phone } from './alerts.js';

const SAY = {
  app: 'The app hit an error on someone’s phone',
  ai: 'Coach, scans or plans aren’t answering',
  foods: 'Food search can’t reach the food database',
  accounts: 'Accounts aren’t answering properly',
  posts: 'A post needs your eye. It’s on your Owner page',
  backup: 'Today’s copy of the database didn’t save',
  aiAccount: 'The AI account refused a request. Check its credit and key',
} as const;
export type Trouble = keyof typeof SAY;

/** An AI failure worth waking someone for. Busy moments (429, 529) pass by themselves; a refused key or empty credit doesn't. */
export function aiTrouble(e: unknown): Trouble | null {
  const { status, message = '' } = (e ?? {}) as { status?: number; message?: string };
  if (status === 401 || status === 403 || /credit balance|billing/i.test(message)) return 'aiAccount';
  if (status === 429 || status === 529) return null;
  return 'ai';
}

let owners: { ids: string[]; at: number } | null = null;
export async function ownerIds(): Promise<string[]> {
  const mails = (process.env.ADMIN_EMAILS ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean), db = admin();
  if (!mails.length || !db) return [];
  if (owners && Date.now() - owners.at < 3600e3) return owners.ids;
  const ids: string[] = [];
  for (let page = 1; page <= 20 && ids.length < mails.length; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    for (const u of data?.users ?? []) if (u.email && mails.includes(u.email.toLowerCase())) ids.push(u.id);
    if ((data?.users.length ?? 0) < 1000) break;
  }
  owners = { ids, at: Date.now() };
  return ids;
}

/** True once an hour for each kind: the first time it happens, or the nth when one slip is no news. */
export async function firstThisHour(kind: string, now = new Date(), count = useScan, nth = 1): Promise<boolean> {
  return (await count(`alert:${kind}:${now.toISOString().slice(0, 13)}`, nth)) === 0;
}
/** The food database can be slow to wake now and then. Five failures in an hour is trouble. */
const NTH: Partial<Record<Trouble, number>> = { foods: 5 };

/** Never holds a person's request up for more than 3 seconds. */
export const tellOwner = (kind: Trouble): Promise<void> => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([tell(kind), new Promise<void>((done) => { t = setTimeout(done, 3000); })]).finally(() => clearTimeout(t));
};
async function tell(kind: Trouble): Promise<void> {
  try {
    const db = admin();
    if (!db || !(await firstThisHour(kind, new Date(), useScan, NTH[kind]))) return;
    const ids = await ownerIds();
    if (!ids.length) return;
    const { data } = await db.from('push_subscriptions').select('endpoint, p256dh, auth').in('user_id', ids).limit(10);
    await ring((data ?? []) as Phone[], { title: SAY[kind], link: '/owner', tag: `owner-${kind}` });
  } catch { /* an alert about trouble must never cause more */ }
}
