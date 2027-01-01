import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Bookmark, Check, ExternalLink, Loader2, Lock, Search, Share2, ShieldAlert, Stethoscope, X } from 'lucide-react';
import { WELLNESS } from '@/data/wellnessIndex';
import { BASIS, CATS, GuideError, KINDS, findGuides, info, useGuide, useSavedGuides, type Cat, type GuideInfo, type GuideKind, type GuideText } from '@/lib/wellness';
import { useSession } from '@/lib/account';
import { useHasTier } from '@/lib/perks';
import { useDay } from '@/lib/hooks';
import { useDetails } from '@/lib/nutrientDetails';
import { goBack } from '@/lib/back';
import { todayKey } from '@/lib/dates';
import { NUTRIENTS, type ExtraKey } from '@/lib/nutrients';
import { knownTotals } from '@/lib/nutrition';
import { BackButton } from '@/components/BackHeader';
import { NutrientList } from '@/components/Nutrients';
import { SignInButtons } from '@/components/SignIn';
import { CAT_ICON, GuideRow, SaveGuide, ShareGuide, kindName } from '@/components/Wellness';
import { cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';

const START = ['simple-skincare', 'wash-day-curly', 'beauty-plate', 'evening-wind-down', 'dark-spots', 'natural-remedies-safely'];

/** The Wellness Library: its own page, for members. */
export default function Library() {
  const nav = useNavigate(), plus = useHasTier('plus');
  const [params, setParams] = useSearchParams();
  const cat = CATS.find((c) => c.id === params.get('cat')), sub = params.get('sub') ?? '', kind = params.get('kind') as GuideKind | null, savedOnly = params.get('saved') === '1';
  const [q, setQ] = useState(params.get('q') ?? '');
  const saved = useSavedGuides();
  const put = (o: Record<string, string | null>, replace = true) => { const n = new URLSearchParams(params); for (const [k, v] of Object.entries(o)) if (v) n.set(k, v); else n.delete(k); setParams(n, { replace }); };
  const pool = savedOnly ? saved : cat ? WELLNESS.filter((g) => g.cat === cat.id) : WELLNESS;
  const subs = cat ? [...new Set(pool.map((g) => g.sub))] : [];
  const found = useMemo(() => (q.trim() ? findGuides(q, pool) : pool), [q, pool]);
  const list = found.filter((g) => (!sub || g.sub === sub) && (!kind || g.kind === kind));
  const browsing = !cat && !savedOnly && !q.trim() && !kind;
  const title = savedOnly ? 'Saved' : cat?.label ?? 'Wellness Library';
  const back = () => (cat || savedOnly ? (window.history.state?.idx > 0 ? nav(-1) : setParams({}, { replace: true })) : goBack(nav, '/'));

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16" data-testid="library">
      <header className="pt-safe flex items-center gap-3 pb-4">
        <BackButton onClick={back} />
        <h1 className="page-title min-w-0 flex-1">{title}</h1>
        {plus && !savedOnly && <button onClick={() => { haptic(); setQ(''); setParams({ saved: '1' }); }} className="grid h-11 w-11 place-items-center rounded-full bg-raised" aria-label="Saved guides" data-testid="saved-guides"><Bookmark size={20} /></button>}
      </header>
      {!plus ? <Locked /> : (
        <>
          <label className="relative block">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
            <input className="field !h-12 !pl-11 !pr-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Dark spots, breakage, sleep…" aria-label="Search the library" />
            {q && <button onClick={() => setQ('')} className="absolute right-0 top-0 grid h-12 w-11 place-items-center text-silver" aria-label="Clear"><X size={17} /></button>}
          </label>
          <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5" role="group" aria-label="Type" data-testid="kinds">
            {KINDS.map((k) => <button key={k.id} onClick={() => { haptic(); put({ kind: kind === k.id ? null : k.id }); }} aria-pressed={kind === k.id} className={cx('chip shrink-0', kind === k.id && 'chip-on')}>{k.label}</button>)}
          </div>
          {browsing ? <Browse open={(c) => { haptic(); setParams({ cat: c }); }} /> : (
            <>
              {subs.length > 1 && !q.trim() && <div className="no-scrollbar -mx-5 mt-2 flex gap-5 overflow-x-auto border-b border-line px-5" role="group" aria-label="Topic" data-testid="subs">
                {['', ...subs].map((s) => <button key={s || 'all'} onClick={() => { haptic(); put({ sub: s || null }); }} aria-pressed={sub === s} className={cx('h-11 shrink-0 whitespace-nowrap border-b-2 text-[15px]', sub === s ? 'border-accent font-semibold text-ink' : 'border-transparent text-silver')}>{s || 'All'}</button>)}
              </div>}
              {list.length ? <div className="mt-2 divide-y divide-line" data-testid="guide-list">{list.map((g) => <GuideRow key={g.id} g={g} />)}</div>
                : <div className="py-14 text-center text-[15px] text-silver" data-testid="no-guides">{savedOnly && !q.trim() && !kind ? 'Tap the bookmark on a guide to keep it here.' : <>Nothing found.<button onClick={() => { setQ(''); setParams({}, { replace: true }); }} className="hit mx-auto mt-3 block font-semibold text-accent">See everything</button></>}</div>}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Browse({ open }: { open: (c: Cat) => void }) {
  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {CATS.map((c, i) => { const I = CAT_ICON[c.id]; return (
          <button key={c.id} onClick={() => open(c.id)} className={cx('card flex min-h-[132px] flex-col items-start p-4 text-left transition active:scale-[.98]', i === CATS.length - 1 && CATS.length % 2 === 1 && 'col-span-2 !min-h-0')} data-testid={`cat-${c.id}`}>
            <I size={24} className="text-accent" />
            <span className="mt-auto block pt-4 text-[16px] font-bold leading-snug">{c.label}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-silver">{c.sub}</span>
          </button>
        ); })}
      </div>
      <h2 className="section-title mt-7">Good places to start</h2>
      <div className="mt-1 divide-y divide-line">{START.map((id) => <GuideRow key={id} g={info(id)!} />)}</div>
      <p className="mt-6 text-[13px] text-silver">General information, not medical advice.</p>
    </>
  );
}

/** What people without Plus see, here and on a guide someone shared with them. */
function Locked({ g }: { g?: GuideInfo }) {
  return (
    <div className="pt-4" data-testid="library-locked">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-accent/10 text-accent"><Lock size={24} /></span>
      <h2 className="mt-4 text-[24px] font-extrabold leading-tight">{g ? g.title : 'Look after yourself, naturally'}</h2>
      <p className="mt-2 text-[16px] text-silver">{g ? `${g.sum} This ${kindName(g).toLowerCase()} is in the Wellness Library, which comes with Plus.` : `${WELLNESS.length} guides and routines for hair, skin, nails and daily habits, with the evidence and safety notes for each. It comes with Plus.`}</p>
      <Link to="/premium" className="btn-primary mt-6 w-full">See Plus</Link>
      {!g && <ul className="mt-7 space-y-3.5">{CATS.map((c) => { const I = CAT_ICON[c.id]; return <li key={c.id} className="flex items-center gap-3.5"><I size={20} className="shrink-0 text-accent" /><span className="text-[15px]"><b>{c.label}</b><span className="block text-[14px] text-silver">{c.sub}</span></span></li>; })}</ul>}
    </div>
  );
}

export function GuidePage() {
  const { id = '' } = useParams(), g = info(id);
  return g ? <GuideView key={id} g={g} /> : <Navigate to="/library" replace />;
}

function GuideView({ g }: { g: GuideInfo }) {
  const nav = useNavigate(), session = useSession(), { text, error, retry } = useGuide(g.id);
  const [sharing, setSharing] = useState(false);
  const why = error instanceof GuideError ? error.why : null;
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16" data-testid="guide">
      <header className="pt-safe flex items-center gap-2 pb-4">
        <BackButton onClick={() => goBack(nav, '/library')} /><span className="flex-1" />
        {text && <><SaveGuide g={g} /><button onClick={() => { haptic(); setSharing(true); }} className="grid h-11 w-11 place-items-center rounded-full bg-raised" aria-label="Share"><Share2 size={19} /></button></>}
      </header>
      {why === 'plus' ? <Locked g={g} /> : (
        <>
          <p className="text-[14px] font-semibold text-accent">{CATS.find((c) => c.id === g.cat)!.label} · {kindName(g)}</p>
          <h1 className="mt-1 text-[26px] font-extrabold leading-tight tracking-tight">{g.title}</h1>
          <p className="mt-1.5 text-[16px] text-silver">{g.sum}</p>
          {why === 'sign-in' && !session ? <div className="mt-6"><p className="mb-3 font-semibold">Sign in to open this guide</p><SignInButtons /></div>
            : error ? <div className="py-12 text-center"><p className="text-[15px] text-silver">{error.message}</p><button onClick={retry} className="btn-ghost mt-3">Try again</button></div>
              : !text ? <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p> : <Text g={g} t={text} />}
        </>
      )}
      <ShareGuide g={g} open={sharing} onClose={() => setSharing(false)} />
    </div>
  );
}

const DONE = (id: string) => `nutivili-routine:${id}`;
/** Steps to tick off. Ticks are for today, on this phone. */
function Steps({ g, steps }: { g: GuideInfo; steps: [string, string][] }) {
  const today = todayKey();
  const [done, setDone] = useState<number[]>(() => { try { const d = JSON.parse(localStorage.getItem(DONE(g.id)) ?? '{}') as { day?: string; done?: number[] }; return d.day === today && Array.isArray(d.done) ? d.done.filter((n) => n < steps.length) : []; } catch { return []; } });
  const flip = (i: number) => {
    haptic(); const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i]; setDone(next);
    try { localStorage.setItem(DONE(g.id), JSON.stringify({ day: today, done: next })); } catch { /* storage blocked */ }
    if (next.length === steps.length) { haptic([10, 30, 10]); toast('Routine done'); }
  };
  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between"><h2 className="section-title">Steps</h2><span className="num text-[14px] text-silver" data-testid="steps-done">{done.length} of {steps.length}</span></div>
      <ol className="card mt-2.5 divide-y divide-line px-4">
        {steps.map(([t, d], i) => { const on = done.includes(i); return (
          <li key={t}><button onClick={() => flip(i)} aria-pressed={on} className="flex w-full gap-3.5 py-3.5 text-left !font-normal" data-testid="step">
            <span className={cx('num mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[14px] font-bold', on ? 'bg-primary text-on-primary' : 'bg-raised')}>{on ? <Check size={16} strokeWidth={3} /> : i + 1}</span>
            <span><span className={cx('block text-[16px] font-semibold leading-snug', on && 'text-silver')}>{t}</span><span className="mt-0.5 block text-[15px] leading-relaxed text-silver">{d}</span></span>
          </button></li>
        ); })}
      </ol>
    </section>
  );
}

function Text({ g, t }: { g: GuideInfo; t: GuideText }) {
  const keys = (g.nutrients ?? []).filter((k): k is ExtraKey => k in NUTRIENTS);
  const used = [...new Set(t.body.map(([, b]) => b))];
  return (
    <>
      {t.steps && <Steps g={g} steps={t.steps} />}
      {t.body.map(([h, b, x]) => (
        <section key={h} className="mt-6">
          <div className="flex items-start justify-between gap-3"><h2 className="section-title leading-snug">{h}</h2><span className={cx('mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold', b === 'research' ? 'bg-accent/10 text-accent' : b === 'traditional' ? 'bg-warn/15 text-warn' : 'bg-raised text-silver')} data-testid={`basis-${b}`}>{BASIS[b].label}</span></div>
          {Array.isArray(x) ? <ul className="mt-2 space-y-2 text-[16px] leading-relaxed">{x.map((l) => <li key={l} className="flex gap-3"><span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{l}</li>)}</ul> : <p className="mt-1.5 text-[16px] leading-relaxed">{x}</p>}
        </section>
      ))}
      {t.safety.length > 0 && <section className="mt-7 rounded-[20px] bg-danger/10 p-4" data-testid="safety"><h2 className="flex items-center gap-2 text-[16px] font-bold text-danger"><ShieldAlert size={18} /> Safety</h2><ul className="mt-2 space-y-2 text-[15px] leading-relaxed">{t.safety.map((l) => <li key={l}>{l}</li>)}</ul></section>}
      {t.help && <section className="mt-3 rounded-[20px] bg-raised p-4"><h2 className="flex items-center gap-2 text-[16px] font-bold"><Stethoscope size={18} /> When to see someone</h2><p className="mt-1.5 text-[15px] leading-relaxed">{t.help}</p></section>}
      {keys.length > 0 && <Mine keys={keys} />}
      {t.next.length > 0 && <section className="mt-7"><h2 className="section-title">Read next</h2><div className="divide-y divide-line">{t.next.map((id) => info(id)).filter((x): x is GuideInfo => !!x).map((x) => <GuideRow key={x.id} g={x} />)}</div></section>}
      <details className="mt-6 text-[14px]"><summary className="hit cursor-pointer font-semibold text-silver">Sources and labels</summary>
        <ul className="mt-2 space-y-2.5">{t.sources.map(([n, u]) => <li key={u}><a href={u} target="_blank" rel="noreferrer noopener" className="inline-flex items-start gap-1.5 text-accent">{n}<ExternalLink size={13} className="mt-1 shrink-0" /></a></li>)}</ul>
        <ul className="mt-3 space-y-1 text-silver">{used.map((b) => <li key={b}><b>{BASIS[b].label}:</b> {BASIS[b].says}.</li>)}</ul>
      </details>
      <p className="mt-5 text-[13px] text-silver">General information, not medical advice.</p>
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
