/**
 * A copy of the database every day, kept for 14 days in a private folder only the server can open.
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
