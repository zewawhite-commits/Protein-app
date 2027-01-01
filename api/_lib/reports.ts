/** Owner only: what people (and the automatic check) have reported, and what to do about it. */
import type { SupabaseClient } from '@supabase/supabase-js';

interface Row { id: number; target_type: string; target_id: string; target_user: string | null; category: string; details: string | null; created_at: string }
export interface Reported extends Row { who: string; words: string; pictures: string[]; gone: boolean }
type Media = { path?: string; thumb?: string; type?: string };
/** A photo in a chat and a photo on a post are both reported as "image", so look in both places. */
const TABLES: Record<string, ('posts' | 'comments' | 'direct_messages')[]> = { post: ['posts'], image: ['posts', 'direct_messages'], comment: ['comments'], message: ['direct_messages'] };
const UUID = /^[0-9a-f-]{36}$/i;
const filesOf = (r: Record<string, unknown>) => [...new Set([r.photo_path as string, ...((r.media ?? []) as Media[]).flatMap((m) => [m.path, m.thumb])].filter((x): x is string => !!x))];

async function find(db: SupabaseClient, r: Pick<Row, 'target_type' | 'target_id'>) {
  if (!UUID.test(r.target_id)) return null;
  for (const table of TABLES[r.target_type] ?? []) {
    const { data } = await db.from(table).select('*').eq('id', r.target_id).maybeSingle();
    if (data) return { table, row: data as Record<string, unknown> };
  }
  return null;
}

export async function openReports(db: SupabaseClient): Promise<Reported[]> {
  const { data } = await db.from('reports').select('id, target_type, target_id, target_user, category, details, created_at').eq('status', 'open').order('created_at').limit(50);
  const rows = (data ?? []) as Row[], ids = [...new Set(rows.map((r) => r.target_user).filter(Boolean))];
  const { data: people } = ids.length ? await db.from('profiles_public').select('user_id, display_name, username').in('user_id', ids) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.user_id as string, `${p.display_name ?? 'Someone'}${p.username ? ` (@${p.username})` : ''}`]));
  return Promise.all(rows.map(async (r) => {
    const it = r.target_type === 'user' ? null : await find(db, r), row = it?.row ?? {};
    const file = (row.attachment as { path?: string; type?: string } | null)?.path;
    const pics = it?.table === 'posts' ? [row.photo_path as string, ...((row.media ?? []) as Media[]).map((m) => (m.type === 'image' ? m.path : m.thumb))] : file && /\.(jpe?g|png|webp)$/i.test(file) ? [file] : [];
    const paths = [...new Set(pics.filter((x): x is string => !!x))].slice(0, 6);
    const { data: links } = paths.length ? await db.storage.from(it!.table === 'posts' ? 'post-photos' : 'dm-files').createSignedUrls(paths, 600) : { data: [] };
    return { ...r, who: name.get(r.target_user ?? '') ?? 'A deleted account', words: [row.title, row.caption, row.body].filter(Boolean).join('\n').slice(0, 1200), pictures: (links ?? []).flatMap((l) => (l.signedUrl ? [l.signedUrl] : [])), gone: r.target_type !== 'user' && !it };
  }));
}

/** keep = nothing wrong; remove = delete what was reported; suspend = the account can't sign in any more, and the item goes too. */
export async function settle(db: SupabaseClient, id: number, action: 'keep' | 'remove' | 'suspend', me: string): Promise<string | null> {
  const { data: r } = await db.from('reports').select('id, target_type, target_id, target_user').eq('id', id).maybeSingle();
  if (!r) return 'That report is gone.';
  if (action !== 'keep') {
    if (action === 'suspend') {
      if (!r.target_user) return 'That account is already gone.';
      if (r.target_user === me) return 'That’s your own account.';
      const { error } = await db.auth.admin.updateUserById(r.target_user as string, { ban_duration: '87600h' });
      if (error) return 'Couldn’t suspend that account. Try again.';
    }
    const it = await find(db, r as Row);
    if (it) {
      const { error } = await db.from(it.table).delete().eq('id', r.target_id);
      if (error) return 'Couldn’t remove it. Try again.';
      const file = (it.row.attachment as { path?: string } | null)?.path, files = it.table === 'posts' ? filesOf(it.row) : file ? [file] : [];
      if (files.length) await db.storage.from(it.table === 'posts' ? 'post-photos' : 'dm-files').remove(files);
    }
  }
  // Everyone who reported the same thing gets the same answer.
  const { error } = await db.from('reports').update({ status: action === 'keep' ? 'dismissed' : 'actioned' }).eq('target_id', r.target_id).eq('status', 'open');
  return error ? 'Couldn’t save that. Try again.' : null;
}
