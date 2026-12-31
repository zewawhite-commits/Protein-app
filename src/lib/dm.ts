/**
 * Direct messages, privacy and safety: everything here is also enforced by the database
 * (supabase/privacy-messaging.sql and social-v1.sql), so the app can't be used to get round a block or a setting.
 */
import { tellThem } from './phoneAlerts';
import { supabase } from './account';
import { conversations, myUserId, profilesFor, richPosts, type Conversation, type DirectMessage, type PublicProfile, type SharedRecipe } from './social';

export interface Attachment { path: string; name: string; type: string; size: number; seconds?: number }
export interface DM extends DirectMessage {
  reply_to?: string | null; edited_at?: string | null; delivered_at?: string | null;
  attachment?: Attachment | null; shared_post?: { post_id: string; title: string } | null;
  /** Only on this device, before the server confirms it. */
  pending?: 'sending' | 'failed';
}
export interface ChatSummary extends Conversation { archived: boolean; muted: boolean }
export type DmFrom = 'everyone' | 'following' | 'followers' | 'nobody';
/** Who may see something: everyone, my followers, or only me. */
export type Audience = 'everyone' | 'followers' | 'nobody';
export interface Privacy {
  dm_from: DmFrom; private_profile: boolean; show_follows: boolean; read_receipts: boolean; show_activity: boolean; notify: Record<string, boolean>;
  posts_to: Audience; progress_to: Audience; activity_to: Audience; show_online: boolean;
  /** Followers' messages go straight to Chats. Empty: yes when the profile is private (I approved them), no when it's public. */
  trust_followers: boolean | null;
}
export const DEFAULT_PRIVACY: Privacy = { dm_from: 'everyone', private_profile: false, show_follows: true, read_receipts: true, show_activity: true, notify: {}, posts_to: 'everyone', progress_to: 'everyone', activity_to: 'everyone', show_online: false, trust_followers: null };
export const REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🔥', '💪'] as const;
export const REPORT_CATEGORIES = [
  ['harassment', 'Harassment or bullying'], ['spam', 'Spam'], ['inappropriate', 'Inappropriate content'],
  ['fake', 'Fake account or impersonation'], ['unwanted_messages', 'Unwanted messages'], ['other', 'Other'],
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number][0];

/** What people can send. The longer list opens once the database update is in. */
const BASIC = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm', 'application/pdf', 'text/plain'];
const OFFICE = 'application/vnd.openxmlformats-officedocument.';
export const FILE_TYPES = [...BASIC, 'text/csv', 'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint', `${OFFICE}wordprocessingml.document`, `${OFFICE}spreadsheetml.sheet`, `${OFFICE}presentationml.presentation`,
  'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/aac', 'audio/x-m4a'];
