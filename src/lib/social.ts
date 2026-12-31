/**
 * Social features on Supabase (see supabase/social.sql): groups, meal posts, reactions,
 * comments and a small public profile. Row-level security means people only ever see
 * the groups they belong to.
 */
import { tellThem } from './phoneAlerts';
import { supabase } from './account';
import type { PostKind } from './postKinds';

export const REACTIONS = ['🔥', '💪', '👏', '😋', '❤️'] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface PublicProfile { display_name: string; avatar: string; streak: number; username?: string | null; photoUrl?: string }
export interface Post {
  id: string; group_id: string; user_id: string; title: string; caption: string | null; meal: string | null;
  kcal: number | null; protein: number | null; carbs: number | null; fat: number | null;
  photo_path: string | null; created_at: string;
  /** After supabase/social-v1.sql: type, photos/videos/voice, topics, when it was edited. */
  kind?: PostKind | null; media?: Media[] | null; tags?: string[] | null; edited_at?: string | null;
  /** Up to three people who liked it (never the whole list). */
  likers?: { user_id: string; display_name: string; avatar: string; photoUrl?: string }[];
  /** A recipe attached to the post (after supabase/recipes-messages.sql has been run). */
  recipe?: SharedRecipe | null;
  author?: PublicProfile;
  photoUrl?: string;
  reactions: { emoji: Reaction; user_id: string }[];
  commentCount: number;
}
/** One file on a post. `path`/`thumb` live in the private post-photos bucket; `url`/`thumbUrl` are short-lived links. */
export interface Media { path: string; type: 'image' | 'video' | 'audio'; thumb?: string; seconds?: number; label?: string; url?: string; thumbUrl?: string }
/** A recipe as shared with others: per-100 g values from the sharer's food database. */
export interface SharedRecipe { name: string; servings: number; cookedGrams: number; steps?: string[]; ingredients: { name: string; grams: number; per100: Record<string, number | null> }[]; per100: Record<string, number | null>; by?: string }
export interface Comment {
  id: string; post_id: string; user_id: string; body: string; created_at: string; author?: PublicProfile;
  /** The comment this one answers (after supabase/comment-replies.sql has been run). */
  parent_id?: string | null;
  likes: number; liked: boolean;
}
/** A comment with the replies under it. Replies to replies sit in the same list, oldest first. */
export interface CommentThread { top: Comment; replies: Comment[] }

function db() {
  if (!supabase) throw new Error('Accounts aren’t set up on this server yet.');
  return supabase;
}
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export async function myUserId(): Promise<string | undefined> {
  return (await supabase?.auth.getSession())?.data.session?.user.id;
}

export async function upsertMyProfile(p: Partial<{ display_name: string; avatar: string; streak: number; username: string; photo_path: string | null }>) {
  const uid = await myUserId();
  if (!uid) return;
  const { error } = await db().from('profiles_public').upsert({ user_id: uid, ...p, updated_at: new Date().toISOString() });
  if (error?.message.includes('profiles_username_unique')) throw new Error('That username is taken.');
  if (error?.message.includes('profiles_username_format')) throw new Error('Usernames: 3–20 letters, numbers or _.');
  fail(error);
}

export interface MyProfile { display_name: string; avatar: string; username: string | null; photoUrl?: string; photo_path: string | null; bio?: string | null; interests?: string[] | null }
/** Someone's profile page. The activity figures are 0 when they've switched them off. */
export interface FullProfile extends MyProfile { user_id: string; streak: number; longest_streak?: number; active_days?: number; last_active?: string | null; is_private?: boolean }

let rich: Promise<boolean> | null = null;
/** Has supabase/social-v1.sql been run? Without it the app keeps to photo posts and exact username search. */
export function richPosts(): Promise<boolean> {
  return (rich ??= (async () => {
    const { error } = await db().from('posts').select('kind, media').limit(1);
    if (error) rich = null; // ask again next time
    return !error;
  })().catch(() => { rich = null; return false; }));
}

