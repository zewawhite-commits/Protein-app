import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Loader2, Send } from 'lucide-react';
import { addComment, ago, comments as loadComments, deleteComment, likeComment, personLink, threads, type Comment, type Post } from '@/lib/social';
import { useSession } from '@/lib/account';
import { ReportSheet } from '@/components/messages/ReportSheet';
import { Avatar } from '../Avatar';
import { Sheet, cx } from '../ui';
import { haptic, toast } from '../fx';

/** A post's comments: read, reply, like, delete your own, report someone else's. */
export function Comments({ post, onCount }: { post: Post; onCount?: (n: number) => void }) {
  const me = useSession()?.user.id;
  const [data, setData] = useState<{ list: Comment[]; canLike: boolean } | null>(null);
  const [text, setText] = useState('');
  const [answering, setAnswering] = useState<Comment | null>(null);
  const [reporting, setReporting] = useState<Comment | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setText(''); setAnswering(null); setReporting(null);
    setData(null);
    loadComments(post.id).then(setData, (e: Error) => { toast(e.message); setData({ list: [], canLike: false }); });
  }, [post.id]);
  const n = data?.list.length;
  useEffect(() => { if (n !== undefined) onCount?.(n); }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  const nameOf = (c: Comment) => (c.author?.username ? `@${c.author.username}` : c.author?.display_name ?? 'Member');
  const answer = (c: Comment) => { setAnswering(c); setText(`${nameOf(c)} `); input.current?.focus(); };
  const stopAnswering = () => { setAnswering(null); setText(''); };
  async function send() {
    if (busy || !text.trim()) return;
    setBusy(true);
    try { await addComment(post.id, text, answering?.id); stopAnswering(); haptic(); setData(await loadComments(post.id)); }
    catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  }
  async function like(c: Comment) {
    const set = (liked: boolean) => setData((d) => d && { ...d, list: d.list.map((x) => (x.id === c.id && x.liked !== liked ? { ...x, liked, likes: x.likes + (liked ? 1 : -1) } : x)) });
    set(!c.liked); haptic();
    try { await likeComment(c.id, !c.liked); } catch (e) { set(c.liked); toast((e as Error).message); }
  }
  async function del(c: Comment, replies: number) {
    if (!confirm(replies ? `Delete this comment and its ${replies === 1 ? 'reply' : `${replies} replies`}?` : 'Delete this comment?')) return;
    try { await deleteComment(c.id); if (answering) stopAnswering(); setData(await loadComments(post.id)); toast('Comment deleted'); }
    catch (e) { toast((e as Error).message); }
  }
  /** Everything that goes when this comment is deleted: its replies, and theirs. */
  const below = (id: string): number => (data?.list ?? []).filter((c) => c.parent_id === id).reduce((n, c) => n + 1 + below(c.id), 0);
  const act = 'min-h-11 px-1 text-[13px] font-semibold text-silver';
  const row = (c: Comment, small = false) => (
    <div className="flex gap-3" data-testid="comment">
      <Link to={personLink({ username: c.author?.username }, c.user_id)} className="shrink-0 self-start" aria-label={`${c.author?.display_name}’s profile`}><Avatar name={c.author?.display_name ?? 'Member'} color={c.author?.avatar} photoUrl={c.author?.photoUrl} size={small ? 28 : 36} /></Link>
      <div className="min-w-0 flex-1">
        <div className="w-fit max-w-full rounded-2xl bg-surface px-3.5 py-2.5" style={{ boxShadow: 'var(--shadow)' }}>
          <p className="text-sm font-bold"><Link to={personLink({ username: c.author?.username }, c.user_id)}>{nameOf(c)}</Link> <span className="font-medium text-dim">· {ago(c.created_at)}</span></p>
          <p className="break-words text-sm">{c.body}</p>
        </div>
        <div className="flex items-center gap-3 pl-2">
          {data?.canLike && <button onClick={() => void like(c)} aria-pressed={c.liked} aria-label={`Like ${nameOf(c)}’s comment`} className={cx(act, 'flex items-center gap-1', c.liked && '!text-primary')} data-testid="comment-like"><Heart size={15} fill={c.liked ? 'currentColor' : 'none'} />{c.likes > 0 && <span className="num">{c.likes}</span>}</button>}
          <button onClick={() => answer(c)} className={act} data-testid="comment-reply">Reply</button>
          {c.user_id === me
            ? <button onClick={() => void del(c, below(c.id))} className={act} data-testid="comment-delete">Delete</button>
            : <button onClick={() => setReporting(c)} className={act} data-testid="comment-report">Report</button>}
        </div>
      </div>
    </div>
  );
  return (
    <div data-testid="comments">
      {data === null ? <p className="flex items-center gap-2 py-6 text-silver"><Loader2 className="animate-spin" size={18} /> Loading…</p> : data.list.length === 0 ? <p className="text-sm text-silver">No comments yet. Be the first!</p> : (
        <ul className="space-y-1">
          {threads(data.list).map(({ top, replies }) => (
            <li key={top.id}>
              {row(top)}
              {replies.length > 0 && <ul className="ml-12 space-y-1" aria-label={`Replies to ${nameOf(top)}`} data-testid="replies">{replies.map((r) => <li key={r.id}>{row(r, true)}</li>)}</ul>}
            </li>
          ))}
        </ul>
      )}
      {answering && (
        <div className="mt-3 flex items-center justify-between pl-1 text-[13px] text-silver">
          <span className="truncate">Replying to {nameOf(answering)}</span>
          <button onClick={stopAnswering} className="min-h-11 px-2 font-semibold">Cancel</button>
        </div>
      )}
      <div className={cx('flex gap-2', answering ? 'mt-1' : 'mt-4')}>
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void send()} maxLength={500} placeholder="Add a comment…" aria-label={answering ? 'Your reply' : 'Add a comment'} className="field flex-1" />
        <button onClick={send} disabled={busy || !text.trim()} className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-40" aria-label="Send"><Send size={18} /></button>
      </div>
      {reporting && <ReportSheet open onClose={() => setReporting(null)} target={{ type: 'comment', id: reporting.id, user: reporting.user_id }} what="comment" />}
    </div>
  );
}

export function CommentsSheet({ post, onClose, onCount }: { post: Post | null; onClose: () => void; onCount?: (id: string, n: number) => void }) {
  return <Sheet open={!!post} onClose={onClose} title="Comments">{post && <Comments post={post} onCount={(n) => onCount?.(post.id, n)} />}</Sheet>;
}
