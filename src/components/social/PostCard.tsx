import { energyNum, energyUnit } from '@/lib/show';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Dumbbell, Flame, Heart, MessageCircle, Send, Smile, ThumbsUp } from 'lucide-react';
import { REACTIONS, ago, personLink, toggleReaction, type Post, type Reaction } from '@/lib/social';
import { kindLabel, kindOf } from '@/lib/postKinds';
import { guideIn } from '@/lib/wellness';
import { GuideCard } from '../Wellness';
import { useStore } from '@/store/useStore';
import { useFollows } from '@/lib/follows';
import { Avatar } from '../Avatar';
import { FollowButton } from '../FollowButton';
import { SharedRecipeCard } from '../SharedRecipeCard';
import { cx, fmt } from '../ui';
import { haptic, toast } from '../fx';
import { PostMedia } from './PostMedia';
import { PostMenu } from './PostMenu';

const ICON: Record<Reaction, typeof Flame> = { '🔥': Flame, '💪': Dumbbell, '👏': ThumbsUp, '😋': Smile, '❤️': Heart };
const NAME: Record<Reaction, string> = { '🔥': 'Fire', '💪': 'Strong', '👏': 'Nice', '😋': 'Tasty', '❤️': 'Love' };

/** Keep a post to read again. Stored with the person's own data; nobody else can see it. */
function SaveButton({ id }: { id: string }) {
  const on = useStore((s) => (s.savedPosts ?? []).some((p) => p.id === id));
  return <button onClick={() => { haptic(); toast(useStore.getState().toggleSavedPost(id) ? 'Saved to your profile' : 'Removed from Saved'); }} aria-pressed={on} aria-label={on ? 'Remove from Saved' : 'Save post'} className={cx('grid h-11 w-11 place-items-center rounded-full', on && 'text-accent')} data-testid="save-post"><Bookmark size={22} fill={on ? 'currentColor' : 'none'} /></button>;
}