export const DOC_TYPES = FILE_TYPES.filter((t) => !/^(image|video|audio)\//.test(t));
export const MAX_FILE = 50 * 1024 * 1024, MAX_AT_ONCE = 10;
export function checkFile(f: { type: string; size: number }, rich = true): string | null {
  const type = f.type.split(';')[0], max = rich ? MAX_FILE : 15 * 1024 * 1024;
  if (!(rich ? FILE_TYPES : BASIC).includes(type)) return 'That kind of file can’t be sent. Photos, videos, PDF, Word, Excel, PowerPoint and text files work.';
  if (f.size > max) return `That file is over ${max / 1024 / 1024} MB. Try a smaller one.`;
  if (f.size === 0) return 'That file is empty.';
  return null;
}

function db() {
  if (!supabase) throw new Error('Accounts aren’t set up on this server yet.');
  return supabase;
}
const hint = (e: { message: string } | null) => {
  if (!e) return;
  // The database's own explanations (limits, usernames, blocked words) are already in plain words.
  if (/^(Wait for them|You.ve messaged|You.re sending|You can send files)/.test(e.message)) throw new Error(e.message);
  if (/dm_cleared|dm_archived|dm_muted|dm_reactions|privacy_settings|restricts|notifications|reports|reply_to|attachment|does not exist|schema cache/.test(e.message)) throw new Error('This needs a quick database update: run supabase/social-v1.sql in Supabase.');
  if (/row-level security/.test(e.message)) throw new Error('You can’t message this person.');
  throw new Error(e.message);
};

export async function chats(): Promise<ChatSummary[]> {
  if (await richPosts()) {
    const { data, error } = await db().rpc('my_chats');
    hint(error);
    const rows = (data ?? []) as { other: string; last: DM; unread: number; request: boolean; archived: boolean; muted: boolean }[];
    const who = await profilesFor(rows.map((r) => r.other));
    void markDelivered(rows.map((r) => r.last));
    return rows.map((r) => ({ with: r.other, profile: who.get(r.other) ?? NOBODY, last: r.last, unread: Number(r.unread), request: r.request, archived: r.archived, muted: r.muted }));
  }
  const [list, arch, mute] = await Promise.all([
    conversations(),
    db().from('dm_archived').select('other').then((r) => new Set((r.data ?? []).map((x) => String(x.other)))),
    db().from('dm_muted').select('other').then((r) => new Set((r.data ?? []).map((x) => String(x.other)))),
  ]);
  return list.map((c) => ({ ...c, archived: arch.has(c.with), muted: mute.has(c.with) }));
}
/** Someone whose profile I can't open any more. */
const NOBODY: PublicProfile = { display_name: 'Member', avatar: '', streak: 0 };
/** Unread messages in Chats (requests, archived and muted chats don't count). */
export async function unreadCount(): Promise<number> {
  try { return (await chats()).filter((c) => !c.request && !c.archived && !c.muted).reduce((n, c) => n + c.unread, 0); } catch { return 0; }
}

async function markDelivered(msgs: DM[]) {
  const me = await myUserId(), ids = msgs.filter((m) => m.recipient === me && !m.delivered_at).map((m) => m.id);
  if (ids.length) await db().from('direct_messages').update({ delivered_at: new Date().toISOString() }).in('id', ids);
}

export type Reacts = Record<string, { user_id: string; emoji: string }[]>;
const FIRST = 60;
async function pair(other: string) {
  const me = await myUserId();
  if (!me) throw new Error('Sign in first.');
  return { me, both: `and(sender.eq.${me},recipient.eq.${other}),and(sender.eq.${other},recipient.eq.${me})` };
}
/** The newest messages; everything since a date; or one more page before a date. Oldest first. */
export async function loadThread(other: string, at: { since?: string; before?: string } = {}): Promise<{ msgs: DM[]; reactions: Reacts; more: boolean }> {
  const { me, both } = await pair(other), size = at.since ? 1000 : FIRST;
  let q = db().from('direct_messages').select('*').or(both);
  if (at.since) q = q.gte('created_at', at.since);
  if (at.before) q = q.lt('created_at', at.before);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(size);
  hint(error);
  const msgs = ((data ?? []) as DM[]).reverse(), more = msgs.length === size;
  // "Delivered" and "read" only count if the database allows them (not for requests, not with receipts off).
  const now = new Date().toISOString(), unread = msgs.filter((m) => m.recipient === me && !m.read_at).map((m) => m.id);
  void markDelivered(msgs);
  if (unread.length) void db().from('direct_messages').update({ read_at: now }).in('id', unread).then(() => undefined);
  const reactions: Reacts = {};
  if (msgs.length) {
    const r = await db().from('dm_reactions').select('message_id, user_id, emoji').in('message_id', msgs.slice(-300).map((m) => m.id));
    for (const x of (r.data ?? []) as { message_id: string; user_id: string; emoji: string }[]) (reactions[x.message_id] ??= []).push(x);
  }
  return { msgs, reactions, more };
}
/** Clears my own unread count. The other person can't see this. */
export async function markSeen(other: string) { if (await richPosts()) await db().from('dm_seen').upsert({ other, seen_at: new Date().toISOString() }); }

export interface ChatState { can: boolean; /** My messages go to their Chats, not their Requests. */ trusted: boolean; left: number; seen: string | null }
export async function chatState(other: string): Promise<ChatState> {
  const { data, error } = (await richPosts()) ? await db().rpc('chat_state', { other }) : { data: null, error: null };
  return !error && data ? data as ChatState : { can: true, trusted: true, left: 3, seen: null };
}

const like = (q: string) => q.trim().replace(/[%_,()\\]/g, ' ').trim().slice(0, 60);
/** Words inside one conversation, newest first. */
export async function searchChat(other: string, q: string): Promise<DM[]> {
  const term = like(q);
  if (term.length < 2) return [];
  const { data, error } = await db().from('direct_messages').select('*').or((await pair(other)).both).ilike('body', `%${term}%`).order('created_at', { ascending: false }).limit(60);
  hint(error);
  return (data ?? []) as DM[];
}
export type Shelf = 'photos' | 'videos' | 'files' | 'links';
export const SHELF_PAGE = 60;
/** Everything of one kind shared in a conversation, newest first. */
export async function sharedMedia(other: string, kind: Shelf, before?: string): Promise<DM[]> {
  let q = db().from('direct_messages').select('*').or((await pair(other)).both);
  if (kind === 'links') q = q.or('body.ilike.*http://*,body.ilike.*https://*,body.ilike.*www.*');
  else if (kind === 'files') q = q.not('attachment', 'is', null).not('attachment->>type', 'like', 'image/%').not('attachment->>type', 'like', 'video/%').not('attachment->>type', 'like', 'audio/%');
  else q = q.like('attachment->>type', kind === 'photos' ? 'image/%' : 'video/%');
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(SHELF_PAGE);
  hint(error);
  return (data ?? []) as DM[];
}
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
/** Splits a message into words and links. Only web addresses become links. */
export function linkParts(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(LINK)) {
    const raw = m[0].replace(/[.,!?;:)\]}’”]+$/, '');
    let href: string;
    try { href = new URL(/^www\./i.test(raw) ? `https://${raw}` : raw).href; } catch { continue; }
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    out.push({ text: raw, href }); at = m.index + raw.length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

