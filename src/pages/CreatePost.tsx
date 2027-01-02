import { energy } from '@/lib/show';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Camera, CircleHelp, Dumbbell, ImageIcon, Lightbulb, Loader2, Mic, PenLine, SquarePlay, TrendingUp, Utensils, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useMe } from '@/lib/me';
import { goBack } from '@/lib/back';
import { useDay } from '@/lib/hooks';
import { todayKey } from '@/lib/dates';
import { sumEntries } from '@/lib/nutrition';
import { splitName } from '@/lib/foods';
import { MEAL_LABELS, allMeals, feedMeal } from '@/lib/meals';
import { getPhoto, resizeImage } from '@/lib/photos';
import { COMMUNITY_ID, postsById, savePost, type Media, type NewMedia, type Post } from '@/lib/social';
import { MAX_TAGS, MAX_TEXT, MAX_TITLE, POST_KINDS, TOPICS, clock, splitPost, type PostKind } from '@/lib/postKinds';
import { guideIn, guideLink, info } from '@/lib/wellness';
import { GuideCard } from '@/components/Wellness';
import { MAX_PHOTOS, photoFrom, videoFrom } from '@/lib/media';
import type { Meal } from '@/lib/types';
import { SignInButtons } from '@/components/SignIn';
import { toShared } from '@/components/SharedRecipeCard';
import { ProfileEditor } from '@/components/social/ProfileEditor';
import { VoiceNote } from '@/components/social/PostMedia';
import { Recorder } from '@/components/social/Recorder';
import { Sheet, cx, fmt } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { aiAllowed } from '@/lib/aiOk';
import { haveChecked } from '@/lib/phoneAlerts';

const KIND_ICON: Record<PostKind, typeof Mic> = { journey: TrendingUp, meal: Utensils, workout: Dumbbell, tip: Lightbulb, question: CircleHelp, general: PenLine };
/** Something attached, with a link to show it on this phone. */
type Item = { key: string; m: Media | NewMedia; url?: string; label: string };

/** Create Post, and Edit post (/post/:id/edit). Words, photos, a video, a voice note, a type if you like, then Post. */
export default function CreatePost() {
  const nav = useNavigate(), { id } = useParams(), [params] = useSearchParams();
  const { session, id: me, me: mine, rich, error, reload } = useMe();
  const [old, setOld] = useState<Post | null | undefined>(id ? undefined : null);
  useEffect(() => { if (id && me) postsById([id]).then((r) => setOld(r[0] && r[0].user_id === me ? r[0] : null), () => setOld(null)); }, [id, me]);
  const wait = session === undefined || (session && mine === undefined) || (id && me && old === undefined);
  if (wait) return <Page onClose={() => goBack(nav, '/feed')}><p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p></Page>;
  if (!session) return <Page onClose={() => goBack(nav, '/feed')}><p className="mb-4 text-[17px] font-semibold">Sign in to post</p><SignInButtons /></Page>;
  if (!mine?.username) return <Page title="Your profile" onClose={() => goBack(nav, '/feed')}>{error && <p className="mb-3 text-danger">{error}</p>}<ProfileEditor initial={mine ?? null} onSaved={() => void reload()} /></Page>;
  if (id && !old) return <Page title="Edit post" onClose={() => goBack(nav, '/feed')}><p className="py-10 text-center text-silver">That post is no longer available.</p></Page>;
  return <Composer key={old?.id ?? 'new'} old={old ?? undefined} rich={rich} groupId={old?.group_id ?? COMMUNITY_ID} from={params} />;
}

function Page({ title = 'Create Post', onClose, right, children }: { title?: string; onClose: () => void; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <header className="pt-safe sticky top-0 z-20 -mx-5 grid grid-cols-[76px_1fr_76px] items-center bg-bg/90 px-5 pb-3 backdrop-blur-xl">
        <button onClick={onClose} className="-ml-2 grid h-11 w-11 place-items-center rounded-full" aria-label="Close" data-testid="close-post"><X size={24} /></button>
        <h1 className="text-center text-[18px] font-bold">{title}</h1>
        <span className="flex justify-end">{right}</span>
      </header>
      {children}
    </div>
  );
}