export async function myProfile(): Promise<MyProfile | null> {
  const uid = await myUserId();
  if (!uid) return null;
  return personById(uid);
}

export async function personById(id: string): Promise<FullProfile | null> {
  const { data, error } = await db().from('profiles_public').select('*').eq('user_id', id).maybeSingle();
  fail(error);
  if (!data) return null;
  // The activity row only comes back when this person may see it.
  const [priv, act] = (await richPosts()) ? await Promise.all([db().rpc('is_private_profile', { u: id }), db().from('profile_activity').select('streak, longest_streak, active_days, last_active').eq('user_id', id).maybeSingle()]) : [{ data: false }, { data: null }];
  return { ...data, ...(act.data ?? {}), photoUrl: avatarUrl(data.photo_path), is_private: priv.data === true } as FullProfile;
}
/** A profile page address holds a @username, or an id for someone who hasn't picked one. */
export async function person(key: string): Promise<FullProfile | null> {
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(key)) return personById(key);
  const u = await findUser(key);
  return u ? personById(u.user_id) : null;
}
export const personLink = (p: { user_id?: string; username?: string | null }, id = p.user_id) => `/u/${p.username || id}`;

/** Save the profile text. Bio and interests are left out until the database has a place for them. */
export async function saveMyProfile(p: { display_name: string; username: string; bio: string; interests: string[] }) {
  const more = (await richPosts()) ? { bio: p.bio.trim().slice(0, 160) || null, interests: p.interests.slice(0, 6) } : {};
  await upsertMyProfile({ display_name: p.display_name.trim().slice(0, 40) || 'Member', username: p.username, ...more } as Parameters<typeof upsertMyProfile>[0]);
}
/** Keep my activity figures true. Who may see them is decided by the database (Privacy → My streak and activity). */
export async function saveActivity(a: { current: number; longest: number; total: number; last: string | null }) {
  const uid = await myUserId();
  if (!uid) return;
  const at = new Date().toISOString();
  const { error } = (await richPosts())
    ? await db().from('profile_activity').upsert({ user_id: uid, streak: a.current, longest_streak: a.longest, active_days: a.total, last_active: a.last, updated_at: at })
    : await db().from('profiles_public').update({ streak: a.current, updated_at: at }).eq('user_id', uid);
  fail(error);
}