export async function sendDM(to: string, m: { body?: string; reply_to?: string | null; recipe?: SharedRecipe | null; attachment?: Attachment | null; shared_post?: DM['shared_post'] }): Promise<DM> {
  const row = { recipient: to, body: m.body?.trim().slice(0, 2000) || null, reply_to: m.reply_to ?? null, recipe: m.recipe ?? null, attachment: m.attachment ?? null, shared_post: m.shared_post ?? null };
  const { data, error } = await db().from('direct_messages').insert(row).select('*').single();
  hint(error);
  tellThem();
  return data as DM;
}
export async function editDM(id: string, body: string) { const { error } = await db().from('direct_messages').update({ body: body.trim().slice(0, 2000) }).eq('id', id); hint(error); }
export async function deleteDM(m: DM) {
  const { error } = await db().from('direct_messages').delete().eq('id', m.id); hint(error);
  if (m.attachment?.path) void db().storage.from('dm-files').remove([m.attachment.path]);
}
/** Removes one message from my own copy. */
export async function hideDM(id: string) { const { error } = await db().from('dm_hidden').insert({ message_id: id }); hint(error); }
export async function reactDM(id: string, emoji: string | null) {
  const me = await myUserId();
  await db().from('dm_reactions').delete().eq('message_id', id).eq('user_id', me ?? '');
  if (emoji) { const { error } = await db().from('dm_reactions').insert({ message_id: id, emoji }); hint(error); }
}
/** Deletes the conversation for you only (the other person keeps their copy). */
export async function clearChat(other: string) { const { error } = await db().from('dm_cleared').upsert({ other, cleared_before: new Date().toISOString() }); hint(error); }
export async function setArchived(other: string, on: boolean) { const { error } = on ? await db().from('dm_archived').upsert({ other }) : await db().from('dm_archived').delete().eq('other', other); hint(error); }
export async function setMuted(other: string, on: boolean) { const { error } = on ? await db().from('dm_muted').upsert({ other }) : await db().from('dm_muted').delete().eq('other', other); hint(error); }
export async function declineRequest(other: string) { await clearChat(other); await setArchived(other, false); }

/** Uploads to the private dm-files bucket as <me>/<them>/<random>-<name>. */
export async function uploadDMFile(to: string, file: File): Promise<Attachment> {
  const bad = checkFile(file, await richPosts());
  if (bad) throw new Error(bad);
  const me = await myUserId();
  if (!me) throw new Error('Sign in first.');
  const safe = file.name.replace(/[^\w.-]+/g, '_').slice(-60) || 'file';
  const path = `${me}/${to}/${crypto.randomUUID()}-${safe}`;
  const { error } = await db().storage.from('dm-files').upload(path, file, { contentType: file.type.split(';')[0], upsert: false });
  hint(error);
  return { path, name: file.name.slice(0, 120), type: file.type.split(';')[0], size: file.size };
}
const urlCache = new Map<string, { url: string; until: number }>();
/** A short-lived link to open a file, only for the two people in the chat. */
export async function fileUrl(path: string): Promise<string | null> {
  const c = urlCache.get(path);
  if (c && c.until > Date.now()) return c.url;
  const { data } = await db().storage.from('dm-files').createSignedUrl(path, 600);
  if (data?.signedUrl) urlCache.set(path, { url: data.signedUrl, until: Date.now() + 540_000 });
  return data?.signedUrl ?? null;
}

