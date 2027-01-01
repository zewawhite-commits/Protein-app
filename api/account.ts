/**
 * DELETE /api/account (x-user-token: Supabase access token)
 * Permanently deletes the signed-in account: the sign-in itself and everything linked
 * to it (log, posts, comments, messages, files, profile, usage counts).
 *
 * Phone alerts while the app is closed (_lib/alerts.ts):
 * GET /api/account?alerts=1 → { key } the app's public push key, or { key: null } while alerts aren't set up.
 * POST /api/account { on: subscription } | { off: endpoint } | { sent: true } (pass on the notices I just caused)
 * | { post: id } (I just posted this: have it looked at, _lib/postCheck.ts).
 */
import { tellOwner } from './_lib/tellOwner.js';
import { addPhone, alertsReady, cleanPhone, passOn, pushKeys, removePhone } from './_lib/alerts.js';
import { json } from './_lib/premium.js';
import { admin, userFromToken } from './_lib/accounts.js';
import { checkPost, POST_COLUMNS, type PostRow } from './_lib/postCheck.js';

export { OPTIONS } from './_lib/phoneApp.js';
export async function DELETE(request: Request): Promise<Response> {
  const db = admin();
  if (!db) return json({ error: 'Accounts aren’t set up on the server yet.' }, 503);
  const user = await userFromToken(request.headers.get('x-user-token'));
  if (!user) return json({ error: 'Sign in again to delete your account.' }, 401);
  try {
    // Usage counters are keyed by text, not a foreign key, so remove them by hand.
    await db.from('scan_usage').delete().like('subscriber', `%:${user.id}`);
    // Stored photos: avatars sit in a folder named after the user; post photos are listed on their posts.
    const { data: avatars } = await db.storage.from('avatars').list(user.id, { limit: 1000 });
    if (avatars?.length) await db.storage.from('avatars').remove(avatars.map((f) => `${user.id}/${f.name}`));
    const remove = async (bucket: string, paths: (string | null | undefined)[]) => { const list = [...new Set(paths.filter((x): x is string => !!x))]; for (let i = 0; i < list.length; i += 500) await db.storage.from(bucket).remove(list.slice(i, i + 500)); };
    const { data: posts } = await db.from('posts').select('*').eq('user_id', user.id).limit(10000);
    await remove('post-photos', (posts ?? []).flatMap((r) => [r.photo_path as string, ...((r.media ?? []) as { path?: string; thumb?: string }[]).flatMap((m) => [m.path, m.thumb])]));
    // Files in their chats, both sent and received: the messages go with the account.
    const { data: dms } = await db.from('direct_messages').select('attachment').or(`sender.eq.${user.id},recipient.eq.${user.id}`).not('attachment', 'is', null).limit(10000);
    await remove('dm-files', (dms ?? []).map((r) => (r.attachment as { path?: string } | null)?.path));
    // Everything else references auth.users with ON DELETE CASCADE.
    const { error } = await db.auth.admin.deleteUser(user.id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  } catch (e) {
    console.error('[account]', (e as Error)?.message ?? e);
    await tellOwner('accounts');
    return json({ error: (e as Error).message || 'Could not delete the account.' }, 500);
  }
}

export async function GET(): Promise<Response> {
  const db = admin();
  const ready = !!db && (await alertsReady(db).catch(() => false));
  return new Response(JSON.stringify({ key: ready ? pushKeys()?.publicKey ?? null : null }), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' } });
}

export async function POST(request: Request): Promise<Response> {
  const db = admin();
  if (!db) return json({ error: 'Accounts aren’t set up on the server yet.' }, 503);
  const user = await userFromToken(request.headers.get('x-user-token'));
  if (!user) return json({ error: 'Sign in first.', signIn: true }, 401);
  const body = (await request.json().catch(() => null)) as { on?: unknown; off?: unknown; sent?: unknown; post?: unknown } | null;
  try {
    if (body?.on) {
      const phone = cleanPhone(body.on);
      if (!phone) return json({ error: 'This browser’s alerts aren’t supported.' }, 400);
      const bad = await addPhone(db, user.id, phone);
      return bad ? json({ error: 'Couldn’t switch alerts on. Try again.' }, 500) : json({ ok: true });
    }
    if (typeof body?.off === 'string') { await removePhone(db, user.id, body.off.slice(0, 1000)); return json({ ok: true }); }
    if (body?.sent) return json({ ok: true, sent: await passOn(db, user.id) });
    // I just posted this: have its photos and words looked at.
    if (typeof body?.post === 'string' && /^[0-9a-f-]{36}$/i.test(body.post)) {
      const { data: p } = await db.from('posts').select(POST_COLUMNS).eq('id', body.post).eq('user_id', user.id).maybeSingle();
      if (p) await checkPost(db, p as PostRow);
      return json({ ok: true });
    }
    return json({ error: 'Nothing to do.' }, 400);
  } catch (e) {
    console.error('[alerts]', (e as Error)?.message ?? e);
    return json({ error: 'Couldn’t do that. Try again.' }, 500);
  }
}
