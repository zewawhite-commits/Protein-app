import { NATIVE } from '@/lib/web';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Bookmark, CalendarCheck, Check, ChevronRight, ExternalLink, History, LayoutGrid, Loader2, PencilLine, Search, Share2, ShieldAlert, SlidersHorizontal, Stethoscope, X, type LucideIcon } from 'lucide-react';
import { BASIS, CATS, FRONT, GuideError, KINDS, WHEN, doneNow, findGuides, info, isDone, lastDays, narrow, suggest, useGuide, useLibrary, useRecentGuides, useSavedGuides, type Basis, type Cat, type Filters, type GuideInfo, type GuideKind, type GuideText, type When } from '@/lib/wellness';
import { useSession } from '@/lib/account';
import { useHasTier } from '@/lib/perks';
import { useDay } from '@/lib/hooks';
import { useDetails } from '@/lib/nutrientDetails';
import { goBack } from '@/lib/back';
import { todayKey } from '@/lib/dates';
import { NUTRIENTS, type ExtraKey } from '@/lib/nutrients';
import { knownTotals } from '@/lib/nutrition';
import { useStore } from '@/store/useStore';
import { BackButton } from '@/components/BackHeader';
import { NutrientList } from '@/components/Nutrients';
import { SignInButtons } from '@/components/SignIn';
import { GuideRow, GuideTile, Photo, Rail, SaveGuide, ShareGuide, kindName } from '@/components/Wellness';
import { COVER, catPhoto, guidePhoto } from '@/lib/wellnessPhotos';
import { Sheet, cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';

type View = 'all' | 'saved' | 'recent' | 'routines';
const VIEWS: Record<View, string> = { all: 'All topics', saved: 'Saved', recent: 'Recently viewed', routines: 'My routines' };

/** The Wellness Library: its own page, for members. */
export default function Library() {
  const nav = useNavigate(), plus = useHasTier('plus'), owner = useStore((s) => s.settings.adminMode), { list: everything } = useLibrary();
  const [params, setParams] = useSearchParams(), [filtering, setFiltering] = useState(false);
  const cat = CATS.find((c) => c.id === params.get('cat')), view = (params.get('saved') === '1' ? 'saved' : params.get('view')) as View | null, topic = params.get('sub') ?? '';
  const f: Filters = { kind: (params.get('kind') as GuideKind) || undefined, cat: cat ? undefined : (params.get('in') as Cat) || undefined, easy: params.get('easy') === '1' || undefined, time: (params.get('time') as Filters['time']) || undefined, when: (params.get('when') as When) || undefined };
  const on = Object.values(f).filter(Boolean).length;
  const [q, setQ] = useState(params.get('q') ?? '');
  const saved = useSavedGuides(), recent = useRecentGuides();
  const put = (o: Record<string, string | undefined>) => { const n = new URLSearchParams(params); for (const [k, v] of Object.entries(o)) if (v) n.set(k, v); else n.delete(k); setParams(n, { replace: true }); };
  const go = (o: Record<string, string>) => { haptic(); setQ(''); setParams(o); window.scrollTo(0, 0); };
  const pool = view === 'saved' ? saved : view === 'recent' ? recent : cat ? everything.filter((g) => g.cat === cat.id) : everything;
  const subs = cat ? [...new Set(pool.map((g) => g.sub))] : [];
  const found = useMemo(() => (q.trim() ? findGuides(q, pool) : pool), [q, pool]);
  const list = narrow(found, { ...f, sub: q.trim() ? '' : topic });
  const front = !cat && !view && !q.trim() && !on;
  const back = () => (cat || view ? (window.history.state?.idx > 0 ? nav(-1) : setParams({}, { replace: true })) : goBack(nav, '/'));
  const clear = () => { setQ(''); setParams(cat ? { cat: cat.id } : {}, { replace: true }); };

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16" data-testid="library">
      {view || (!front && !cat) ? (
        <header className="pt-safe flex items-center gap-3 pb-4">
          <BackButton onClick={view ? back : clear} />
          <h1 className="page-title min-w-0 flex-1">{view ? VIEWS[view] : 'Wellness Library'}</h1>
        </header>
      ) : cat && plus ? (
        <Top src={catPhoto(cat.id)} onBack={back}>
          <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/10" />
          <div className="absolute inset-x-5 bottom-4 text-white"><h1 className="text-[30px] font-extrabold leading-tight tracking-tight">{cat.label}</h1><p className="num mt-0.5 text-[15px] text-white/85">{pool.length} guides</p></div>
        </Top>
      ) : (
        <>
          <Cover onBack={back}>{owner && <Link to="/library/manage" className={FLOAT} style={{ boxShadow: 'var(--shadow)' }} aria-label="Edit the library" data-testid="manage-library"><PencilLine size={19} /></Link>}</Cover>
          <h1 className="text-[32px] font-extrabold leading-[1.1] tracking-tight">Wellness Library</h1>
        </>
      )}
      {!plus ? <Locked count={everything.length} /> : (
        <>
          {front && <p className="pb-4 pt-1.5 text-[16px] text-silver">Explore, learn and build healthier routines.</p>}
          {view !== 'all' && view !== 'routines' && <div className="flex gap-2.5">
            <label className="relative block min-w-0 flex-1">
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
              <input className={cx('field !h-12 !pl-11', q ? '!pr-11' : '!pr-2 text-ellipsis')} value={q} onChange={(e) => setQ(e.target.value)} placeholder="hair, skin, ingredients, habits…" aria-label="Search the library" />
              {q && <button onClick={() => setQ('')} className="absolute right-0 top-0 grid h-12 w-11 place-items-center text-silver" aria-label="Clear"><X size={17} /></button>}
            </label>
            <button onClick={() => { haptic(); setFiltering(true); }} className={cx('relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl', on ? 'bg-primary text-on-primary' : 'bg-raised')} aria-label={on ? `Filters, ${on} on` : 'Filters'} data-testid="filters"><SlidersHorizontal size={19} /></button>
          </div>}
          {front ? <Front go={go} list={everything} saved={saved} recent={recent} /> : view === 'all' ? <AllTopics go={go} list={everything} /> : view === 'routines' ? <MyRoutines go={go} /> : (
            <>
              {subs.length > 1 && !q.trim() && <div className="no-scrollbar -mx-5 mt-2 flex gap-5 overflow-x-auto border-b border-line px-5" role="group" aria-label="Topic" data-testid="subs">
                {['', ...subs].map((s) => <button key={s || 'all'} onClick={() => { haptic(); put({ sub: s }); }} aria-pressed={topic === s} className={cx('h-11 shrink-0 whitespace-nowrap border-b-2 text-[15px]', topic === s ? 'border-accent font-semibold text-ink' : 'border-transparent text-silver')}>{s || 'All'}</button>)}
              </div>}
              {on > 0 && <p className="mt-3 flex items-center justify-between text-[14px] text-silver" data-testid="filter-line"><span>{list.length} {list.length === 1 ? 'result' : 'results'}</span><button onClick={() => put({ kind: '', in: '', easy: '', time: '', when: '' })} className="hit font-semibold text-accent">Clear filters</button></p>}
              {!list.length ? null : cat && !topic && !q.trim() && !on ? <div data-testid="guide-list">{subs.map((x) => <Rail key={x} title={x} list={list.filter((g) => g.sub === x)} more={() => { haptic(); put({ sub: x }); window.scrollTo(0, 0); }} />)}</div>
                : cat ? <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5" data-testid="guide-list">{list.map((g) => <GuideTile key={g.id} g={g} />)}</div>
                  : <div className="mt-3" data-testid="guide-list">{list.map((g) => <GuideRow key={g.id} g={g} />)}</div>}
              {!list.length && <div className="py-14 text-center text-[15px] text-silver" data-testid="no-guides">{view && !q.trim() && !on ? (view === 'saved' ? 'Tap the bookmark on a guide to keep it here.' : 'Guides you open show up here.') : <>Nothing found.<button onClick={clear} className="hit mx-auto mt-3 block font-semibold text-accent">See everything</button></>}</div>}
            </>
          )}
        </>
      )}
      <FilterSheet open={filtering} onClose={() => setFiltering(false)} f={f} inCat={!!cat} count={list.length} put={put} />
    </div>
  );
}

