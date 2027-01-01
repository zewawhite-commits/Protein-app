import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flag, Link2, MoreHorizontal, Pencil, Send, ShieldOff, Trash2 } from 'lucide-react';
import { deletePost, type Post } from '@/lib/social';
import { block } from '@/lib/dm';
import { useMeStore } from '@/lib/me';
import { useFollows } from '@/lib/follows';
import { ReportSheet } from '@/components/messages/ReportSheet';
import { Sheet } from '../ui';
import { toast } from '../fx';
import { shareLink } from '@/lib/shareProfile';

/** The ⋯ on a post: edit or delete your own; send, report or block for someone else's. */
export function PostMenu({ post, me, onGone, className }: { post: Post; me?: string; onGone: (all?: boolean) => void; className?: string }) {
  const nav = useNavigate();
  const rich = useMeStore((s) => s.rich);
  const [open, setOpen] = useState(false), [reporting, setReporting] = useState(false), [busy, setBusy] = useState(false);
  const mine = post.user_id === me, name = post.author?.display_name ?? 'this person';
  const row = 'btn-ghost w-full justify-start';
  const run = async (ask: string, fn: () => Promise<void>, done: string, all?: boolean) => {
    if (busy || !confirm(ask)) return;
    setBusy(true);
    try { await fn(); toast(done); setOpen(false); onGone(all); } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      <button onClick={() => setOpen(true)} className={className ?? 'grid h-11 w-9 shrink-0 place-items-center rounded-full text-silver'} aria-label="Post options"><MoreHorizontal size={19} /></button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Post">
        <div className="grid gap-2">
          {mine && rich && <button onClick={() => { setOpen(false); nav(`/post/${post.id}/edit`); }} className={row} data-testid="edit-post"><Pencil size={16} /> Edit post</button>}
          <button onClick={() => { setOpen(false); nav(`/messages?post=${post.id}&title=${encodeURIComponent(post.title.slice(0, 120))}`); }} className={row}><Send size={16} /> Send in a message</button>
          <button onClick={() => { setOpen(false); void shareLink(`/post/${post.id}`, 'A post on Nutivili AI', 'Post link copied'); }} className={row} data-testid="share-post"><Link2 size={16} /> Share a link</button>
          {mine && <button disabled={busy} onClick={() => void run('Delete this post? This can’t be undone.', () => deletePost(post), 'Post deleted')} className={`${row} text-danger`} aria-label="Delete post"><Trash2 size={16} /> Delete post</button>}
          {!mine && <button onClick={() => { setOpen(false); setReporting(true); }} className={row}><Flag size={16} /> Report post</button>}
          {!mine && <button disabled={busy} onClick={() => void run(`Block ${name}? You won’t see each other’s posts and they can’t message or follow you. They won’t be told.`, async () => { await block(post.user_id); await useFollows.getState().load(true); }, `${name} is blocked`, true)} className={`${row} text-danger`}><ShieldOff size={16} /> Block {name}</button>}
        </div>
      </Sheet>
      <ReportSheet open={reporting} onClose={() => setReporting(false)} target={{ type: post.photo_path ? 'image' : 'post', id: post.id, user: post.user_id }} what="post" />
    </>
  );
}
