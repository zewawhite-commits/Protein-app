import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Loader2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { goBack } from '@/lib/back';
import { useMe } from '@/lib/me';
import { blockedList, getPrivacy, restrict, restrictedList, savePrivacy, unblock, type Audience, type DmFrom, type Privacy } from '@/lib/dm';
import type { PublicProfile } from '@/lib/social';
import { BackHeader } from '@/components/BackHeader';
import { Avatar } from '@/components/Avatar';
import { SignInButtons } from '@/components/SignIn';
import { Connections } from '@/components/social/Connections';
import { Sheet, cx } from '@/components/ui';
import { toast } from '@/components/fx';

const DM: [DmFrom, string, string][] = [
  ['everyone', 'Everyone', 'New people arrive in Requests'],
  ['following', 'People I follow', 'Nobody else can start a chat'],
  ['followers', 'My followers', 'Nobody else can start a chat'],
  ['nobody', 'Nobody', 'People you’ve accepted can still reply'],
];
const SEE: [Audience, string, string][] = [['everyone', 'Everyone', ''], ['followers', 'My followers', ''], ['nobody', 'Only me', '']];
const NOTIFY: [string, string][] = [['message', 'Messages'], ['request', 'Message requests'], ['request_accepted', 'Accepted requests'], ['follow', 'Followers and follow requests'], ['like', 'Likes'], ['comment', 'Comments and replies'], ['security', 'Account and security']];
type Person = PublicProfile & { user_id: string };
type Choice = { key: 'dm_from' | 'posts_to' | 'progress_to' | 'activity_to'; title: string };