function FilterSheet({ open, onClose, f, inCat, count, put }: { open: boolean; onClose: () => void; f: Filters; inCat: boolean; count: number; put: (o: Record<string, string | undefined>) => void }) {
  const Chips = ({ label, now, opts, set }: { label: string; now: string | undefined; opts: [string, string][]; set: (v: string) => void }) => (
    <div className="pt-4" role="group" aria-label={label}><h3 className="text-[15px] font-semibold">{label}</h3>
      <div className="mt-2 flex flex-wrap gap-2">{opts.map(([v, l]) => <button key={v} onClick={() => { haptic(); set(now === v ? '' : v); }} aria-pressed={now === v} className={cx('chip', now === v && 'chip-on')}>{l}</button>)}</div>
    </div>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Filters">
      <div data-testid="filter-sheet">
        <Chips label="Show" now={f.kind} opts={KINDS.map((k) => [k.id, k.label])} set={(v) => put({ kind: v, ...(v && v !== 'routine' && { when: '' }) })} />
        <Chips label="Level" now={f.easy ? '1' : ''} opts={[['1', 'Good for beginners']]} set={(v) => put({ easy: v })} />
        <Chips label="Reading time" now={f.time} opts={[['short', 'About a minute'], ['long', 'Longer']]} set={(v) => put({ time: v })} />
        <Chips label="When you do it" now={f.when} opts={(['morning', 'evening', 'weekly'] as const).map((w) => [w, WHEN[w]])} set={(v) => put({ when: v, ...(v && { kind: 'routine' }) })} />
        {!inCat && <Chips label="Topic" now={f.cat} opts={CATS.map((c) => [c.id, c.label])} set={(v) => put({ in: v })} />}
        <button onClick={onClose} className="btn-primary mt-6 w-full" data-testid="show-results">Show {count}</button>
      </div>
    </Sheet>
  );
}

