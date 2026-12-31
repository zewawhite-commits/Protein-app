import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import { cropSquare, deletePhoto, getPhoto, savePhoto } from '@/lib/photos';
import { saveMyProfile, uploadAvatar, usernameAvailable, type MyProfile } from '@/lib/social';
import { MAX_INTERESTS, TOPICS } from '@/lib/postKinds';
import { useMeStore } from '@/lib/me';
import { useStore } from '@/store/useStore';
import { Avatar } from '../Avatar';
import { cx } from '../ui';
import { haptic, toast } from '../fx';

/** Set up or edit your public profile: photo, name, @username, bio and interests. Who sees what is in Privacy. */
export function ProfileEditor({ initial, onSaved, onCancel }: { initial: MyProfile | null; onSaved: () => void; onCancel?: () => void }) {
  const mine = useStore((s) => s.profile), saveProfile = useStore((s) => s.saveProfile);
  const rich = useMeStore((s) => s.rich);
  const startName = initial?.display_name && initial.display_name !== 'Member' ? initial.display_name : mine?.name ?? '';
  const [name, setName] = useState(startName);
  // Suggest a username from their name so setup is one tap (they can change it).
  const [username, setUsername] = useState(initial?.username ?? (startName ? `${startName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'user'}${Math.floor(100 + Math.random() * 900)}` : ''));
  const [bio, setBio] = useState(initial?.bio ?? '');
  const [likes, setLikes] = useState<string[]>(initial?.interests ?? []);
  const [photoUrl, setPhotoUrl] = useState(initial?.photoUrl);
  const [newPhoto, setNewPhoto] = useState<Blob | null>(null);
  const [free, setFree] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const valid = /^[a-z0-9_]{3,20}$/.test(username);
  // Use the photo they already added in the app, if any.
  useEffect(() => {
    if (initial?.photoUrl || !mine?.photoId) return;
    void getPhoto(mine.photoId).then((b) => { if (b) { setNewPhoto(b); setPhotoUrl(URL.createObjectURL(b)); } });
  }, [initial?.photoUrl, mine?.photoId]);
  useEffect(() => {
    if (!valid || username === initial?.username) { setFree(null); return; }
    const t = setTimeout(() => { usernameAvailable(username).then(setFree, () => setFree(null)); }, 400);
    return () => clearTimeout(t);
  }, [username, valid, initial?.username]);

  async function save() {
    setBusy(true);
    try {
      await saveMyProfile({ display_name: name, username, bio, interests: likes });
      if (newPhoto) {
        await uploadAvatar(newPhoto);
        if (mine) { const id = await savePhoto(newPhoto); if (mine.photoId) void deletePhoto(mine.photoId); saveProfile({ ...mine, photoId: id, name: name.trim() || mine.name }); }
      } else if (mine && name.trim() && name.trim() !== mine.name) saveProfile({ ...mine, name: name.trim() });
      haptic([10, 30, 10]); toast('Profile saved'); onSaved();
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  }
  const flip = (t: string) => { haptic(); setLikes((l) => (l.includes(t) ? l.filter((x) => x !== t) : l.length < MAX_INTERESTS ? [...l, t] : (toast(`Pick up to ${MAX_INTERESTS}`), l))); };

  return (
    <div data-testid="profile-editor">
      <button onClick={() => fileRef.current?.click()} className="relative mx-auto block" aria-label="Change profile photo">
        <Avatar name={name || 'You'} photoUrl={photoUrl} size={104} />
        <span className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full bg-primary text-on-primary ring-4 ring-bg"><ImagePlus size={16} /></span>
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden data-testid="avatar-file" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        try { const sq = await cropSquare(f); setNewPhoto(sq); setPhotoUrl(URL.createObjectURL(sq)); } catch { toast('That photo couldn’t be opened.'); }
      }} />
      <label className="label mt-5" htmlFor="pe-name">Name</label>
      <input id="pe-name" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Your name" autoComplete="name" />
      <label className="label mt-4" htmlFor="pe-user">Username</label>
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-silver">@</span>
        <input id="pe-user" className="field pl-9" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20))} placeholder="yourname" autoCapitalize="none" autoComplete="off" />
      </div>
      {(username !== initial?.username) && <p className={cx('mt-1.5 text-sm', !username ? 'text-silver' : !valid || free === false ? 'text-danger' : 'text-accent')} role="status">
        {!username ? '3–20 letters, numbers or _' : !valid ? 'At least 3 characters: letters, numbers or _' : free === false ? 'That username is taken' : free ? 'Available' : ' '}
      </p>}
      {rich && (
        <>
          <label className="label mt-4" htmlFor="pe-bio">Bio</label>
          <textarea id="pe-bio" className="field !h-auto resize-none py-3" rows={3} maxLength={160} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="What you’re into and what you’re working on" />
          <p className="num mt-1 text-right text-[13px] text-silver">{bio.length}/160</p>
          <p className="label mt-2">Interests</p>
          <div className="flex flex-wrap gap-2" data-testid="interests">{TOPICS.map((t) => <button key={t} type="button" onClick={() => flip(t)} aria-pressed={likes.includes(t)} className={cx('chip !h-10', likes.includes(t) && 'chip-on')}>{t}</button>)}</div>
        </>
      )}
      <button onClick={save} disabled={busy || !valid || free === false || !name.trim()} className="btn-primary mt-6 w-full">{busy ? <Loader2 size={18} className="animate-spin" /> : 'Save profile'}</button>
      {onCancel && <button onClick={onCancel} className="mt-1 h-12 w-full font-semibold text-silver">Cancel</button>}
    </div>
  );
}
