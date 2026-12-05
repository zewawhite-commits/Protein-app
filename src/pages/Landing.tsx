import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, Check, CloudOff, Globe2, Mic, Scale, Search, ShieldCheck } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { BrandName } from '@/components/fx';
import { USD_PRICES } from '@/lib/prices';
import { SUPPORT_EMAIL } from './Legal';
import { CREDITS_NOTE, FREE_FEATURES, PLUS_FEATURES } from '@/lib/plans';

const usd = (n: number) => `$${n.toFixed(2)}`;
const M = USD_PRICES.plus_monthly, Y = USD_PRICES.plus_yearly;

const WAYS = [
  { icon: Camera, title: 'Snap it', text: 'Take a photo of your plate. Nutivili names each food and estimates the portion. You check it before it’s saved.' },
  { icon: Mic, title: 'Say it', text: '“Two scrambled eggs, a slice of toast and a latte.” It asks only what it needs, like how big the latte was.' },
  { icon: Search, title: 'Search it', text: '18,000+ foods from official food tables, plus dishes from around the world. Typos and local names welcome.' },
  { icon: Scale, title: 'Weigh it', text: 'Type the grams from your kitchen scale for exact numbers. Raw and cooked are kept separate.' },
];

/** Real photos (free licences), shown with their credits. Nothing here is generated. */
type Photo = { src: string; alt: string; name: string; by: string; byUrl: string; lic: string; licUrl: string };
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const BYSA2 = 'https://creativecommons.org/licenses/by-sa/2.0/', BYSA3 = 'https://creativecommons.org/licenses/by-sa/3.0/', BYSA4 = 'https://creativecommons.org/licenses/by-sa/4.0/', BY2 = 'https://creativecommons.org/licenses/by/2.0/';
const HERO_BACKUP: Photo = { src: 'https://live.staticflickr.com/5486/12149680454_311343300c_b.jpg', alt: 'A pan of shakshuka with bread', name: 'Shakshuka', by: 'adactio', byUrl: 'https://www.flickr.com/photos/adactio/12149680454', lic: 'CC BY 2.0', licUrl: BY2 };
const HERO: Photo = { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Dinner_is_served_%28Unsplash%29.jpg/960px-Dinner_is_served_%28Unsplash%29.jpg', alt: 'Friends sharing dinner around a table', name: 'Dinner is served', by: 'NeONBRAND', byUrl: 'https://commons.wikimedia.org/wiki/File:Dinner_is_served_(Unsplash).jpg', lic: 'CC0', licUrl: CC0 };
const DISHES: Photo[] = [
  { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2e/Pho_soup_x.jpg/960px-Pho_soup_x.jpg', alt: 'A bowl of pho', name: 'Pho', by: 'MOs810', byUrl: 'https://commons.wikimedia.org/wiki/File:Pho_soup_x.jpg', lic: 'CC BY-SA 3.0', licUrl: BYSA3 },
  { src: 'https://live.staticflickr.com/8082/8418480180_9e6d78a7d6_b.jpg', alt: 'A pan of paella', name: 'Paella', by: 'jacilluch', byUrl: 'https://www.flickr.com/photos/jacilluch/8418480180', lic: 'CC BY-SA 2.0', licUrl: BYSA2 },
  { src: 'https://live.staticflickr.com/3655/3643374430_fba00b9ed7_b.jpg', alt: 'A plate of biryani', name: 'Biryani', by: 'avlxyz', byUrl: 'https://www.flickr.com/photos/avlxyz/3643374430', lic: 'CC BY-SA 2.0', licUrl: BYSA2 },
  { src: 'https://live.staticflickr.com/3124/3122887625_dc94b6f021_b.jpg', alt: 'A bowl of hummus', name: 'Hummus', by: 'Albertas Agejevas', byUrl: 'https://www.flickr.com/photos/74699799@N00/3122887625', lic: 'CC BY 2.0', licUrl: BY2 },
  { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Gado_gado.jpg/960px-Gado_gado.jpg', alt: 'A plate of gado-gado', name: 'Gado-gado', by: 'Sakurai Midori', byUrl: 'https://commons.wikimedia.org/wiki/File:Gado_gado.jpg', lic: 'CC BY-SA 3.0', licUrl: BYSA3 },
  { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/WLA2025-Osun012.jpg/960px-WLA2025-Osun012.jpg', alt: 'Jollof rice with chicken and plantain', name: 'Jollof rice', by: 'Teame01', byUrl: 'https://commons.wikimedia.org/w/index.php?curid=164398108', lic: 'CC BY-SA 4.0', licUrl: BYSA4 },
];
const STEPS = [
  { n: 1, title: 'Set your goal', text: 'Tell us about you and what you want: lose, gain or keep your weight, more protein, more energy. Nutivili works out your calories, protein, carbs and fat.' },
  { n: 2, title: 'Log what you eat', text: 'Snap a photo, scan a barcode or label, say it out loud, or search. Pick grams, pieces, cups or plates, whatever you know.' },
  { n: 3, title: 'See what’s working', text: 'Your diary, weekly reports and trends show calories, macros, vitamins and minerals, so you know what to change and what to keep.' },
];

/** A real photo with its credit. If it can't load, the next photo is tried; with none left the photo is left out, never shown broken. */
function Pic({ photos, className, figClass = 'm-0', caption, eager = false, testId }: { photos: Photo[]; className: string; figClass?: string; caption?: (p: Photo) => ReactNode; eager?: boolean; testId?: string }) {
  const [i, setI] = useState(0);
  const p = photos[i];
  if (!p) return null;
  return (
    <figure className={figClass}>
      <img key={p.src} src={p.src} alt={p.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" className={className} onError={() => setI((n) => n + 1)} data-testid={testId} />
      <figcaption>{caption ? caption(p) : <Credit p={p} className="mt-2 text-right" />}</figcaption>
    </figure>
  );
}

/** Small photo credit: author and licence, linked, as the licences ask. */
function Credit({ p, className = '' }: { p: Photo; className?: string }) {
  return (
    <p className={`text-[11px] leading-snug text-dim ${className}`}>
      Photo: <a href={p.byUrl} target="_blank" rel="noopener noreferrer" className="underline">{p.by}</a>, <a href={p.licUrl} target="_blank" rel="noopener noreferrer" className="underline">{p.lic}</a>
    </p>
  );
}

const FAQ: [string, string][] = [
  ['What is Nutivili and how does it work?', 'Nutivili tracks what you eat and shows your calories, protein, carbs, fat, vitamins and minerals. Search 18,000+ foods, scan a meal with your camera, scan a barcode or say what you ate. Your diary, reports and trends update as you log.'],
  ['How do I track my food?', 'Tap + and pick a way: search the database, snap a photo, scan a barcode or nutrition label, or type or say it (“2 eggs and toast”). Choose the amount in grams, pieces, cups or servings, and it’s saved to your diary.'],
  ['Does Nutivili know foods from different countries and cuisines?', 'Yes. Dishes from around the world, with local names and common spellings, measured the way they’re really served: by the plate, bowl, piece, cup or gram.'],
  ['What if I can’t find a food?', 'Create your own in seconds with the numbers from the pack, or build a meal from its ingredients and save it. You can also edit any dish, for example add an egg or swap the protein, and keep your version for next time.'],
  ['Can I edit scanned meals and change serving sizes?', 'Always. A scan is a starting point: change any food, add or remove items, and adjust the amount or unit before you save. Saved meals can be edited later too.'],
  ['How accurate are the calories and nutrition numbers?', 'Foods come from official food-composition tables (such as USDA, UK CoFID, Australia’s AFCD and FAO/INFOODS) and pack labels, and every food shows its source. A photo can’t weigh food, so scans are clearly marked as estimates. For exact numbers, weigh it. Missing values are shown as missing, never as zero.'],
  ['What’s included in Free and Plus?', 'Free: the full food diary, search, barcode and voice logging, the recipe database, workouts, weight, water, sleep and steps, daily and weekly reports, 3 AI photo scans a day, 2 personalised recipes and 1 personalised meal plan a month. Plus ($8.99 a month or $44.99 a year) includes everything in Free and adds unlimited AI photo scans, 300 AI credits a month for the AI coach, recipes and plans, personalised meal plans, recipes and workouts, a weekly meal planner with grocery lists, restaurant menu scans, a weekly review from your AI coach, a smart calorie target and advanced insights.'],
  ['Can I cancel, and is my data secure?', 'Cancel any time in Profile → Subscription in two taps; you keep Plus until the end of the period you paid for, and your data stays yours. Your diary is private, sent over encrypted connections, never sold, and you can download or delete everything from Profile.'],
];

/** The public website: what Nutivili is, for people who haven't signed in yet. */
/** Scroll to a section without adding #section to the web address. */
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export default function Landing({ signedIn = false }: { signedIn?: boolean }) {
  const nav = useNavigate();
  // An old link like nutivili.com/#pricing: go to that part of the page and show the plain address.
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!/^(pricing|faq|how)$/.test(id)) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    setTimeout(() => jump(id), 50);
  }, []);
  // Someone who already uses the app on this device: one tap back into it (this tab then stays in the app).
  const openApp = () => { try { sessionStorage.setItem('nutivili-in-app', '1'); } catch { /* storage blocked */ } nav('/', { replace: true }); };
  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="pt-safe sticky top-0 z-30 border-b border-line/60 bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-2"><Logo size={30} /><BrandName className="text-lg" /></div>
          <nav className="flex items-center gap-2 text-[14px] font-semibold">
            <button type="button" onClick={() => jump('pricing')} className="hidden px-2 text-silver sm:inline">Pricing</button>
            <button type="button" onClick={() => jump('faq')} className="hidden px-2 text-silver sm:inline">FAQ</button>
            {signedIn ? <button onClick={openApp} className="btn-primary !h-10 !px-4 text-[14px]" data-testid="landing-open-app">Open the app</button> : <>
            <Link to="/start?login=1" className="px-2 text-silver">Log in</Link>
            <Link to="/start" className="btn-primary !h-10 !px-4 text-[14px]">Get started</Link></>}
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-14 pt-10 md:grid-cols-[1.05fr_1fr] md:gap-12 md:pt-16" data-testid="landing-hero">
          <div>
            <p className="text-[13px] font-bold uppercase tracking-wider text-accent">Nutrition tracking for real life</p>
            <h1 className="mt-3 text-[40px] font-extrabold leading-[1.05] tracking-tight md:text-[52px]">Eat the food you love. <span className="text-accent">Know what’s in it.</span></h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-silver">Track calories, protein, carbs, vitamins and minerals for the meals you actually eat, from any kitchen in the world. Snap it, say it or search it. Logging takes seconds.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              {signedIn ? <button onClick={openApp} className="btn-primary !h-12 !px-7">Open the app</button> : <Link to="/start" className="btn-primary !h-12 !px-7">Start free</Link>}
              <button type="button" onClick={() => jump('how')} className="btn-ghost !h-12 !px-6">See how it works</button>
            </div>
            <p className="mt-4 text-[13px] text-dim">Free forever plan. No card needed.</p>
          </div>
          <Pic photos={[HERO, HERO_BACKUP]} eager className="aspect-[4/3] w-full rounded-[28px] object-cover shadow-xl" testId="landing-hero-photo" />
        </section>

        <section id="how" className="bg-surface/60 py-14 md:py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="text-center text-[30px] font-extrabold tracking-tight md:text-[36px]">Hit your goals in 1, 2, 3</h2>
            <div className="mt-9 grid gap-6 md:grid-cols-3">
              {STEPS.map((x) => (
                <div key={x.n} className="text-center" data-testid="landing-step">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent text-[22px] font-extrabold text-bg">{x.n}</span>
                  <p className="mt-4 text-[20px] font-bold">{x.title}</p>
                  <p className="mx-auto mt-2 max-w-xs text-[15px] leading-relaxed text-silver">{x.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-14 md:py-20">
          <h2 className="text-[30px] font-extrabold tracking-tight md:text-[36px]">Food from every kitchen</h2>
          <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-silver">Home cooking and restaurant dishes from around the world, with local names and common spellings, measured the way they’re really served.</p>
          <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3" data-testid="landing-dishes">
            {DISHES.map((d) => (
              <Pic key={d.name} photos={[d]} className="aspect-[4/3] w-full rounded-2xl object-cover" caption={(x) => <div className="mt-2"><p className="text-[15px] font-bold">{x.name}</p><Credit p={x} /></div>} />
            ))}
          </div>
        </section>

        <section className="bg-surface/60 py-14 md:py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="text-[30px] font-extrabold tracking-tight md:text-[36px]">Four ways to log. Pick what suits you.</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {WAYS.map((w) => (
                <div key={w.title} className="card p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent/10 text-accent"><w.icon size={21} /></span>
                  <p className="mt-4 text-[19px] font-bold">{w.title}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-silver">{w.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-14 md:py-20">
          <h2 className="text-[30px] font-extrabold tracking-tight md:text-[36px]">Why people stick with it</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="card p-6"><Globe2 className="text-accent" size={24} /><p className="mt-3 text-[18px] font-bold">Your food, your units</p><p className="mt-1 text-[15px] leading-relaxed text-silver">Log by the gram, piece, cup, bowl or plate. Raw and cooked are kept separate, and you can edit any dish to match how you make it.</p></div>
            <div className="card p-6"><ShieldCheck className="text-accent" size={24} /><p className="mt-3 text-[18px] font-bold">Numbers you can trust</p><p className="mt-1 text-[15px] leading-relaxed text-silver">Every value comes from an official food table and shows its source. Estimates are always labelled as estimates.</p></div>
            <div className="card p-6"><CloudOff className="text-accent" size={24} /><p className="mt-3 text-[18px] font-bold">Works offline</p><p className="mt-1 text-[15px] leading-relaxed text-silver">Search and log without internet. Everything syncs when you’re back online, and you can download your data any time.</p></div>
          </div>
        </section>

        <section id="pricing" className="bg-surface/60 py-14">
          <div className="mx-auto max-w-5xl px-5">
            <h2 className="text-center text-[30px] font-extrabold tracking-tight md:text-[36px]">Simple pricing</h2>
            <div className="mt-7 grid gap-4 md:grid-cols-2">
              <div className="card p-6">
                <p className="text-[20px] font-extrabold">Free</p>
                <p className="mt-1"><span className="text-[34px] font-extrabold">$0</span> <span className="text-silver">forever</span></p>
                <ul className="mt-4 space-y-2 text-[15px]">
                  {FREE_FEATURES.map((x) => <li key={x} className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-accent" />{x}</li>)}
                </ul>
                <Link to="/start" className="btn-ghost mt-6 w-full">Start free</Link>
              </div>
              <div className="card p-6 ring-2 ring-accent">
                <p className="text-[20px] font-extrabold">Plus</p>
                <p className="mt-1"><span className="text-[34px] font-extrabold">{usd(M)}</span> <span className="text-silver">a month</span></p>
                <p className="text-[14px] text-silver">or {usd(Y)} a year, <b className="text-accent">save {Math.round((1 - Y / (M * 12)) * 100)}%</b> (about {usd(Y / 12)} a month)</p>
                <p className="mt-4 text-[15px] font-bold">Everything in Free, plus:</p>
                <ul className="mt-2 space-y-2 text-[15px]">
                  {PLUS_FEATURES.map((x) => <li key={x} className="flex gap-2"><Check size={18} className="mt-0.5 shrink-0 text-accent" />{x}</li>)}
                </ul>
                <Link to="/start" className="btn-primary mt-6 w-full">Try Plus free for 3 days</Link>
                <p className="mt-2 text-center text-[12px] text-dim">{CREDITS_NOTE} Cancel any time.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl px-5 py-14">
          <h2 className="text-[30px] font-extrabold tracking-tight">Questions</h2>
          <div className="mt-6 space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="card p-5">
                <summary className="cursor-pointer text-[16px] font-bold">{q}</summary>
                <p className="mt-2 text-[15px] leading-relaxed text-silver">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16">
          <div className="grid items-center gap-6 overflow-hidden rounded-[28px] bg-surface md:grid-cols-2">
            <div className="p-7 md:p-10">
              <h2 className="text-[30px] font-extrabold leading-tight tracking-tight md:text-[36px]">Start tracking today. It’s free.</h2>
              <p className="mt-3 text-[16px] leading-relaxed text-silver">Set your goal, log your first meal, and see your numbers. Upgrade to Plus only if you want more.</p>
              {signedIn ? <button onClick={openApp} className="btn-primary mt-6 !h-12 !px-8">Open the app</button> : <Link to="/start" className="btn-primary mt-6 !h-12 !px-8">Start free</Link>}
            </div>
            <Pic photos={[DISHES[3], HERO_BACKUP]} figClass="relative m-0 h-full" className="h-full min-h-[220px] w-full object-cover" caption={(x) => <Credit p={x} className="absolute bottom-2 right-3 rounded-md bg-black/55 px-2 py-0.5 !text-white/90" />} />
          </div>
        </section>
      </main>

      <footer className="border-t border-line/60 py-8 text-[14px] text-silver">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5">
          <div className="flex items-center gap-2"><Logo size={22} /><span>© {new Date().getFullYear()} Nutivili AI</span></div>
          <nav className="flex flex-wrap gap-4">
            <Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/refunds">Refunds</Link>
            {SUPPORT_EMAIL && <a href={`mailto:${SUPPORT_EMAIL}`}>Contact</a>}
          </nav>
        </div>
        <p className="mx-auto mt-3 max-w-6xl px-5 text-[12px] text-dim">General nutrition information, not medical advice. Food photos are by the people credited under each one, used under their free licences.</p>
      </footer>
    </div>
  );
}