function Go({ icon: I, label, note, onClick, id }: { icon: LucideIcon; label: string; note?: string; onClick: () => void; id: string }) {
  return <button onClick={onClick} className="flex w-full items-center gap-3.5 py-3.5 text-left active:opacity-70" data-testid={id}><I size={21} className="shrink-0 text-accent" /><span className="min-w-0 flex-1 text-[16px] font-semibold">{label}</span>{note && <span className="num shrink-0 text-[14px] text-silver">{note}</span>}<ChevronRight size={18} className="shrink-0 text-dim" /></button>;
}

const FLOAT = 'grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface text-ink transition active:scale-95';
/** A photograph across the top of the page, under the phone's status bar. */
function Top({ src, onBack, right, children }: { src: string; onBack: () => void; right?: ReactNode; children?: ReactNode }) {
  return (
    <header className="relative -mx-5 mb-4">
      <Photo src={src} eager className="h-[300px] rounded-b-[28px]">{children}</Photo>
      <div className="pt-safe absolute inset-x-5 top-0 flex items-center gap-2"><BackButton onClick={onBack} /><span className="flex-1" />{right}</div>
    </header>
  );
}
function Cover({ onBack, children }: { onBack: () => void; children?: ReactNode }) {
  return (
    <header className="relative -mx-5 mb-5">
      <div className="grid h-[320px] grid-cols-[1.25fr_1fr] grid-rows-2 gap-1.5 overflow-hidden rounded-b-[28px]">
        <Photo src={COVER[0]} eager className="row-span-2" /><Photo src={COVER[1]} eager /><Photo src={COVER[2]} eager />
      </div>
      <div className="pt-safe absolute inset-x-5 top-0 flex items-center gap-2"><BackButton onClick={onBack} /><span className="flex-1" />{children}</div>
    </header>
  );
}