/** One post: who, what kind, words, photos, and like / comment / send / save. The same card in the Feed and on its own page. */
export function PostCard({ post, me, demo, full, onChange, onGone, onComment }: {
  post: Post; me?: string; demo?: boolean; full?: boolean; onChange?: (p: Post) => void; onGone?: (all?: boolean) => void; onComment?: () => void;
}) {
  const nav = useNavigate();
  // Offer Follow on posts by people I don't follow; the button stays to say "Following" after a tap.
  const loaded = useFollows((s) => s.at > 0);
  const [stranger] = useState(() => !useFollows.getState().following.has(post.user_id));
  const [picker, setPicker] = useState(false);
  const hold = useRef<ReturnType<typeof setTimeout>>(), held = useRef(false), saving = useRef(false);
  const mine = post.reactions.filter((r) => r.user_id === me);
  const liked = !!me && mine.length > 0;
  const people = new Set(post.reactions.map((r) => r.user_id));
  const others = (post.likers ?? []).filter((l) => l.user_id !== me);
  const kind = kindLabel(kindOf(post));
  const ask = () => toast('Sign in to join in');
  const { text: caption, guide } = guideIn(post.caption);
  const to = personLink({ username: post.author?.username }, post.user_id);
  const long = !full && (caption.length > 220 || caption.split('\n').length > 4);

  async function react(emoji: Reaction, on: boolean) {
    if (!me || saving.current) return;
    haptic(); setPicker(false); saving.current = true;
    const before = post.reactions;
    // One reaction each: a new one takes the place of the last.
    onChange?.({ ...post, reactions: [...before.filter((r) => r.user_id !== me), ...(on ? [{ emoji, user_id: me }] : [])] });
    try {
      for (const r of mine) if (!on || r.emoji !== emoji) await toggleReaction(post.id, r.emoji, false);
      if (on && !mine.some((r) => r.emoji === emoji)) await toggleReaction(post.id, emoji, true);
    } catch (e) { onChange?.({ ...post, reactions: before }); toast((e as Error).message); }
    finally { saving.current = false; }
  }
  const press = () => { held.current = false; hold.current = setTimeout(() => { held.current = true; haptic(); setPicker(true); }, 420); };
  const Mine = liked && mine[0].emoji !== '❤️' ? ICON[mine[0].emoji] : Heart;

  return (
    <article className="card p-4" data-testid="post">
      <div className="flex items-center gap-1">
        <Link to={demo ? '#' : to} onClick={(e) => { if (demo) { e.preventDefault(); ask(); } }} className="flex min-w-0 flex-1 items-center gap-3" aria-label={`${post.author?.display_name}’s profile`}>
          <Avatar name={post.author?.display_name ?? 'Member'} color={post.author?.avatar} photoUrl={post.author?.photoUrl} size={46} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-bold leading-snug">{post.author?.display_name}</span>
            <span className="block truncate text-[13px] text-silver">{post.author?.username && `@${post.author.username} · `}{kind && <><span className="font-semibold text-accent">{kind}</span> · </>}{ago(post.created_at)}{post.edited_at && ' · edited'}</span>
          </span>
        </Link>
        {me && loaded && stranger && post.user_id !== me && <FollowButton id={post.user_id} name={post.author?.display_name ?? 'them'} />}
        {me && <PostMenu post={post} me={me} onGone={(all) => onGone?.(all)} />}
      </div>
      <div className={cx('mt-3', !full && !demo && 'cursor-pointer')} onClick={full || demo ? undefined : () => nav(`/post/${post.id}`)}>
        <h2 className="break-words text-[17px] font-bold leading-snug">{full || demo ? post.title : <Link to={`/post/${post.id}`} onClick={(e) => e.stopPropagation()}>{post.title}</Link>}</h2>
        {caption && <p className={cx('mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed text-ink/80', long && 'line-clamp-4')}>{caption}</p>}
        {long && <span className="text-[14px] font-semibold text-accent">Read more</span>}
      </div>
      <PostMedia media={post.media ?? []} title={post.title} />
      {guide && <GuideCard g={guide} className="mt-3" />}
      {post.recipe && <div className="-mx-4"><SharedRecipeCard recipe={post.recipe} /></div>}
      {post.kcal != null && (
        <p className="num mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-silver" data-testid="post-nutrition">
          <span><b className="text-ink">{fmt(energyNum(Number(post.kcal)))}</b> {energyUnit()}</span>
          {([['protein', post.protein], ['carbs', post.carbs], ['fat', post.fat]] as const).map(([l, v]) => <span key={l}><b className="text-ink">{v == null ? '—' : `${fmt(Number(v))} g`}</b> {l}</span>)}
        </p>
      )}
      {!!post.tags?.length && <div className="mt-3 flex flex-wrap gap-1.5">{post.tags.map((t) => <span key={t} className="rounded-full bg-raised px-3 py-1.5 text-[13px] font-medium">{t}</span>)}</div>}
      {picker && (
        <div className="mt-3 flex justify-around rounded-full bg-raised p-1.5" data-testid="reactions">
          {REACTIONS.map((e) => { const I = ICON[e], on = mine.some((r) => r.emoji === e); return <button key={e} onClick={() => void react(e, !on)} aria-label={NAME[e]} aria-pressed={on} className={cx('grid h-11 w-11 place-items-center rounded-full transition active:scale-90', on && 'bg-primary text-on-primary')}><I size={20} /></button>; })}
        </div>
      )}
      <div className="-mb-1.5 -ml-2.5 mt-2 flex items-center">
        <button onPointerDown={demo ? undefined : press} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)} onContextMenu={(e) => e.preventDefault()}
          onClick={() => { if (demo || !me) return ask(); if (held.current) { held.current = false; return; } if (picker) return setPicker(false); void react('❤️', !liked); }}
          aria-pressed={liked} aria-label={liked ? 'Unlike' : 'Like'} title="Hold for more reactions" className={cx('grid h-11 w-11 select-none place-items-center rounded-full transition active:scale-90', liked && 'text-accent')} data-testid="like"><Mine size={23} fill={liked && Mine === Heart ? 'currentColor' : 'none'} /></button>
        <button onClick={demo ? ask : onComment} className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5" aria-label={post.commentCount ? `Comments, ${post.commentCount}` : 'Comment'} data-testid="comment"><MessageCircle size={22} />{post.commentCount > 0 && <span className="num text-[14px] font-semibold">{post.commentCount}</span>}</button>
        <button onClick={demo ? ask : () => nav(`/messages?post=${post.id}&title=${encodeURIComponent(post.title.slice(0, 120))}`)} className="grid h-11 w-11 place-items-center rounded-full" aria-label="Send in a message"><Send size={21} /></button>
        <span className="flex-1" />
        {me && <span className="-mr-2.5"><SaveButton id={post.id} /></span>}
      </div>
      {people.size > 0 && (
        <p className="mt-2 flex items-center gap-2 text-[14px]" data-testid="liked-by">
          {others.length > 0 && <span className="flex -space-x-1.5">{others.map((l) => <Avatar key={l.user_id} name={l.display_name} color={l.avatar} photoUrl={l.photoUrl} size={22} className="ring-2 ring-surface" />)}</span>}
          <span className="text-ink/80">{likedBy(others[0]?.display_name, liked, people.size)}</span>
        </p>
      )}
    </article>
  );
}

/** "Liked by you", "Liked by Fatima", "Liked by Fatima and others". */
export function likedBy(first: string | undefined, me: boolean, total: number): string {
  if (me && total === 1) return 'Liked by you';
  const lead = me ? 'you' : first ?? 'a member';
  const rest = total - 1;
  return rest <= 0 ? `Liked by ${lead}` : me && first && total === 2 ? `Liked by you and ${first}` : `Liked by ${lead} and ${rest === 1 ? '1 other' : 'others'}`;
}