async function fileBlob(a: Attachment): Promise<Blob> {
  const url = await fileUrl(a.path), r = url ? await fetch(url) : null;
  if (!r?.ok) throw new Error('That file isn’t available any more.');
  return r.blob();
}
export async function saveFile(a: Attachment) {
  const url = URL.createObjectURL(await fileBlob(a)), el = document.createElement('a');
  el.href = url; el.download = a.name; el.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
/** Sends a file on to another chat, as a copy: each chat's files stay private to its two people. */
export async function forwardFile(a: Attachment, to: string) {
  await sendDM(to, { attachment: await uploadDMFile(to, new File([await fileBlob(a)], a.name, { type: a.type })) });
}

/** Live updates for one chat (and the inbox). Returns an unsubscribe function. */
export function watchMessages(cb: () => void): () => void {
  if (!supabase) return () => undefined;
  const ch = supabase.channel(`dm-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'direct_messages' }, cb)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_reactions' }, cb)
    .subscribe();
  return () => { void supabase?.removeChannel(ch); };
}

export async function searchMessages(q: string): Promise<DM[]> {
  const term = like(q);
  if (term.length < 2) return [];
  const { data, error } = await db().from('direct_messages').select('*').ilike('body', `%${term}%`).order('created_at', { ascending: false }).limit(50);
  hint(error);
  return (data ?? []) as DM[];
}

export async function report(target: { type: 'user' | 'message' | 'post' | 'comment' | 'image' | 'group_message'; id: string; user?: string | null }, category: ReportCategory, details = '') {
  const { error } = await db().from('reports').insert({ target_type: target.type, target_id: target.id.slice(0, 200), target_user: target.user ?? null, category, details: details.trim().slice(0, 1000) || null });
  hint(error);
}

export async function block(id: string) { const { error } = await db().from('blocks').insert({ blocked: id }); if (error && !/duplicate/i.test(error.message)) hint(error); }
export async function unblock(id: string) { const { error } = await db().from('blocks').delete().eq('blocked', id); hint(error); }
export async function blockedList(): Promise<(PublicProfile & { user_id: string })[]> {
  const { data, error } = await db().from('blocks').select('blocked'); hint(error);
  const ids = (data ?? []).map((r) => String(r.blocked));
  const p = await profilesFor(ids);
  return ids.map((id) => ({ user_id: id, ...(p.get(id) ?? { display_name: 'Member', avatar: '', streak: 0 }) }));
}
export async function restrict(id: string, on: boolean) { const { error } = on ? await db().from('restricts').upsert({ restricted: id }) : await db().from('restricts').delete().eq('restricted', id); hint(error); }
export async function restrictedList(): Promise<(PublicProfile & { user_id: string })[]> {
  const { data, error } = await db().from('restricts').select('restricted'); hint(error);
  const ids = (data ?? []).map((r) => String(r.restricted));
  const p = await profilesFor(ids);
  return ids.map((id) => ({ user_id: id, ...(p.get(id) ?? { display_name: 'Member', avatar: '', streak: 0 }) }));
}

export async function getPrivacy(): Promise<Privacy> {
  const { data, error } = await db().from('privacy_settings').select('*').maybeSingle(); hint(error);
  const p = { ...DEFAULT_PRIVACY, ...(data ?? {}) } as Privacy;
  rememberOnline(p.show_online);
  return p;
}
const ONLINE = 'nutivili-online';
const rememberOnline = (on: boolean) => { try { if (on) localStorage.setItem(ONLINE, '1'); else localStorage.removeItem(ONLINE); } catch { /* storage off */ } };
/** While the app is open, says I'm here, but only if I switched "Show when I'm online" on. */
export async function touchSeen() { try { if (localStorage.getItem(ONLINE) && (await richPosts())) await db().rpc('touch_seen'); } catch { /* next minute */ } }
export async function savePrivacy(p: Partial<Privacy>) {
  const me = await myUserId();
  const { error } = await db().from('privacy_settings').upsert({ user_id: me, ...p, updated_at: new Date().toISOString() }); hint(error);
  if (p.show_online !== undefined) { rememberOnline(p.show_online); if (await richPosts()) await db().rpc('touch_seen'); }
}

export interface Notice { id: number; kind: string; actor: string | null; ref: string | null; body: string | null; created_at: string; read_at: string | null; who?: PublicProfile }
export async function notices(): Promise<Notice[]> {
  const { data, error } = await db().from('notifications').select('*').order('created_at', { ascending: false }).limit(60);
  if (error) return [];
  const list = (data ?? []) as Notice[];
  const p = await profilesFor([...new Set(list.map((n) => n.actor).filter(Boolean) as string[])]);
  return list.map((n) => ({ ...n, who: n.actor ? p.get(n.actor) : undefined }));
}
export async function markNoticesRead() { await db().from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null); }
export async function deleteNotice(id: number) { await db().from('notifications').delete().eq('id', id); }