function Front({ go, list, saved, recent }: { go: (o: Record<string, string>) => void; list: GuideInfo[]; saved: GuideInfo[]; recent: GuideInfo[] }) {
  const log = useStore((s) => s.routineDays), cycle = useStore((s) => s.settings.cycle?.on), profile = useStore((s) => s.profile);
  const mine = saved.filter((g) => g.kind === 'routine'), done = mine.filter((g) => doneNow(g, log)).length;
  const [now] = useState(() => new Date()), late = now.getHours() >= 15 || now.getHours() < 4;
  const picks = useMemo(() => suggest({ saved: saved.map((g) => g.id), recent: recent.map((g) => g.id), hour: now.getHours(), day: todayKey(), cycle, pregnant: profile?.pregnant, goals: profile?.goals }, list), [saved, recent, list, cycle, profile, now]);
  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {FRONT.map((c) => (
          <button key={c.id} onClick={() => go({ cat: c.id })} className="block text-left transition active:scale-[.98]" data-testid={`cat-${c.id}`}>
            <Photo src={catPhoto(c.id)} className="aspect-[5/6] rounded-[20px]">
              <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 via-45% to-transparent to-80%" />
              <span className="absolute inset-x-3.5 bottom-3 text-white"><span className="block text-[17px] font-bold leading-snug">{c.label}</span><span className="mt-0.5 block text-[13px] text-white/85">Explore guides</span></span>
            </Photo>
          </button>
        ))}
      </div>
      <section className="mt-7" aria-label="Discover"><h2 className="section-title">Discover</h2>
        <div className="mt-1 divide-y divide-line">
          <Go id="all-topics" icon={LayoutGrid} label="All topics" note={`${CATS.length}`} onClick={() => go({ view: 'all' })} />
          <Go id="saved-guides" icon={Bookmark} label="Saved guides and routines" note={saved.length ? `${saved.length}` : ''} onClick={() => go({ view: 'saved' })} />
          <Go id="my-routines" icon={CalendarCheck} label="My wellness routines" note={mine.length ? `${done} of ${mine.length} done` : ''} onClick={() => go({ view: 'routines' })} />
          <Go id="recent-guides" icon={History} label="Recently viewed" note={recent.length ? `${recent.length}` : ''} onClick={() => go({ view: 'recent' })} />
        </div>
      </section>
      <Rail title="For you" testId="for-you" wide list={picks.map((p) => p.g)} why={(g) => picks.find((p) => p.g === g)?.why} />
      <Rail title={late ? 'Evening routines' : 'Morning routines'} list={list.filter((g) => g.when === (late ? 'evening' : 'morning'))} why={(g) => g.sub} more={() => go({ kind: 'routine', when: late ? 'evening' : 'morning' })} />
      <Rail title="From the kitchen" list={list.filter((g) => g.sub === 'Kitchen ingredients')} why={(g) => g.sum} more={() => go({ cat: 'natural', sub: 'Kitchen ingredients' })} />
      <p className="mt-6 text-[13px] text-silver">General information, not medical advice.</p>
    </>
  );
}

function AllTopics({ go, list }: { go: (o: Record<string, string>) => void; list: GuideInfo[] }) {
  return <div data-testid="topic-list">{CATS.map((c) => (
    <button key={c.id} onClick={() => go({ cat: c.id })} className="flex w-full items-center gap-3.5 py-2.5 text-left active:opacity-70" data-testid={`topic-${c.id}`}>
      <Photo src={catPhoto(c.id, true)} className="h-[72px] w-[72px] shrink-0 rounded-2xl" />
      <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{c.label}</span><span className="block text-[14px] text-silver">{c.sub}</span></span><span className="num text-[14px] text-silver">{list.filter((g) => g.cat === c.id).length}</span><ChevronRight size={18} className="shrink-0 text-dim" />
    </button>
  ))}</div>;
}