export interface Found extends PublicProfile { user_id: string; bio?: string | null; interests?: string[] | null; is_private?: boolean }
/** People by name or @username; with nothing typed, people to discover. */
export async function findPeople(q = ''): Promise<Found[]> {
  const { data, error } = await db().rpc('find_people', { q, lim: 40 });
  if (!error) return ((data ?? []) as (Found & { photo_path: string | null })[]).map((p) => ({ ...p, streak: 0, photoUrl: avatarUrl(p.photo_path) }));
  // Before the database update: names and usernames with those letters, or people who posted lately.
  const me = await myUserId(), term = q.trim().replace(/^@/, '').replace(/[%_,()\\"*]/g, (c) => (c === '_' ? '\\_' : ' ')).trim().slice(0, 60);
  const { data: found, error: bad } = term.length >= 2 ? await db().from('profiles_public').select('user_id').not('username', 'is', null).or(`display_name.ilike.*${term}*,username.ilike.*${term}*`).limit(40)
    : await db().from('posts').select('user_id').eq('group_id', COMMUNITY_ID).order('created_at', { ascending: false }).limit(100);
  fail(bad);
  return [...await profilesFor(((found ?? []) as { user_id: string }[]).map((r) => r.user_id).filter((id) => id !== me))].map(([user_id, p]) => ({ user_id, ...p }));
}

/** Posts that mention the words. */
export async function findPosts(q: string): Promise<Post[]> {
  const term = q.trim().replace(/[%_,()\\"*]/g, ' ').trim().slice(0, 60);
  if (term.length < 2) return [];
  const { data, error } = await db().from('posts').select('*').eq('group_id', COMMUNITY_ID).or(`title.ilike.*${term}*,caption.ilike.*${term}*`).order('created_at', { ascending: false }).limit(30);
  fail(error);
  return withDetails((data ?? []) as Post[]);
}

export type FeedTab = 'foryou' | 'following' | 'journeys' | 'meals' | 'tips' | 'questions';
export const PAGE = 20;
/** One page of the community feed. `before` is the date of the oldest post already shown. */
export async function feedPage(tab: FeedTab, before?: string): Promise<Post[]> {
  let q = db().from('posts').select('*').eq('group_id', COMMUNITY_ID);
  if (tab === 'following') { const ids = [...await following()]; if (!ids.length) return []; q = q.in('user_id', ids.slice(0, 300)); }
  else if (tab !== 'foryou') {
    const ready = await richPosts();
    if (tab === 'meals') q = ready ? q.or('kind.eq.meal,and(kind.is.null,meal.not.is.null)') : q.not('meal', 'is', null);
    else if (!ready) return [];
    else q = q.eq('kind', tab === 'journeys' ? 'journey' : tab === 'questions' ? 'question' : 'tip');
  }
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(PAGE);
  fail(error);
  return withDetails((data ?? []) as Post[]);
}
/** Someone's own shared posts, newest first. */
export async function postsOf(userId: string, before?: string, videos = false): Promise<Post[]> {
  let q = db().from('posts').select('*').eq('group_id', COMMUNITY_ID).eq('user_id', userId);
  if (videos) q = q.contains('media', JSON.stringify([{ type: 'video' }]));
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(30);
  fail(error);
  return withDetails((data ?? []) as Post[]);
}
/** May I start (or carry on) a chat with them? The database decides, from their settings and any blocks. */
export async function canChat(other: string): Promise<boolean> {
  const me = await myUserId();
  if (!me) return false;
  const { data, error } = await db().rpc('can_message', { sender: me, recipient: other });
  return error ? true : data === true;
}

export async function usernameAvailable(name: string): Promise<boolean> {
  const { data, error } = await db().rpc('username_available', { p_username: name });
  fail(error);
  return data as boolean;
}

export const avatarUrl = (path?: string | null) => (path && supabase ? supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl : undefined);

/** Upload a new profile photo (square-cropped by the caller) and save it on the profile. */
export async function uploadAvatar(photo: Blob): Promise<string> {
  const uid = await myUserId();
  if (!uid) throw new Error('Sign in first.');
  const path = `${uid}/${crypto.randomUUID()}.jpg`;
  const { error } = await db().storage.from('avatars').upload(path, photo, { contentType: 'image/jpeg' });
  fail(error);
  await upsertMyProfile({ photo_path: path });
  return path;
}

export async function profilesFor(ids: string[]) {
  const map = new Map<string, PublicProfile>();
  if (!ids.length) return map;
  const { data, error } = await db().from('profiles_public').select('user_id, display_name, avatar, streak, username, photo_path').in('user_id', [...new Set(ids)]);
  fail(error);
  for (const p of data ?? []) map.set(p.user_id, { display_name: p.display_name, avatar: p.avatar, streak: p.streak, username: p.username, photoUrl: avatarUrl(p.photo_path) });
  return map;
}

/** Posts the person saved, newest saved first. Ones that were deleted, or that they may no longer see, are left out. */
export async function postsById(ids: string[]): Promise<Post[]> {
  if (!ids.length) return [];
  const { data, error } = await db().from('posts').select('*').in('id', ids.slice(0, 100));
  fail(error);
  const at = new Map(ids.map((id, i) => [id, i]));
  return (await withDetails((data ?? []) as Post[])).sort((a, b) => at.get(a.id)! - at.get(b.id)!);
}

async function withDetails(posts: Post[]): Promise<Post[]> {
  if (!posts.length) return [];
  const ids = posts.map((p) => p.id);
  const [profiles, reacts, comments, urls] = await Promise.all([
    profilesFor(posts.map((p) => p.user_id)),
    db().from('reactions').select('post_id, emoji, user_id').in('post_id', ids),
    db().from('comments').select('id, post_id').in('post_id', ids),
    signedUrls([...new Set(posts.flatMap((p) => [p.photo_path, ...(p.media ?? []).flatMap((m) => [m.path, m.thumb])]).filter(Boolean) as string[])]),
  ]);
  fail(reacts.error); fail(comments.error);
  // Up to three faces per post for "Liked by …".
  const likedBy = new Map(ids.map((id) => [id, [...new Set((reacts.data ?? []).filter((r) => r.post_id === id).map((r) => r.user_id as string))].slice(0, 3)]));
  const faces = await profilesFor([...likedBy.values()].flat()).catch(() => new Map<string, PublicProfile>());
  const allComments = (comments.data ?? []) as { post_id: string }[];
  return posts.map((p) => ({
    ...p,
    author: profiles.get(p.user_id) ?? { display_name: 'Member', avatar: '', streak: 0 },
    photoUrl: p.photo_path ? urls.get(p.photo_path) : undefined,
    media: p.media?.map((m) => ({ ...m, url: urls.get(m.path), thumbUrl: m.thumb ? urls.get(m.thumb) : undefined })) ?? (p.photo_path ? [{ path: p.photo_path, type: 'image' as const, url: urls.get(p.photo_path) }] : []),
    likers: (likedBy.get(p.id) ?? []).filter((u) => faces.has(u)).map((u) => ({ user_id: u, ...faces.get(u)! })),
    reactions: (reacts.data ?? []).filter((r) => r.post_id === p.id) as Post['reactions'],
    commentCount: allComments.filter((c) => c.post_id === p.id).length,
  }));
}

async function signedUrls(paths: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!paths.length) return map;
  const { data } = await db().storage.from('post-photos').createSignedUrls(paths, 60 * 60);
  for (const d of data ?? []) if (d.path && d.signedUrl) map.set(d.path, d.signedUrl);
  return map;
}

/** A photo, video or voice note chosen on this phone, not uploaded yet. */
export interface NewMedia { type: Media['type']; blob: Blob; thumb?: Blob; seconds?: number; label?: string }
export interface Draft {
  groupId: string; title: string; caption?: string; kind?: PostKind | null; tags?: string[]; media: (Media | NewMedia)[];
  meal?: string; kcal?: number; protein?: number; carbs?: number; fat?: number; recipe?: SharedRecipe;
}
const isNew = (m: Media | NewMedia): m is NewMedia => 'blob' in m;
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/aac': 'aac' };

/** Uploads what's new and returns the list to store, plus what was uploaded (so it can be removed if saving fails). */
async function uploadMedia(groupId: string, uid: string, list: Draft['media']): Promise<{ media: Media[]; uploaded: string[] }> {
  const uploaded: string[] = [];
  const put = async (b: Blob) => {
    const type = b.type.split(';')[0] || 'image/jpeg';
    const path = `${groupId}/${uid}/${crypto.randomUUID()}.${EXT[type] ?? 'bin'}`;
    const { error } = await db().storage.from('post-photos').upload(path, new Blob([b], { type }), { contentType: type, upsert: false });
    fail(error);
    uploaded.push(path);
    return path;
  };
  const media: Media[] = [];
  try {
    for (const m of list) {
      const label = m.label?.trim().slice(0, 20);
      const more = { ...(m.seconds ? { seconds: Math.round(m.seconds) } : {}), ...(label ? { label } : {}) };
      if (isNew(m)) { const path = await put(m.blob); media.push({ path, type: m.type, ...(m.thumb ? { thumb: await put(m.thumb) } : {}), ...more }); }
      else media.push({ path: m.path, type: m.type, ...(m.thumb ? { thumb: m.thumb } : {}), ...more });
    }
  } catch (e) { await removeFiles(uploaded); throw e; }
  return { media, uploaded };
}
const removeFiles = async (paths: string[]) => { if (paths.length) await db().storage.from('post-photos').remove(paths).then(() => undefined, () => undefined); };
const filesOf = (p: Pick<Post, 'media' | 'photo_path'>) => [...new Set([p.photo_path, ...(p.media ?? []).flatMap((m) => [m.path, m.thumb])].filter(Boolean) as string[])];
/** The picture that stands for the post: its first photo, else the first video's still. */
const cover = (media: Media[]) => media.find((m) => m.type === 'image')?.path ?? media.find((m) => m.thumb)?.thumb ?? null;

/** Publish a new post, or save changes to one of mine. Returns its id. */
export async function savePost(d: Draft, old?: Post): Promise<string> {
  const uid = await myUserId();
  if (!uid) throw new Error('Sign in first.');
  const ready = await richPosts();
  if (old && !ready) throw new Error('Editing posts isn’t switched on yet.');
  if (!ready && d.media.some((m) => m.type !== 'image')) throw new Error('Videos and voice notes aren’t switched on yet. Photos work.');
  const { media, uploaded } = await uploadMedia(d.groupId, uid, ready ? d.media : d.media.slice(0, 1));
  const round = (v?: number) => (v == null ? null : Math.round(v * 10) / 10);
  const text = { title: d.title.slice(0, 120), caption: d.caption?.slice(0, ready ? 2000 : 500) || null, photo_path: cover(media), ...(ready ? { kind: d.kind ?? null, tags: d.tags?.length ? d.tags.slice(0, 5) : null, media: media.length ? media : null } : {}) };
  const q = old
    ? db().from('posts').update(text).eq('id', old.id).select('id').single()
    : db().from('posts').insert({ ...text, group_id: d.groupId, user_id: uid, meal: d.meal ?? null, kcal: round(d.kcal), protein: round(d.protein), carbs: round(d.carbs), fat: round(d.fat), ...(d.recipe ? { recipe: d.recipe } : {}) }).select('id').single();
  const { data, error } = await q;
  if (error) {
    await removeFiles(uploaded);
    if (d.recipe && /recipe/.test(error.message)) throw new Error('Recipe sharing needs a quick database update (supabase/recipes-messages.sql).');
    throw new Error(error.message);
  }
  if (old) { const keep = new Set(filesOf({ media, photo_path: text.photo_path })); await removeFiles(filesOf(old).filter((f) => !keep.has(f))); }
  return (data as { id: string }).id;
}

export async function deletePost(post: Post) {
  const { data, error } = await db().from('posts').delete().eq('id', post.id).select('id');
  fail(error);
  if (!data?.length) throw new Error('That post couldn’t be deleted.');
  await removeFiles(filesOf(post));
}

export async function toggleReaction(postId: string, emoji: Reaction, on: boolean) {
  const uid = await myUserId();
  if (!uid) throw new Error('Sign in first.');
  const q = on
    ? db().from('reactions').insert({ post_id: postId, user_id: uid, emoji })
    : db().from('reactions').delete().eq('post_id', postId).eq('user_id', uid).eq('emoji', emoji);
  const { error } = await q;
  fail(error);
  if (on) tellThem();
}

/** A post's comments, oldest first. `canLike` is false until supabase/comment-replies.sql has been run. */
export async function comments(postId: string): Promise<{ list: Comment[]; canLike: boolean }> {
  const { data, error } = await db().from('comments').select('*').eq('post_id', postId).order('created_at');
  fail(error);
  const list = (data ?? []) as Comment[];
  const [profiles, likes, uid] = await Promise.all([
    profilesFor(list.map((c) => c.user_id)),
    db().from('comment_likes').select('comment_id, user_id').in('comment_id', list.map((c) => c.id)),
    myUserId(),
  ]);
  const rows = (likes.data ?? []) as { comment_id: string; user_id: string }[];
  return {
    canLike: !likes.error,
    list: list.map((c) => {
      const mine = rows.filter((l) => l.comment_id === c.id);
      return { ...c, likes: mine.length, liked: mine.some((l) => l.user_id === uid), author: profiles.get(c.user_id) ?? { display_name: 'Member', avatar: '', streak: 0 } };
    }),
  };
}

/** Puts each reply under the comment that started the conversation. A reply whose comment can't be seen stands on its own. */
export function threads(list: Comment[]): CommentThread[] {
  const byId = new Map(list.map((c) => [c.id, c]));
  const rootOf = (c: Comment) => {
    const seen = new Set<string>();
    while (c.parent_id && byId.has(c.parent_id) && !seen.has(c.id)) { seen.add(c.id); c = byId.get(c.parent_id)!; }
    return c.id;
  };
  const out = new Map<string, CommentThread>();
  for (const c of list) if (rootOf(c) === c.id) out.set(c.id, { top: c, replies: [] });
  for (const c of list) { const r = rootOf(c); if (r !== c.id) out.get(r)?.replies.push(c); }
  return [...out.values()];
}

export async function addComment(postId: string, body: string, parentId?: string) {
  const uid = await myUserId();
  if (!uid) throw new Error('Sign in first.');
  const row: { post_id: string; user_id: string; body: string; parent_id?: string } = { post_id: postId, user_id: uid, body: body.trim().slice(0, 500) };
  let { error } = await db().from('comments').insert(parentId ? { ...row, parent_id: parentId } : row);
  // Replies aren't set up in the database yet: save it as an ordinary comment.
  if (error && parentId && /parent_id.*(column|schema)|column.*parent_id/i.test(error.message)) ({ error } = await db().from('comments').insert(row));
  if (error && parentId && /comments_parent_same_post/.test(error.message)) throw new Error('That comment was deleted.');
  fail(error);
  tellThem();
}

export async function deleteComment(id: string) {
  const { error } = await db().from('comments').delete().eq('id', id);
  fail(error);
}

export async function likeComment(id: string, on: boolean) {
  const uid = await myUserId();
  if (!uid) throw new Error('Sign in first.');
  const { error } = on
    ? await db().from('comment_likes').insert({ comment_id: id, user_id: uid })
    : await db().from('comment_likes').delete().eq('comment_id', id).eq('user_id', uid);
  if (error && !/duplicate/i.test(error.message)) fail(error);
  if (on) tellThem();
}

/** Friendly relative time ("5m", "3h", "2d"). */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

// ---------- Community feed ----------
export const COMMUNITY_ID = '00000000-0000-0000-0000-00000000c0de';
export async function joinCommunity() {
  const { error } = await db().rpc('join_community');
  fail(error);
}

// ---------- private messages (needs supabase/recipes-messages.sql) ----------

export interface DirectMessage { id: string; sender: string; recipient: string; body: string | null; recipe: SharedRecipe | null; created_at: string; read_at: string | null }
/** request: you don't follow them and haven't accepted or written to them — it waits under Requests, and you can't reply until you accept. */
export interface Conversation { with: string; profile: PublicProfile; last: DirectMessage; unread: number; request: boolean }

const setupHint = (e: { message: string } | null) => { if (e && /direct_messages|find_user|blocks|does not exist/.test(e.message)) throw new Error('Messages need a quick database update (run supabase/recipes-messages.sql in Supabase).'); fail(e); };

/** Your chats, newest first, with the other person's profile and unread count. */
export async function conversations(): Promise<Conversation[]> {
  const me = await myUserId();
  if (!me) return [];
  const { data, error } = await db().from('direct_messages').select('*').or(`sender.eq.${me},recipient.eq.${me}`).order('created_at', { ascending: false }).limit(500);
  setupHint(error);
  const byOther = new Map<string, { last: DirectMessage; unread: number; replied: boolean }>();
  for (const m of (data ?? []) as DirectMessage[]) {
    const other = m.sender === me ? m.recipient : m.sender;
    const c = byOther.get(other) ?? { last: m, unread: 0, replied: false };
    if (m.recipient === me && !m.read_at) c.unread++;
    if (m.sender === me) c.replied = true;
    byOther.set(other, c);
  }
  const [profiles, mine, theirs, ok] = await Promise.all([profilesFor([...byOther.keys()]), following(), followers(), accepted()]);
  return [...byOther.entries()].map(([w, { replied, ...c }]) => ({ with: w, profile: profiles.get(w) ?? { display_name: 'Member', avatar: '', streak: 0 }, ...c, request: !replied && !ok.has(w) && !mine.has(w) }));
  void theirs;
}

export async function findUser(username: string): Promise<(PublicProfile & { user_id: string }) | null> {
  const { data, error } = await db().rpc('find_user', { p_username: username.replace(/^@/, '') });
  setupHint(error);
  const u = (data as { user_id: string; display_name: string; username: string; avatar: string; photo_path: string | null }[] | null)?.[0];
  return u ? { user_id: u.user_id, display_name: u.display_name, username: u.username, avatar: u.avatar, streak: 0, photoUrl: avatarUrl(u.photo_path) } : null;
}

/** Who I follow (private — nobody sees follower counts). */
export async function following(): Promise<Set<string>> {
  const me = await myUserId();
  if (!me) return new Set();
  const { data, error } = await db().from('follows').select('followee').eq('follower', me);
  if (error) return new Set();
  return new Set((data ?? []).map((r) => String(r.followee)));
}
/** Who follows me (private: only used to decide where messages land). */
export async function followers(): Promise<Set<string>> {
  const me = await myUserId();
  if (!me) return new Set();
  const { data, error } = await db().from('follows').select('follower').eq('followee', me);
  if (error) return new Set();
  return new Set((data ?? []).map((r) => String(r.follower)));
}
/** Chats I've accepted from people who aren't mutual follows. */
async function accepted(): Promise<Set<string>> {
  const { data, error } = await db().from('dm_accepts').select('other');
  if (error) return new Set();
  return new Set((data ?? []).map((r) => String(r.other)));
}
export async function acceptChat(other: string): Promise<void> {
  const { error } = await db().from('dm_accepts').insert({ other });
  if (error && !/duplicate/i.test(error.message)) throw new Error(error.message);
  tellThem();
}
export type FollowState = 'none' | 'requested' | 'following';
/** Follow or unfollow. A private profile answers 'requested': they decide. Doing it twice changes nothing. */
export async function setFollow(userId: string, on: boolean): Promise<FollowState> {
  const me = await myUserId();
  if (!me) throw new Error('Sign in first.');
  if (!on) {
    const { error } = await db().from('follows').delete().eq('follower', me).eq('followee', userId);
    fail(error);
    await db().from('follow_requests').delete().eq('requester', me).eq('target', userId);
    return 'none';
  }
  const { error } = await db().from('follows').insert({ followee: userId });
  if (error && !/duplicate/i.test(error.message)) throw new Error(/row-level|can.t follow/i.test(error.message) ? 'You can’t follow this person.' : error.message);
  tellThem();
  const { data } = await db().from('follows').select('followee').eq('follower', me).eq('followee', userId);
  return data?.length ? 'following' : 'requested';
}
/** Requests I've sent that are waiting, and people waiting for my answer (newest first). */
export async function followRequests(): Promise<{ sent: string[]; waiting: string[] }> {
  const me = await myUserId();
  if (!me) return { sent: [], waiting: [] };
  const { data, error } = await db().from('follow_requests').select('requester, target').order('created_at', { ascending: false });
  if (error) return { sent: [], waiting: [] };
  const rows = (data ?? []) as { requester: string; target: string }[];
  return { sent: rows.filter((r) => r.requester === me).map((r) => r.target), waiting: rows.filter((r) => r.target === me).map((r) => r.requester) };
}
export async function answerRequest(requester: string, accept: boolean): Promise<void> {
  const me = await myUserId();
  const { error } = accept ? await db().rpc('accept_follow', { p_requester: requester }) : await db().from('follow_requests').delete().eq('requester', requester).eq('target', me!);
  fail(error);
  if (accept) tellThem();
}
/** Take someone out of my followers. They aren't told. */
export async function removeFollower(id: string): Promise<void> {
  const me = await myUserId();
  const { error } = await db().from('follows').delete().eq('follower', id).eq('followee', me!);
  fail(error);
}
