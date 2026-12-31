import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, Loader2, Lock, MessageCircle, Pencil, Plus, Settings, Share } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { accountsEnabled } from '@/lib/account';
import { myActivity } from '@/lib/activitySync';
import { getPrivacy } from '@/lib/dm';
import { useMe } from '@/lib/me';
import { cropSquare, deletePhoto, savePhoto } from '@/lib/photos';
import { usePhotoUrl } from '@/lib/hooks';
import { shareProfile } from '@/lib/shareProfile';
import { Avatar } from '@/components/Avatar';
import { SignInButtons } from '@/components/SignIn';
import { Activity, ProfileHead, ProfileTabs } from '@/components/social/ProfileView';
import { ProfileEditor } from '@/components/social/ProfileEditor';
import { Sheet } from '@/components/ui';
import { haptic, toast } from '@/components/fx';

const ICON = 'grid h-11 w-11 place-items-center rounded-full transition active:scale-95';

/** My profile, as others see it, plus what only I can see. Body details, goals and settings live behind the gear. */
export default function Profile() {
  const nav = useNavigate(), [params] = useSearchParams();
  const { session, id: me, me: mine, rich, error, reload } = useMe();
  const local = useStore((s) => s.profile)!;
  useStore((s) => s.entries); // the activity figures below follow the diary
  const photo = usePhotoUrl(local.photoId);
  const [editing, setEditing] = useState(false), [hidden, setHidden] = useState(false);
  const ready = !!session && !!mine?.username;
  useEffect(() => { if (ready && !editing) getPrivacy().then((p) => setHidden(rich ? p.activity_to === 'nobody' : !p.show_activity), () => undefined); }, [ready, editing, rich]);
  if (params.get('edit')) return <Navigate to="/settings?s=you&edit=1" replace />;
  const a = myActivity();
  return (
    <div className="animate-fade-up pb-6">
      <header className="pt-safe flex items-center justify-end gap-0.5 pb-2">
        <h1 className="sr-only">Profile</h1>
        {ready && <Link to="/post/new" className={ICON} aria-label="Create a post" data-testid="profile-post"><Plus size={25} /></Link>}
        {ready && <button onClick={() => void shareProfile(mine!.display_name, mine!.username!)} className={ICON} aria-label="Share profile"><Share size={21} /></button>}
        <Link to="/settings" className={`${ICON} -mr-2`} aria-label="Settings" data-testid="profile-settings"><Settings size={22} /></Link>
      </header>
      {ready ? (
        <>
          <ProfileHead p={mine!} photoUrl={photo ?? mine!.photoUrl}>
            <button onClick={() => { haptic(); setEditing(true); }} className="btn-ghost" data-testid="edit-profile"><Pencil size={16} /> Edit profile</button>
            <button onClick={() => nav('/messages')} className="btn border border-accent/50 bg-accent/[.07] text-accent" data-testid="my-chats"><MessageCircle size={18} /> Chat</button>
          </ProfileHead>
          <Activity current={a.current} longest={a.longest} total={a.total} hidden={hidden} to="/streak" />
          <ProfileTabs userId={me!} me={me!} name={mine!.display_name} rich={rich} />
          <Sheet open={editing} onClose={() => setEditing(false)} title="Edit profile">{editing && <ProfileEditor initial={mine!} onSaved={() => { setEditing(false); void reload(); }} />}</Sheet>
        </>
      ) : (
        <>
          {!(session && mine === null && !error) && <div className="flex items-center gap-4">
            <LocalPhoto name={local.name || 'You'} url={photo} />
            <p className="min-w-0 flex-1 break-words text-[24px] font-extrabold leading-tight" data-testid="profile-name">{local.name || 'You'}</p>
          </div>}
          <Activity current={a.current} longest={a.longest} total={a.total} to="/streak" />
          {!accountsEnabled ? null : session === undefined || (session && mine === undefined && !error) ? <p className="flex justify-center py-12 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>
            : error ? <div className="py-10 text-center"><p className="text-silver">Your posts couldn’t load. Check your connection.</p><button onClick={() => void reload()} className="btn-ghost mt-4">Try again</button></div>
            : session ? <section className="mt-6"><p className="mb-4 text-[17px] font-bold">Set up your profile</p><ProfileEditor initial={mine ?? null} onSaved={() => void reload()} /></section>
            : <section className="card mt-6 p-5"><p className="mb-4 text-[17px] font-bold">Sign in to post and follow people</p><SignInButtons /></section>}
          <Link to="/settings?s=you" className="mt-5 flex h-12 items-center justify-center gap-2 text-[15px] font-semibold text-accent"><Lock size={15} /> My details and goals</Link>
        </>
      )}
    </div>
  );
}

/** Before signing in, the photo stays on this phone. */
function LocalPhoto({ name, url }: { name: string; url?: string }) {
  const file = useRef<HTMLInputElement>(null);
  async function pick(f?: File) {
    if (!f) return;
    try {
      const s = useStore.getState(), p = s.profile!, id = await savePhoto(await cropSquare(f));
      if (p.photoId) void deletePhoto(p.photoId);
      s.saveProfile({ ...p, photoId: id }); haptic([10, 30, 10]); toast('Profile photo updated');
    } catch { toast('That photo couldn’t be opened.'); }
  }
  return (
    <>
      <button onClick={() => file.current?.click()} className="relative shrink-0" aria-label="Change profile photo"><Avatar name={name} photoUrl={url} size={96} /><span className="absolute bottom-0 right-0 grid h-8 w-8 place-items-center rounded-full bg-primary text-on-primary ring-4 ring-bg"><Camera size={14} /></span></button>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
    </>
  );
}