/** The last seven days of a routine, today last. */
function Week({ id }: { id: string }) {
  const log = useStore((s) => s.routineDays), days = lastDays(7);
  const n = days.filter((d) => isDone(log, id, d)).length;
  return <span className="flex items-center gap-1.5" role="img" aria-label={`Done on ${n} of the last 7 days`} data-testid="week">{days.map((d) => <span key={d} className={cx('h-2.5 w-2.5 rounded-full', isDone(log, id, d) ? 'bg-primary' : 'bg-silver/30', d === days[6] && 'ring-2 ring-accent/40 ring-offset-2 ring-offset-surface')} />)}</span>;
}

/** Marks a routine finished, or takes the mark off. A weekly one counts for the week. */
function useDone(g: GuideInfo) {
  const log = useStore((s) => s.routineDays), set = useStore((s) => s.setRoutineDone), today = todayKey();
  const done = doneNow(g, log, today);
  const flip = () => { haptic(done ? undefined : [10, 30, 10]); if (!done) { set(g.id, today, true); toast('Routine done'); } else for (const d of g.when === 'weekly' ? lastDays(7, today) : [today]) set(g.id, d, false); };
  return { done, flip };
}

function MyRoutines({ go }: { go: (o: Record<string, string>) => void }) {
  const mine = useSavedGuides().filter((g) => g.kind === 'routine');
  if (!mine.length) return <div className="py-14 text-center" data-testid="no-routines"><p className="text-[15px] text-silver">Save a routine and it shows up here, with a tick for each day.</p><button onClick={() => go({ kind: 'routine' })} className="btn-primary mt-5">Find a routine</button></div>;
  const groups = (['morning', 'evening', 'any', 'weekly'] as const).map((w) => [w, mine.filter((g) => (g.when ?? 'any') === w)] as const).filter(([, l]) => l.length);
  return (
    <div data-testid="routine-list">
      {groups.map(([w, l]) => <section key={w} className="mt-2 pb-4"><h2 className="section-title">{WHEN[w]}</h2><div className="divide-y divide-line">{l.map((g) => <RoutineRow key={g.id} g={g} />)}</div></section>)}
      <button onClick={() => go({ kind: 'routine' })} className="hit mt-2 font-semibold text-accent">Find more routines</button>
    </div>
  );
}
function RoutineRow({ g }: { g: GuideInfo }) {
  const { done, flip } = useDone(g);
  return (
    <div className="flex items-center gap-3.5 py-2.5" data-testid="routine-row">
      <Link to={`/library/${g.id}`} className="flex min-w-0 flex-1 items-center gap-3.5"><Photo src={guidePhoto(g, true)} className="h-16 w-16 shrink-0 rounded-2xl" /><span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold leading-snug">{g.title}</span><span className="mt-2 block"><Week id={g.id} /></span></span></Link>
      <button onClick={flip} aria-pressed={done} aria-label={done ? `${g.title}: done. Undo` : `Mark ${g.title} as done`} className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-full', done ? 'bg-primary text-on-primary' : 'bg-raised text-silver')}><Check size={20} strokeWidth={3} /></button>
    </div>
  );
}

