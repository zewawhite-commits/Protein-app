import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Images, LayoutGrid, List, Loader2, Mic, Play } from 'lucide-react';
import type { Post } from '@/lib/social';
import { clock, posted } from '@/lib/postKinds';
import { cx } from '../ui';
import { haptic } from '../fx';
import { PostMenu } from './PostMenu';

const KEY = 'nutivili-profile-view';
export function usePostView(): ['grid' | 'list', (v: 'grid' | 'list') => void] {
  const [v, set] = useState<'grid' | 'list'>(() => { try { return localStorage.getItem(KEY) === 'list' ? 'list' : 'grid'; } catch { return 'grid'; } });
  return [v, (n) => { haptic(); set(n); try { localStorage.setItem(KEY, n); } catch { /* storage off */ } }];
}
export function ViewToggle({ view, onView }: { view: 'grid' | 'list'; onView: (v: 'grid' | 'list') => void }) {
  return (
    <div className="flex items-center gap-2.5 py-3" role="group" aria-label="View">
      <span className="text-[14px] text-silver">View:</span>
      <span className="flex rounded-xl bg-raised p-0.5">
        {([['grid', LayoutGrid, 'Grid view'], ['list', List, 'List view']] as const).map(([v, I, l]) => <button key={v} onClick={() => onView(v)} aria-pressed={view === v} aria-label={l} className={cx('hit grid h-9 w-12 place-items-center rounded-[10px]', view === v ? 'bg-primary text-on-primary' : 'text-silver')} data-testid={`view-${v}`}><I size={18} /></button>)}
      </span>
    </div>
  );
}

const parts = (p: Post) => ({ pic: p.media?.find((m) => m.type === 'image')?.url ?? p.media?.find((m) => m.thumbUrl)?.thumbUrl ?? p.photoUrl, video: p.media?.find((m) => m.type === 'video'), voice: p.media?.some((m) => m.type === 'audio'), many: (p.media ?? []).filter((m) => m.type !== 'audio').length > 1 });

function Thumb({ post, small }: { post: Post; small?: boolean }) {
  const { pic, video, voice, many } = parts(post);
  return (
    <>
      {pic ? <img src={pic} alt="" loading="lazy" className="h-full w-full object-cover" />
        : video ? <span className="grid h-full place-items-center bg-ink/85 text-bg"><Play size={small ? 18 : 26} fill="currentColor" /></span>
        : <span className={cx('grid h-full place-items-center bg-accent/10 p-2 text-center font-semibold leading-snug', small ? 'text-[11px]' : 'text-[13px]')}><span className="line-clamp-4 break-words">{small ? post.title.slice(0, 24) : post.title}</span></span>}
      {(video || many || voice) && <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-lg bg-black/55 text-white">{video ? <Play size={13} fill="currentColor" /> : many ? <Images size={13} /> : <Mic size={13} />}</span>}
      {video?.seconds ? <span className="num absolute bottom-1.5 right-1.5 rounded-md bg-black/55 px-1.5 text-[12px] font-semibold text-white">{clock(video.seconds)}</span> : null}
    </>
  );
}

/** The same posts, as three columns or as a list. Tap one to open it. */
export function PostGrid({ posts, view, me, onGone }: { posts: Post[]; view: 'grid' | 'list'; me?: string; onGone: (id: string) => void }) {
  if (view === 'grid') return (
    <div className="grid grid-cols-3 gap-1.5" data-testid="post-grid">
      {posts.map((p) => <Link key={p.id} to={`/post/${p.id}`} aria-label={p.title} className="relative block aspect-square overflow-hidden rounded-xl bg-raised"><Thumb post={p} /></Link>)}
    </div>
  );
  return (
    <ul className="divide-y divide-line" data-testid="post-list">
      {posts.map((p) => (
        <li key={p.id} className="flex items-center gap-3 py-2.5">
          <Link to={`/post/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
            <span className="relative block h-[60px] w-[92px] shrink-0 overflow-hidden rounded-xl bg-raised"><Thumb post={p} small /></span>
            <span className="min-w-0"><span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{p.title}</span><span className="mt-0.5 block text-[13px] text-silver">{posted(p.created_at)}</span></span>
          </Link>
          {me && <PostMenu post={p} me={me} onGone={() => onGone(p.id)} />}
        </li>
      ))}
    </ul>
  );
}

/** Loads the next page when it comes into view; also works as a button. */
export function More({ onMore, busy }: { onMore: () => void; busy: boolean }) {
  const ref = useRef<HTMLButtonElement>(null), run = useRef(onMore); run.current = onMore;
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const o = new IntersectionObserver((e) => { if (e[0].isIntersecting) run.current(); }, { rootMargin: '400px' });
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return <button ref={ref} onClick={onMore} disabled={busy} className="mt-4 flex h-12 w-full items-center justify-center text-[15px] font-semibold text-silver" data-testid="more-posts">{busy ? <Loader2 size={18} className="animate-spin" /> : 'Show more'}</button>;
}
