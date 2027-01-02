/**
 * A copy of the database and of people's pictures every day, kept for 14 days in a private folder only the server can open.
 * It protects against mistakes (something deleted or overwritten). Putting it back: scripts/restore-backup.mjs.
 */
import { gzipSync } from 'node:zlib';
import type { SupabaseClient } from '@supabase/supabase-js';

export const BUCKET = 'backups', KEEP_DAYS = 14;
/** Parents before children, so a copy can be put back in this order. Counters, caches and "who is online" are left out. */
export const TABLES = ['groups', 'group_members', 'profiles_public', 'username_history', 'privacy_settings', 'profile_activity', 'user_data', 'posts', 'comments', 'comment_likes', 'reactions', 'follows', 'follow_requests', 'blocks', 'restricts',
  'direct_messages', 'dm_reactions', 'dm_accepts', 'dm_archived', 'dm_cleared', 'dm_hidden', 'dm_muted', 'dm_requests', 'dm_seen', 'messages', 'notifications', 'push_subscriptions', 'reports', 'message_reports', 'banned_phrases',
  'wellness_articles', 'food_photos', 'recognition_feedback', 'scan_usage', 'ai_usage', 'ai_credits', 'ai_config', 'app_config'];
/** Left out on purpose, so a new table can't be forgotten by accident (see the test). */
export const NOT_COPIED = ['external_foods', 'food_search_cache', 'ai_alerts', 'ai_cache', 'ai_errors', 'ai_rate', 'presence'];
const PAGE = 1000;

export async function backUp(db: SupabaseClient, now = new Date()): Promise<{ file: string; rows: number }> {
  const tables: Record<string, unknown[]> = {};
  let rows = 0;
  for (const t of TABLES) {
    const all: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db.from(t).select('*').range(from, from + PAGE - 1);
      if (error) throw new Error(`${t}: ${error.message}`);
      all.push(...(data ?? []));
      if ((data?.length ?? 0) < PAGE) break;
    }
    tables[t] = all; rows += all.length;
  }
  // Who has an account, so people can be matched to their records again.
  const people: unknown[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`accounts: ${error.message}`);
    people.push(...data.users.map((u) => ({ id: u.id, email: u.email, created_at: u.created_at, user_metadata: u.user_metadata })));
    if (data.users.length < 1000) break;
  }
  const file = `${now.toISOString().slice(0, 10)}.json.gz`, body = gzipSync(JSON.stringify({ at: now.toISOString(), people, tables }));
  const put = () => db.storage.from(BUCKET).upload(file, body, { contentType: 'application/gzip', upsert: true });
  let { error } = await put();
  if (error && /not found/i.test(error.message)) { await db.storage.createBucket(BUCKET, { public: false }); ({ error } = await put()); }
  if (error) throw new Error(`saving: ${error.message}`);
  const { data: list } = await db.storage.from(BUCKET).list('', { limit: 200 });
  const oldest = new Date(now.getTime() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  const old = (list ?? []).map((f) => f.name).filter((n) => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(n) && n.slice(0, 10) < oldest);
  if (old.length) await db.storage.from(BUCKET).remove(old);
  return { file, rows };
}

/** The folders people's own pictures and files are in. Copies go to backups/photos/<folder>/<same path>. */
export const PHOTO_BUCKETS = ['avatars', 'post-photos', 'dm-files'];
const GONE = 'photos-gone.json';
/** Every file in a folder and the folders inside it. An error stops the run: a half-read list must never lead to deleting. */
async function everyFile(db: SupabaseClient, bucket: string, at = ''): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db.storage.from(bucket).list(at, { limit: PAGE, offset });
    if (error) throw new Error(`${bucket}: ${error.message}`);
    for (const f of data ?? []) { const path = at ? `${at}/${f.name}` : f.name; if (f.id) out.push(path); else out.push(...(await everyFile(db, bucket, path))); }
    if ((data?.length ?? 0) < PAGE) return out;
  }
}
/**
 * Copies pictures and files that have no copy yet (the rest wait for the next day when there are very many).
 * A copy whose original was deleted stays 14 days, like the database copy, and is then deleted too.
 */
export async function backUpPhotos(db: SupabaseClient, now = new Date(), ms = 25_000): Promise<{ copied: number; waiting: number; removed: number }> {
  const until = Date.now() + ms, day = now.toISOString().slice(0, 10), oldest = new Date(now.getTime() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  const kept = new Set(await everyFile(db, BUCKET, 'photos')), live = new Set<string>(), todo: [string, string][] = [];
  for (const b of PHOTO_BUCKETS) for (const p of await everyFile(db, b)) { live.add(`photos/${b}/${p}`); if (!kept.has(`photos/${b}/${p}`)) todo.push([b, p]); }
  let copied = 0, failed = '';
  while (todo.length && Date.now() < until && !failed) {
    await Promise.all(todo.splice(0, 8).map(async ([b, p]) => {
      const { error } = await db.storage.from(b).copy(p, `photos/${b}/${p}`, { destinationBucket: BUCKET });
      // Deleted by its owner a moment ago, or copied by another run.
      if (!error || /exist|duplicate/i.test(error.message)) copied++; else if (!/not.?found/i.test(error.message)) failed = `${b}: ${error.message}`;
    }));
  }
  // The day each original was first seen to be missing.
  const note = await db.storage.from(BUCKET).download(GONE), before = note.data ? (JSON.parse(await note.data.text()) as Record<string, string>) : {};
  const gone: Record<string, string> = {}, drop: string[] = [];
  for (const p of kept) if (!live.has(p)) { const since = before[p] ?? day; if (since < oldest) drop.push(p); else gone[p] = since; }
  for (let i = 0; i < drop.length; i += 500) { const { error } = await db.storage.from(BUCKET).remove(drop.slice(i, i + 500)); if (error) throw new Error(`old pictures: ${error.message}`); }
  const { error } = await db.storage.from(BUCKET).upload(GONE, JSON.stringify(gone), { contentType: 'application/json', upsert: true });
  if (error) throw new Error(`saving the list: ${error.message}`);
  if (failed) throw new Error(failed);
  return { copied, waiting: todo.length, removed: drop.length };
}