/** What people without Plus see, here and on a guide someone shared with them. */
function Locked({ g, count = 0 }: { g?: GuideInfo; count?: number }) {
  return (
    <div className="pt-4" data-testid="library-locked">
      <h2 className="text-[24px] font-extrabold leading-tight">{g ? g.title : 'Look after yourself, naturally'}</h2>
      <p className="mt-2 text-[16px] text-silver">{g ? `${g.sum} This ${kindName(g).toLowerCase()} is in the Wellness Library, which comes with Plus.` : `${Math.floor(count / 10) * 10}+ guides and routines for hair, skin, sleep and daily habits, with the evidence and safety notes for each. It comes with Plus.`}</p>
      <Link to="/premium" className="btn-primary mt-6 w-full">See Plus</Link>
      {!g && <div className="mt-7 grid grid-cols-2 gap-3">{FRONT.map((c) => <Photo key={c.id} src={catPhoto(c.id)} className="aspect-square rounded-[20px]"><span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 via-45% to-transparent to-80%" /><span className="absolute inset-x-3.5 bottom-3 text-[16px] font-bold leading-snug text-white">{c.label}</span></Photo>)}</div>}
    </div>
  );
}

const Loading = () => <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>;
export function GuidePage() {
  const { id = '' } = useParams(), { ready } = useLibrary(), g = info(id);
  // A new article can be newer than the list this phone has: ask before saying it isn't here.
  return g ? <GuideView key={id} g={g} /> : ready ? <Navigate to="/library" replace /> : <Loading />;
}

function GuideView({ g }: { g: GuideInfo }) {
  const nav = useNavigate(), session = useSession(), { text, error, retry } = useGuide(g.id), saw = useStore((s) => s.sawGuide);
  const [sharing, setSharing] = useState(false);
  const why = error instanceof GuideError ? error.why : null;
  useEffect(() => { if (text) saw(g.id); }, [!!text, g.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16" data-testid="guide">
      <Top src={text?.image || guidePhoto(g)} onBack={() => goBack(nav, '/library')} right={text && <><SaveGuide g={g} /><button onClick={() => { haptic(); setSharing(true); }} className={FLOAT} style={{ boxShadow: 'var(--shadow)' }} aria-label="Share"><Share2 size={19} /></button></>} />
      {why === 'plus' ? <Locked g={g} /> : (
        <>
          <p className="text-[14px] font-semibold text-accent">{CATS.find((c) => c.id === g.cat)!.label} · {kindName(g)}</p>
          <h1 className="mt-1 text-[26px] font-extrabold leading-tight tracking-tight">{g.title}</h1>
          <p className="mt-1.5 text-[16px] text-silver">{g.sum}</p>
          {why === 'sign-in' && !session ? <div className="mt-6"><p className="mb-3 font-semibold">Sign in to open this guide</p><SignInButtons /></div>
            : error ? <div className="py-12 text-center"><p className="text-[15px] text-silver">{error.message}</p>{why === 'gone' ? <Link to="/library" replace className="btn-ghost mt-3">See the library</Link> : <button onClick={retry} className="btn-ghost mt-3">Try again</button>}</div>
              : !text ? <Loading /> : <><p className="mt-2 text-[14px] text-silver">{g.min} min read{g.easy ? ' · Good for beginners' : ''}</p><GuideBody g={g} t={text} /></>}
        </>
      )}
      <ShareGuide g={g} open={sharing} onClose={() => setSharing(false)} />
    </div>
  );
}

const DONE = (id: string) => `nutivili-routine:${id}`;
/** Steps to tick off. Ticks are for today, on this phone; a finished routine is kept with the account. */
function Steps({ g, steps }: { g: GuideInfo; steps: [string, string][] }) {
  const today = todayKey(), { done: whole, flip: flipAll } = useDone(g), setDay = useStore((s) => s.setRoutineDone);
  const [done, setDone] = useState<number[]>(() => { try { const d = JSON.parse(localStorage.getItem(DONE(g.id)) ?? '{}') as { day?: string; done?: number[] }; return d.day === today && Array.isArray(d.done) ? d.done.filter((n) => n < steps.length) : []; } catch { return []; } });
  const keep = (next: number[]) => { setDone(next); try { localStorage.setItem(DONE(g.id), JSON.stringify({ day: today, done: next })); } catch { /* storage blocked */ } };
  const flip = (i: number) => {
    haptic(); const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i]; keep(next);
    if (next.length === steps.length) { haptic([10, 30, 10]); setDay(g.id, today, true); toast('Routine done'); }
    else if (done.length === steps.length) setDay(g.id, today, false);
  };
  const all = () => { keep(whole ? [] : steps.map((_, i) => i)); flipAll(); };
  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between"><h2 className="section-title">Steps</h2><span className="num text-[14px] text-silver" data-testid="steps-done">{done.length} of {steps.length}</span></div>
      <ol className="mt-1 divide-y divide-line">
        {steps.map(([t, d], i) => { const on = done.includes(i); return (
          <li key={t}><button onClick={() => flip(i)} aria-pressed={on} className="flex w-full gap-3.5 py-3.5 text-left !font-normal" data-testid="step">
            <span className={cx('num mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[14px] font-bold', on ? 'bg-primary text-on-primary' : 'bg-raised')}>{on ? <Check size={16} strokeWidth={3} /> : i + 1}</span>
            <span><span className={cx('block text-[16px] font-semibold leading-snug', on && 'text-silver')}>{t}</span>{d && <span className="mt-0.5 block text-[15px] leading-relaxed text-silver">{d}</span>}</span>
          </button></li>
        ); })}
      </ol>
      <button onClick={all} aria-pressed={whole} className={cx('mt-3 w-full', whole ? 'btn-ghost' : 'btn-primary')} data-testid="routine-done">{whole ? (g.when === 'weekly' ? 'Done this week. Undo' : 'Done today. Undo') : 'Mark as done'}</button>
      <div className="mt-3.5 flex items-center justify-between text-[14px] text-silver"><span>Last 7 days</span><Week id={g.id} /></div>
      <RemindMe g={g} />
    </section>
  );
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const USUAL = { morning: '07:30', evening: '21:00', weekly: '10:00', any: '12:00' } as const;
/** A reminder for this routine, at the person's own time. A weekly one has a day too. */
function RemindMe({ g }: { g: GuideInfo }) {
  const times = useStore((s) => s.settings.routineTimes), update = useStore((s) => s.updateSettings), mine = times?.[g.id];
  const put = (v?: { time: string; day?: number }) => { const next = { ...times }; if (v) next[g.id] = { ...v, title: g.title }; else delete next[g.id]; update({ routineTimes: next }); };
  const flip = async () => {
    haptic();
    if (mine) return put();
    put({ time: USUAL[g.when ?? 'any'], ...(g.when === 'weekly' && { day: 0 }) });
    const st = useStore.getState(); if (!(st.savedGuides ?? []).some((x) => x.id === g.id)) st.toggleSavedGuide(g.id);
    const ok = 'Notification' in window && (Notification.permission === 'granted' || (await Notification.requestPermission().catch(() => 'denied')) === 'granted');
    toast(ok || NATIVE ? 'Reminder on' : 'You’ll see it in the bell. This phone isn’t allowing notifications.');
  };
  return (
    <div className="mt-5 border-t border-line pt-4" data-testid="routine-remind">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">Remind me</span><span className="block text-[14px] text-silver">{NATIVE ? 'Even when the app is closed.' : 'In the bell, and on your phone while Nutivili is open.'}</span></span>
        <button onClick={() => void flip()} role="switch" aria-checked={!!mine} aria-label={`Remind me about ${g.title}`} className={cx('relative h-8 w-14 shrink-0 rounded-full transition', mine ? 'bg-accent' : 'bg-line')}><span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', mine ? 'left-7' : 'left-1')} /></button>
      </div>
      {mine && <div className="mt-3 flex gap-2">
        {mine.day != null && <select value={mine.day} onChange={(e) => put({ ...mine, day: Number(e.target.value) })} className="field !h-11 min-w-0 flex-1 !py-0" aria-label="Day" data-testid="routine-day">{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>}
        <input type="time" value={mine.time} onChange={(e) => e.target.value && put({ ...mine, time: e.target.value })} className="field !h-11 min-w-0 flex-1 !py-0" aria-label="Time" data-testid="routine-time" />
      </div>}
    </div>
  );
}

const TONE: Record<Basis, string> = { strong: 'bg-accent/10 text-accent', limited: 'bg-raised text-ink', insufficient: 'bg-raised text-silver', traditional: 'bg-warn/15 text-warn', general: 'bg-raised text-silver' };
const Label = ({ b }: { b: Basis }) => <span className={cx('mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold', TONE[b])} data-testid={`basis-${b}`}>{BASIS[b].label}</span>;
const dateText = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** The guide itself. Also what the owner sees in the editor's preview. */
export function GuideBody({ g, t, children }: { g: GuideInfo; t: GuideText; children?: ReactNode }) {
  const keys = (g.nutrients ?? []).filter((k): k is ExtraKey => k in NUTRIENTS);
  const used = [...new Set(t.body.map(([, b]) => b))], next = t.next.map((id) => info(id)).filter((x): x is GuideInfo => !!x);
  return (
    <>
      {t.steps && t.steps.length > 0 && <Steps g={g} steps={t.steps} />}
      {t.body.map(([h, b, x]) => (
        <section key={h} className="mt-6">
          <div className="flex items-start justify-between gap-3"><h2 className="section-title leading-snug">{h}</h2>{b !== 'general' && <Label b={b} />}</div>
          {Array.isArray(x) ? <ul className="mt-2 space-y-2 text-[16px] leading-relaxed">{x.map((l) => <li key={l} className="flex gap-3"><span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{l}</li>)}</ul> : <p className="mt-1.5 text-[16px] leading-relaxed">{x}</p>}
        </section>
      ))}
      {t.safety.length > 0 && <section className="mt-7 rounded-[20px] bg-danger/10 p-4" data-testid="safety"><h2 className="flex items-center gap-2 text-[16px] font-bold text-danger"><ShieldAlert size={18} /> Safety</h2><ul className="mt-2 space-y-2 text-[15px] leading-relaxed">{t.safety.map((l) => <li key={l}>{l}</li>)}</ul></section>}
      {t.help && <section className="mt-3 rounded-[20px] bg-raised p-4"><h2 className="flex items-center gap-2 text-[16px] font-bold"><Stethoscope size={18} /> When to see someone</h2><p className="mt-1.5 text-[15px] leading-relaxed">{t.help}</p></section>}
      {keys.length > 0 && <Mine keys={keys} />}
      <Rail title="Related guides" testId="related" list={next} />
      <details className="mt-6 text-[14px]"><summary className="hit cursor-pointer font-semibold text-silver">Sources and labels</summary>
        <ul className="mt-2 space-y-2.5">{t.sources.map(([n, u]) => <li key={u}><a href={u} target="_blank" rel="noreferrer noopener" className="inline-flex items-start gap-1.5 text-accent">{n}<ExternalLink size={13} className="mt-1 shrink-0" /></a></li>)}</ul>
        <ul className="mt-3 space-y-1 text-silver">{used.map((b) => <li key={b}><b>{BASIS[b].label}{b === 'general' ? ' (no label)' : ''}:</b> {BASIS[b].says}.</li>)}</ul>
      </details>
      <p className="mt-5 text-[13px] text-silver" data-testid="checked">Sources checked {dateText(t.checked)}. General information, not medical advice.</p>
      {children}
    </>
  );
}

/** What today's food gave of the nutrients this guide is about. */
function Mine({ keys }: { keys: ExtraKey[] }) {
  useDetails();
  const { entries, totals } = useDay(todayKey());
  if (!entries.some((e) => !e.planned)) return null;
  return (
    <section className="mt-7" data-testid="guide-nutrients">
      <div className="flex items-baseline justify-between"><h2 className="section-title">Your day so far</h2><Link to="/all-nutrients" className="hit text-[14px] font-semibold text-accent">All nutrients</Link></div>
      <div className="mt-1"><NutrientList values={knownTotals(totals, entries)} incomplete={totals.incomplete} known={totals.known} foods={totals.foods} keys={keys} /></div>
    </section>
  );
}
