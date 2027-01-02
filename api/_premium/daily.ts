/**
 * GET /api/premium/daily: once a day (vercel.json → crons), copies the database and people's pictures, and looks at posts that were missed.
 * Anyone can open this address, so it says nothing about the result and does nothing after the day's work is done.
 */
import { admin } from '../_lib/accounts.js';
import { backUp, backUpPhotos } from '../_lib/backup.js';
import { hit } from '../_lib/metering.js';
import { checkMissed } from '../_lib/postCheck.js';
import { json } from '../_lib/premium.js';
import { tellOwner } from '../_lib/tellOwner.js';

/** A failed copy is tried again, up to three times in a day. */
export async function GET(): Promise<Response> {
  const db = admin(), day = new Date().toISOString().slice(0, 10);
  if (!db) return json({ ok: false }, 503);
  const done = await db.from('ai_rate').select('key').eq('key', `daily-done:${day}`).maybeSingle();
  const tries = done.data ? 99 : await hit(`daily:${day}`, 26 * 3600);
  if (tries == null) return json({ ok: false }, 503);
  if (tries > 3) return json({ ok: true });
  try { await backUp(db); await backUpPhotos(db); await hit(`daily-done:${day}`, 26 * 3600); } catch (e) { console.error('[backup]', (e as Error)?.message ?? e); await tellOwner('backup'); }
  await checkMissed(db).catch((e) => console.error('[missed posts]', (e as Error)?.message ?? e));
  return json({ ok: true });
}