function Composer({ old, rich, groupId, from }: { old?: Post; rich: boolean; groupId: string; from: URLSearchParams }) {
  const nav = useNavigate();
  const { entries } = useDay(todayKey());
  const meals = allMeals(entries.map((e) => e.meal)).filter((m) => entries.some((e) => e.meal === m));
  const customFoods = useStore((s) => s.customFoods);
  const recipes = useMemo(() => customFoods.filter((c) => c.recipe && !c.archived), [customFoods]);
  const startKind = (from.get('type') as PostKind | null);
  const [title, setTitle] = useState(old?.title ?? from.get('title') ?? recipes.find((r) => r.id === from.get('recipe'))?.name ?? '');
  const [start] = useState(() => guideIn(old?.caption));
  const [text, setText] = useState(old ? start.text : from.get('text') ?? '');
  const [guide, setGuide] = useState(old ? start.guide : info(from.get('guide') ?? ''));
  const [kind, setKind] = useState<PostKind | null>(old ? old.kind ?? null : POST_KINDS.some((k) => k.id === startKind) ? startKind : from.get('recipe') ? 'meal' : null);
  const [tags, setTags] = useState<string[]>(old?.tags ?? []);
  const [items, setItems] = useState<Item[]>(() => (old?.media ?? []).map((m) => ({ key: m.path, m, url: m.type === 'video' ? m.thumbUrl : m.url, label: m.label ?? '' })));
  const [meal, setMeal] = useState<Meal | null>(null);
  const [recipe, setRecipe] = useState(from.get('recipe') ?? '');
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(false), [voice, setVoice] = useState(false);
  const [picked, setPicked] = useState(false);
  const photo = useRef<HTMLInputElement>(null), video = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const eaten = meal ? entries.filter((e) => e.meal === meal) : [], total = sumEntries(eaten);
  const pics = items.filter((i) => i.m.type === 'image'), clips = items.filter((i) => i.m.type === 'video'), sound = items.find((i) => i.m.type === 'audio');
  const ready = !!title.trim() || !!text.trim() || items.length > 0 || !!meal || !!recipe || !!guide;
  const changed = old ? picked || title !== old.title || text !== start.text || guide !== start.guide : ready;

  const show = (m: NewMedia): Item => { const b = m.type === 'video' ? m.thumb : m.blob; const url = b && URL.createObjectURL(b); if (url) urls.current.push(url); return { key: Math.random().toString(36).slice(2), m, url, label: '' }; };
  async function add(files: FileList | null, make: (f: File) => Promise<NewMedia>, type: Media['type'], max: number) {
    const list = [...(files ?? [])];
    if (!list.length) return;
    const have = items.filter((i) => i.m.type === type).length, room = max - have;
    if (type === 'image' && list.length > room) toast(`Up to ${max} photos in a post`);
    setLoading(true);
    try {
      const made: Item[] = [];
      for (const f of type === 'image' ? list.slice(0, Math.max(0, room)) : list.slice(0, 1)) made.push(show(await make(f)));
      // One video and one voice note per post: a new one takes the old one's place.
      setItems((x) => [...(type === 'image' ? x : x.filter((i) => i.m.type !== type)), ...made]); setPicked(true);
    } catch (e) { toast((e as Error).message); } finally { setLoading(false); }
  }
  const drop = (key: string) => { setItems((x) => x.filter((i) => i.key !== key)); setPicked(true); };

  async function post() {
    if (busy || !ready) return;
    setBusy(true);
    try {
      let media = items.map((i) => ({ ...i.m, label: kind === 'journey' && i.m.type === 'image' ? i.label.trim() || undefined : undefined }));
      // A logged meal brings its own photo when none was added.
      if (!old && !media.length && eaten.length) {
        const pid = eaten.find((e) => e.photoId)?.photoId, b = pid ? await getPhoto(pid) : undefined;
        if (b) media = [{ type: 'image', blob: await resizeImage(b, 1440), label: undefined }];
      }
      const rec = recipes.find((c) => c.id === recipe);
      const names = eaten.map((e) => splitName(e.food.name).title);
      const spare = names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` + ${names.length - 3} more` : '') : rec?.name ?? (sound && !pics.length && !clips.length ? 'Voice note' : clips.length ? 'Video' : 'Photo');
      const said = splitPost(title, text, guide && !items.length && !eaten.length && !rec ? guide.title : spare);
      // A guide travels as its link, at the end of the words.
      if (guide) said.caption = `${said.caption.slice(0, MAX_TEXT - 120)}\n\n${guideLink(guide.id)}`.trim();
      // An AI looks at every post for nudity, violence and scams, so posting needs the same yes.
      await aiAllowed('Posts are checked by AI to keep people safe, so posting needs your OK. Your post is still here.');
      const id = await savePost({
        groupId, ...said, kind, tags, media,
        ...(eaten.length ? { meal: feedMeal(meal!), kcal: total.kcal, protein: total.protein, carbs: total.carbs, fat: total.fat } : {}),
        ...(rec ? { recipe: toShared(rec) ?? undefined } : {}),
      }, old);
      haveChecked(id);
      haptic([10, 30, 10]); toast(old ? 'Post updated' : 'Posted');
      nav(old ? `/post/${id}` : '/feed', { replace: true });
    } catch (e) { toast((e as Error).message || 'That didn’t post. Your words are still here, so try again.'); setBusy(false); }
  }
  const close = () => { if (changed && !busy && !confirm(old ? 'Leave without saving your changes?' : 'Discard this post?')) return; goBack(nav, '/feed'); };
  const flipTag = (t: string) => { haptic(); setPicked(true); setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : x.length < MAX_TAGS ? [...x, t] : (toast(`Pick up to ${MAX_TAGS}`), x))); };
  const tool = 'flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-raised text-[14px] font-medium transition active:scale-[.97] disabled:opacity-50';

  return (
    <Page title={old ? 'Edit post' : 'Create Post'} onClose={close} right={
      <button onClick={() => void post()} disabled={busy || loading || !ready} className="hit h-10 rounded-full bg-primary px-5 text-[15px] font-semibold text-on-primary transition active:scale-95 disabled:opacity-40" data-testid="publish">{busy ? <Loader2 size={18} className="animate-spin" aria-label="Posting" /> : old ? 'Save' : 'Post'}</button>
    }>
      <div className="rounded-[20px] border border-line bg-surface p-4">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={MAX_TITLE} aria-label="Title, optional" placeholder="Title (optional)" className="w-full bg-transparent pb-2 text-[18px] font-bold outline-none placeholder:font-semibold placeholder:text-silver" data-testid="post-title" />
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={rich ? MAX_TEXT : 500} rows={5} aria-label="Your post" placeholder="Share a meal, your journey, a win or ask a question…" className="w-full resize-none bg-transparent text-[16px] leading-relaxed outline-none placeholder:text-silver" data-testid="post-text" />
      </div>

      {(pics.length > 0 || clips.length > 0) && (
        <div className="no-scrollbar -mx-5 mt-3 flex gap-2.5 overflow-x-auto px-5" data-testid="attached">
          {[...pics, ...clips].map((i, n) => (
            <div key={i.key} className="w-32 shrink-0">
              <div className="relative h-32 overflow-hidden rounded-2xl bg-raised">
                {i.url ? <img src={i.url} alt={i.m.type === 'video' ? 'Your video' : `Photo ${n + 1}`} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center"><SquarePlay /></span>}
                {i.m.type === 'video' && <span className="num absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[12px] font-semibold text-white"><SquarePlay size={12} />{clock(i.m.seconds)}</span>}
                <button onClick={() => drop(i.key)} className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white" aria-label={i.m.type === 'video' ? 'Remove video' : `Remove photo ${n + 1}`}><X size={15} /></button>
              </div>
              {rich && kind === 'journey' && i.m.type === 'image' && <input value={i.label} onChange={(e) => { const v = e.target.value; setPicked(true); setItems((x) => x.map((y) => (y.key === i.key ? { ...y, label: v } : y))); }} maxLength={20} placeholder={`Week ${n * 7 + 1}`} aria-label={`Label for photo ${n + 1}, optional`} className="mt-1.5 h-10 w-full rounded-xl bg-raised px-3 text-[14px] outline-none placeholder:text-silver" />}
            </div>
          ))}
        </div>
      )}
      {guide && <div className="relative mt-3" data-testid="attached-guide"><GuideCard g={guide} still className="pointer-events-none !pr-14" /><button onClick={() => { haptic(); setGuide(undefined); }} className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center" aria-label="Remove guide"><X size={18} /></button></div>}
      {sound && <div className="mt-3"><VoiceNote url={sound.url} seconds={sound.m.seconds} onRemove={() => drop(sound.key)} /></div>}

      <div className={cx('mt-3 grid gap-2.5', rich ? 'grid-cols-4' : 'grid-cols-2')}>
        <button onClick={() => photo.current?.click()} disabled={loading} className={tool}><ImageIcon size={22} /> Photo</button>
        {rich && <button onClick={() => video.current?.click()} disabled={loading} className={tool}><SquarePlay size={22} /> Video</button>}
        <button onClick={() => camera.current?.click()} disabled={loading} className={tool}><Camera size={22} /> Camera</button>
        {rich && <button onClick={() => { haptic(); setVoice(true); }} disabled={loading} className={tool}><Mic size={22} /> Voice</button>}
      </div>
      {loading && <p className="mt-2 flex items-center gap-2 text-[14px] text-silver" role="status"><Loader2 size={15} className="animate-spin" /> Getting it ready…</p>}
      <input ref={photo} type="file" accept="image/*" multiple={rich} hidden data-testid="file-photo" onChange={(e) => { void add(e.target.files, photoFrom, 'image', rich ? MAX_PHOTOS : 1).then(() => { if (photo.current) photo.current.value = ''; }); }} />
      <input ref={video} type="file" accept="video/mp4,video/quicktime,video/webm,video/*" hidden data-testid="file-video" onChange={(e) => { void add(e.target.files, videoFrom, 'video', 1).then(() => { if (video.current) video.current.value = ''; }); }} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden data-testid="file-camera" onChange={(e) => { void add(e.target.files, photoFrom, 'image', rich ? MAX_PHOTOS : 1).then(() => { if (camera.current) camera.current.value = ''; }); }} />

      {rich && (
        <section className="mt-6">
          <h2 className="px-1 text-[17px] font-bold">Post type <span className="font-normal text-silver">(optional)</span></h2>
          <div className="card mt-2.5 divide-y divide-line px-4" role="group" aria-label="Post type">
            {POST_KINDS.map((k) => { const I = KIND_ICON[k.id], on = kind === k.id; return (
              <button key={k.id} onClick={() => { haptic(); setPicked(true); setKind(on ? null : k.id); }} aria-pressed={on} className="flex w-full items-center gap-3.5 py-3 text-left" data-testid={`kind-${k.id}`}>
                <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-full', on ? 'bg-accent/10 text-accent' : 'bg-raised')}><I size={20} /></span>
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold leading-snug">{k.label}</span><span className="block text-[14px] text-silver">{k.sub}</span></span>
                <span className={cx('h-6 w-6 shrink-0 rounded-full border-2 transition', on ? 'border-[7px] border-primary' : 'border-line')} />
              </button>
            ); })}
          </div>
        </section>
      )}

      {!old && meals.length > 0 && (
        <section className="mt-6" data-testid="attach-meal">
          <h2 className="px-1 text-[17px] font-bold">Add a meal from today</h2>
          <div className="mt-2.5 flex flex-wrap gap-2">{meals.map((m) => <button key={m} onClick={() => { haptic(); setMeal(meal === m ? null : m); if (meal !== m && !kind) setKind('meal'); }} aria-pressed={meal === m} className={cx('chip', meal === m && 'chip-on')}>{MEAL_LABELS[m]}</button>)}</div>
          {eaten.length > 0 && <p className="num mt-2 px-1 text-[14px] text-silver">{eaten.map((e) => splitName(e.food.name).title).join(', ')} · {energy(total.kcal)} · {fmt(total.protein)} g protein</p>}
        </section>
      )}
      {!old && recipes.length > 0 && (
        <section className="mt-6">
          <h2 className="px-1 text-[17px] font-bold">Add one of your recipes</h2>
          <div className="no-scrollbar -mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5">{recipes.map((r) => <button key={r.id} onClick={() => { haptic(); setRecipe(recipe === r.id ? '' : r.id); }} aria-pressed={recipe === r.id} className={cx('chip shrink-0', recipe === r.id && 'chip-on')}>{r.name}</button>)}</div>
        </section>
      )}
      {rich && (
        <section className="mt-6">
          <h2 className="px-1 text-[17px] font-bold">Topics <span className="font-normal text-silver">(optional)</span></h2>
          <div className="mt-2.5 flex flex-wrap gap-2" data-testid="topics">{TOPICS.map((t) => <button key={t} onClick={() => flipTag(t)} aria-pressed={tags.includes(t)} className={cx('chip', tags.includes(t) && 'chip-on')}>{t}</button>)}</div>
        </section>
      )}
      <Sheet open={voice} onClose={() => setVoice(false)} title="Voice note">{voice && <Recorder onDone={(m) => { setItems((x) => [...x.filter((i) => i.m.type !== 'audio'), show(m)]); setPicked(true); setVoice(false); }} />}</Sheet>
    </Page>
  );
}
