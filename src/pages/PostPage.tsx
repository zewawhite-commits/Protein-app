import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useMe } from '@/lib/me';
import { goBack } from '@/lib/back';
import { postsById, type Post } from '@/lib/social';
import { BackHeader } from '@/components/BackHeader';
import { SignInButtons } from '@/components/SignIn';
import { Comments } from '@/components/social/Comments';
import { PostCard } from '@/components/social/PostCard';
import { SetUpFirst } from '@/components/social/SetUpFirst';

/** One post in full, with its comments underneath. */
export default function PostPage() {
  const nav = useNavigate(), { id = '' } = useParams();
  const { session, id: me, me: mine } = useMe();
  const [post, setPost] = useState<Post | null | undefined>(undefined), [err, setErr] = useState('');
  const comments = useRef<HTMLDivElement>(null);
  const ok = !!mine?.username;
  useEffect(() => {
    if (!ok) return;
    let live = true; setPost(undefined); setErr('');
    postsById([id]).then((r) => { if (live) setPost(r[0] ?? null); }, (e: Error) => { if (live) { setErr(e.message); setPost(null); } });
    return () => { live = false; };
  }, [id, ok]);
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <BackHeader title="Post" onBack={() => goBack(nav, '/feed')} />
      {session === null ? <div className="card p-5"><p className="mb-3 font-semibold">Sign in to see this post</p><SignInButtons /></div>
        : session && mine !== undefined && !ok ? <SetUpFirst />
        : post === undefined ? <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>
        : post === null ? <p className="py-14 text-center text-silver">{err || 'That post is no longer available.'}</p>
        : <>
            <PostCard post={post} me={me} full onChange={setPost} onGone={() => goBack(nav, '/feed')} onComment={() => { comments.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); comments.current?.querySelector('input')?.focus({ preventScroll: true }); }} />
            <div ref={comments} className="mt-6"><h2 className="mb-3 text-[17px] font-bold">Comments</h2><Comments post={post} onCount={(n) => setPost((p) => (p && p.commentCount !== n ? { ...p, commentCount: n } : p))} /></div>
          </>}
    </div>
  );
}