/** Who can contact me and what others see. The database enforces every choice here. */
export default function PrivacySettings() {
  const nav = useNavigate(), { session, rich } = useMe();
  const aiOk = useStore((s) => !!s.settings.aiOkAt), updateSettings = useStore((s) => s.updateSettings);
  const [mine, setMine] = useState(false);
  const [p, setP] = useState<Privacy | null>(null), [failed, setFailed] = useState('');
  const [blocked, setBlocked] = useState<Person[] | null>(null), [limited, setLimited] = useState<Person[] | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null), [people, setPeople] = useState<'blocked' | 'restricted' | null>(null);
  const load = () => { setFailed(''); getPrivacy().then(setP, (e: Error) => setFailed(e.message)); blockedList().then(setBlocked, () => setBlocked([])); restrictedList().then(setLimited, () => setLimited([])); };
  useEffect(() => { if (session) load(); }, [session]);
  const set = async (patch: Partial<Privacy>) => {
    if (!p) return;
    setP({ ...p, ...patch });
    try { await savePrivacy(patch); toast('Saved'); } catch (e) { setP(p); toast((e as Error).message); }
  };
  // On a private profile "Everyone" can only ever mean the followers I approved.
  const shown = (k: Choice['key']) => (k === 'dm_from' ? DM.find(([v]) => v === p![k])?.[1] : p!.private_profile && p![k] === 'everyone' ? 'My followers' : SEE.find(([v]) => v === p![k])?.[1]) ?? '';
  const options: [string, string, string][] = choice?.key === 'dm_from' ? DM : p?.private_profile ? SEE.slice(1) : SEE;
  const pick = (k: Choice['key'], title: string) => <Row key={k} label={title} value={shown(k)} onClick={() => setChoice({ key: k, title })} testId={`privacy-${k}`} />;
  const list = people === 'blocked' ? blocked : limited;
  const free = async (id: string) => {
    try { if (people === 'blocked') { await unblock(id); setBlocked((b) => (b ?? []).filter((x) => x.user_id !== id)); toast('Unblocked'); } else { await restrict(id, false); setLimited((b) => (b ?? []).filter((x) => x.user_id !== id)); toast('Unrestricted'); } }
    catch (e) { toast((e as Error).message); }
  };
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <BackHeader title="Privacy" onBack={() => goBack(nav, '/settings')} />
      {session === null ? <div className="card p-5"><p className="mb-3 font-semibold">Sign in to manage your privacy</p><SignInButtons /></div>
        : failed ? <div className="py-16 text-center"><p className="text-silver">{failed}</p><button onClick={load} className="btn-ghost mt-4">Try again</button></div>
        : !p ? <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p> : (
        <div className="space-y-7">
          <Group title="Profile">
            <Toggle on={p.private_profile} label="Private profile" sub={p.private_profile ? 'Only followers you approve see your posts' : 'Anyone can follow you'} onChange={(v) => void set({ private_profile: v })} testId="privacy-private" />
            {rich ? <>{pick('posts_to', 'Who can see my posts')}{pick('progress_to', 'Who can see my meals and progress')}{pick('activity_to', 'Who can see my streak and activity')}</>
              : <Toggle on={p.show_activity} label="Show my streak and activity" onChange={(v) => void set({ show_activity: v })} />}
          </Group>
          <Group title="Messages">
            {pick('dm_from', 'Who can message me')}
            {rich && <Toggle on={p.trust_followers ?? p.private_profile} label="Followers skip Requests" sub="Their messages go straight to Chats" onChange={(v) => void set({ trust_followers: v })} testId="privacy-trust" />}
            <Toggle on={p.read_receipts} label="Read receipts" sub="Let people see when you’ve read their messages" onChange={(v) => void set({ read_receipts: v })} />
            {rich && <Toggle on={p.show_online} label="Show when I’m online" sub="Between you and people you chat with, when you both have it on" onChange={(v) => void set({ show_online: v })} testId="privacy-online" />}
          </Group>
          <Group title="People">
            <Row label="Following and followers" value="" onClick={() => setMine(true)} testId="privacy-connections" />
            <Row label="Blocked" value={blocked ? String(blocked.length) : ''} onClick={() => setPeople('blocked')} testId="privacy-blocked" />
            <Row label="Restricted" value={limited ? String(limited.length) : ''} onClick={() => setPeople('restricted')} />
          </Group>
          <Group title="Notify me about">{NOTIFY.map(([k, l]) => <Toggle key={k} on={p.notify[k] !== false} label={l} onChange={(v) => void set({ notify: { ...p.notify, [k]: v } })} />)}</Group>
          <Group title="Your data">
            <Go to="/settings?s=data" label="Download my data" /><Go to="/privacy" label="Privacy policy" /><Go to="/settings?s=account" label="Delete my account" danger />
          </Group>
        </div>
      )}
      <div className="mt-7"><Group title="AI">
        <Toggle on={aiOk} label="Let AI use my details" sub="For scans, Coach and plans. Sent to Anthropic, who make the AI" onChange={(v) => updateSettings({ aiOkAt: v ? Date.now() : undefined })} testId="privacy-ai" />
      </Group></div>
      <Sheet open={!!choice} onClose={() => setChoice(null)} title={choice?.title}>
        {choice && p && <div className="divide-y divide-line" role="radiogroup" aria-label={choice.title}>{options.map(([v, l, sub]) => {
          const on = l === shown(choice.key);
          return <button key={v} role="radio" aria-checked={on} onClick={() => { setChoice(null); if (!on) void set({ [choice.key]: v }); }} className="flex min-h-[56px] w-full items-center justify-between gap-3 text-left"><span><span className="block font-semibold">{l}</span>{sub && <span className="text-[14px] text-silver">{sub}</span>}</span><span className={cx('h-5 w-5 shrink-0 rounded-full border-2', on ? 'border-[6px] border-primary' : 'border-line')} /></button>;
        })}</div>}
      </Sheet>
      <Sheet open={mine} onClose={() => setMine(false)} title="Following and followers">{mine && <Connections />}</Sheet>
      <Sheet open={!!people} onClose={() => setPeople(null)} title={people === 'blocked' ? 'Blocked' : 'Restricted'}>
        <p className="text-[15px] text-silver">{people === 'blocked' ? 'They can’t find you, follow you, message you or see your posts. They aren’t told.' : 'Their messages wait in Requests, and they don’t see when you’ve read them.'}</p>
        {!list ? <p className="flex justify-center py-8 text-silver"><Loader2 className="animate-spin" /></p> : !list.length ? <p className="py-8 text-center text-silver">Nobody here.</p> : (
          <ul className="mt-2 divide-y divide-line">{list.map((x) => (
            <li key={x.user_id} className="flex items-center gap-3 py-3"><Avatar name={x.display_name} color={x.avatar} photoUrl={x.photoUrl} size={42} />
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{x.display_name}</span>{x.username && <span className="block truncate text-[14px] text-silver">@{x.username}</span>}</span>
              <button onClick={() => void free(x.user_id)} className="chip !h-10 shrink-0">{people === 'blocked' ? 'Unblock' : 'Unrestrict'}</button></li>
          ))}</ul>
        )}
      </Sheet>
    </div>
  );
}
function Group({ title, children }: { title: string; children: ReactNode }) { return <section><h2 className="mb-2 text-[17px] font-bold">{title}</h2><div className="card divide-y divide-line px-4">{children}</div></section>; }
function Row({ label, value, onClick, testId }: { label: string; value: string; onClick: () => void; testId?: string }) {
  return <button onClick={onClick} data-testid={testId} className="flex min-h-[58px] w-full items-center gap-3 py-2 text-left"><span className="flex-1 font-semibold">{label}</span><span className="shrink-0 text-[15px] text-silver">{value}</span><ChevronRight size={17} className="shrink-0 text-dim" /></button>;
}
function Go({ to, label, danger }: { to: string; label: string; danger?: boolean }) { return <Link to={to} className={cx('flex min-h-[58px] items-center font-semibold', danger && 'text-danger')}><span className="flex-1">{label}</span><ChevronRight size={17} className="text-dim" /></Link>; }
function Toggle({ on, label, sub, onChange, testId }: { on: boolean; label: string; sub?: string; onChange: (v: boolean) => void; testId?: string }) {
  return <label className="flex min-h-[58px] items-center justify-between gap-3 py-2"><span><span className="block font-semibold">{label}</span>{sub && <span className="block text-[14px] text-silver">{sub}</span>}</span><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} data-testid={testId} className="switch" /></label>;
}
