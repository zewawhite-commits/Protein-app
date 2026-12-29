import { REVIEWS } from '@/data/reviews';
import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from '@/store/useStore';
import { ColourDots } from '@/components/ColourDots';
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
  { icon: Search, title: 'Search it', text: '3 million+ foods: official food tables, supermarket products and dishes from around the world. Typos welcome.' },
  { icon: Scale, title: 'Weigh it', text: 'Type the grams from your kitchen scale for exact numbers. Raw and cooked are kept separate.' },
];

/** Real photos (free licences), shown with their credits. Nothing here is generated. */
type Photo = { src: string; alt: string; name: string; by: string; byUrl: string; lic: string; licUrl: string };
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const HERO: Photo = { src: "/site/food-salmon.webp", alt: "A grilled salmon fillet with salad, avocado and lemon", name: "Grilled salmon", by: "rawpixel", byUrl: "https://www.rawpixel.com/image/5920113/photo-image-public-domain-plant-food", lic: 'CC0', licUrl: CC0 };
const HERO_BACKUP: Photo = { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Dinner_is_served_%28Unsplash%29.jpg/960px-Dinner_is_served_%28Unsplash%29.jpg', alt: 'Friends sharing dinner around a table', name: 'Dinner is served', by: 'NeONBRAND', byUrl: 'https://commons.wikimedia.org/wiki/File:Dinner_is_served_(Unsplash).jpg', lic: 'CC0', licUrl: CC0 };
const DISHES: Photo[] = [
  { src: "/site/food-salmon-salad.webp", alt: "Grilled salmon on a green salad with grains", name: "Salmon salad", by: "usembassynewzealand", byUrl: "https://www.rawpixel.com/image/8752623/photo-image-plant-public-domain-green", lic: 'CC0', licUrl: CC0 },
  { src: "/site/food-steak.webp", alt: "Steak with roasted carrots and greens", name: "Steak dinner", by: "rawpixel", byUrl: "https://www.rawpixel.com/image/3283009/free-photo-image-steak-food-photography", lic: 'CC0', licUrl: CC0 },
  { src: "/site/food-caesar.webp", alt: "A bowl of Caesar salad with croutons", name: "Caesar salad", by: "rawpixel", byUrl: "https://www.rawpixel.com/image/5912165/image-white-background-light-public-domain", lic: 'CC0', licUrl: CC0 },
  { src: "/site/food-burger.webp", alt: "A cheeseburger with fries", name: "Burger and fries", by: "rawpixel", byUrl: "https://www.rawpixel.com/image/5968216/burger-fries", lic: 'CC0', licUrl: CC0 },
  { src: "/site/food-pancakes.webp", alt: "Pancakes with raspberries and mint", name: "Pancakes with berries", by: "rawpixel", byUrl: "https://www.rawpixel.com/image/5912647/image-background-public-domain-food", lic: 'CC0', licUrl: CC0 },
  { src: "/site/food-avocado-toast.webp", alt: "Avocado toast with lemon", name: "Avocado toast", by: "rawpixel", byUrl: "https://www.rawpixel.com/image/3304033/free-photo-image-avocado-blur-background-bokeh", lic: 'CC0', licUrl: CC0 },
];
/** Real screenshots of the app (sample diary), kept in public/site. */
const SCREENS = [
  { key: 'home', title: 'Your day at a glance', text: 'Calories left, protein, carbs, fat and the nutrients you chose, updated as you log.' },
  { key: 'food', title: 'Log it your way', text: 'Grams, plates, bowls or pieces. Grilled chicken with rice and vegetables: one plate is 465 g.' },
  { key: 'diary', title: 'A diary that adds up', text: 'Every meal with its totals, and where each number came from.' },
  { key: 'progress', title: 'See your progress', text: 'Weight trend, streaks and weekly consistency, without the guilt.' },
  { key: 'recipes', title: 'Recipes from everywhere', text: 'Dishes from every cuisine, filtered by meal, protein and calories.' },
] as const;
type Look = 'dark' | 'light';
type Accent = 'green' | 'pink';
const shot = (accent: Accent, look: Look, key: string) => `/site/app-${accent === 'pink' ? 'pink-' : ''}${look}-${key}.webp`;
const useAccent = (): Accent => useStore((s) => s.settings.accent ?? 'pink');

/** A modern phone frame around a real app screenshot. */
/** An iPhone 17 Pro, front view, in its real proportions (402 × 874 points): titanium band, black bezel,
 *  Dynamic Island, status bar and home indicator, with a real screenshot of the app as the screen. */
function Phone({ src, alt, className = '', eager = false, dark = false }: { src: string; alt: string; className?: string; eager?: boolean; dark?: boolean }) {
  const fg = dark ? '#fff' : '#111';
  return (
    <div className={`${className.includes('absolute') ? '' : 'relative '}aspect-[426/898] rounded-[15.5%/7.4%] p-[0.7%] shadow-[0_30px_70px_-24px_rgba(0,0,0,0.5)] ${className}`}
      style={{ background: 'linear-gradient(145deg,#8e8f93 0%,#3b3c3f 30%,#6f7074 55%,#2d2e31 80%,#7d7e82 100%)', containerType: 'inline-size' }}>
      <div className="h-full w-full rounded-[15%/7.1%] bg-black p-[2.1%]">
        <div className={`relative flex h-full w-full flex-col overflow-hidden rounded-[13.5%/6.3%] ${dark ? 'bg-[#0d0f0e]' : 'bg-[#f7f6f2]'}`}>
          <div className="relative flex shrink-0 items-center justify-between px-[8.5%] font-semibold" style={{ height: '6.2%', color: fg, fontSize: '4cqw' }} aria-hidden>
            <span className="pt-[1%]">9:41</span>
            <span className="absolute left-1/2 top-[20%] h-[68%] w-[31%] -translate-x-1/2 rounded-full bg-black" />
            <span className="flex items-center gap-[1.5cqw] pt-[1%]">
              <svg viewBox="0 0 18 12" style={{ width: '4.4cqw' }} fill={fg}><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
              <svg viewBox="0 0 27 13" style={{ width: '6.6cqw' }}><rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke={fg} strokeOpacity=".4" /><rect x="2" y="2" width="20" height="9" rx="2.5" fill={fg} /></svg>
            </span>
          </div>
          <img src={src} alt={alt} width={402} height={794} loading={eager ? 'eager' : 'lazy'} decoding="async" className="block min-h-0 w-full flex-1 object-cover object-top" />
          <div className="flex shrink-0 items-center justify-center" style={{ height: '3%' }} aria-hidden>
            <span className="h-[22%] w-[33%] rounded-full" style={{ background: fg, opacity: 0.85 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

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
  ['What is Nutivili and how does it work?', 'Nutivili tracks what you eat and shows your calories, protein, carbs, fat, vitamins and minerals. Search 3 million+ foods, scan a meal with your camera, scan a barcode or say what you ate. Your diary, reports and trends update as you log.'],
  ['How do I track my food?', 'Tap + and pick a way: search the database, snap a photo, scan a barcode or nutrition label, or type or say it (“2 eggs and toast”). Choose the amount in grams, pieces, cups or servings, and it’s saved to your diary.'],
  ['Does Nutivili know foods from different countries and cuisines?', 'Yes. Dishes from around the world, with local names and common spellings, measured the way they’re really served: by the plate, bowl, piece, cup or gram.'],
  ['What if I can’t find a food?', 'Create your own in seconds with the numbers from the pack, or build a meal from its ingredients and save it. You can also edit any dish, for example add an egg or swap the protein, and keep your version for next time.'],
  ['Can I edit scanned meals and change serving sizes?', 'Always. A scan is a starting point: change any food, add or remove items, and adjust the amount or unit before you save. Saved meals can be edited later too.'],
  ['How accurate are the calories and nutrition numbers?', 'Foods come from official food-composition tables (such as USDA, UK CoFID, Australia’s AFCD and FAO/INFOODS) and pack labels, and every food shows its source. A photo can’t weigh food, so scans are clearly marked as estimates. For exact numbers, weigh it. Missing values are shown as missing, never as zero.'],
  ['What’s included in Free and Plus?', 'Free: the full food diary, search, barcode and voice logging, the recipe database, workouts, weight, water, sleep and steps, daily and weekly reports, 3 AI photo scans a day, 2 personalised recipes and 1 personalised meal plan a month. Plus ($8.99 a month or $44.99 a year) includes everything in Free and adds unlimited AI photo scans, 300 AI credits a month for the AI coach, recipes and plans, personalised meal plans, recipes and workouts, a weekly meal planner with grocery lists, restaurant menu scans, a weekly review from your AI coach, a smart calorie target and advanced insights.'],
  ['Can I cancel, and is my data secure?', 'Cancel any time in Profile → Subscription in two taps; you keep Plus until the end of the period you paid for, and your data stays yours. Your diary is private, sent over encrypted connections, never sold, and you can download or delete everything from Profile.'],
];

/** What real people say. Hidden until there are real reviews (src/data/reviews.ts); never invented. */
function Reviews() {
  if (!REVIEWS.length) return null;
  return (
    <section className="relative overflow-hidden py-14 md:py-20" data-testid="landing-reviews">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(45%_40%_at_85%_20%,rgb(var(--accent)/0.12),transparent),radial-gradient(40%_40%_at_10%_90%,rgb(var(--primary)/0.10),transparent)] blur-2xl" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-5">
        <p className="text-[13px] font-bold uppercase tracking-wider text-accent">Reviews</p>
        <h2 className="mt-2 text-[30px] font-extrabold tracking-tight md:text-[40px]">What people say</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {REVIEWS.map((r) => (
            <figure key={r.name + r.date} className="m-0 rounded-[24px] border border-black/5 bg-white/75 p-6 shadow-sm backdrop-blur-xl" data-testid="landing-review">
              {r.stars && <p aria-label={`${r.stars} out of 5 stars`} className="mb-3 text-[15px] tracking-[2px] text-amber-500">{'★'.repeat(r.stars)}<span className="text-black/15">{'★'.repeat(5 - r.stars)}</span></p>}
              <blockquote className="m-0 text-[15px] leading-relaxed text-ink">“{r.text}”</blockquote>
              <figcaption className="mt-4 text-[14px] font-bold">{r.name}{r.about && <span className="block text-[13px] font-medium text-silver">{r.about}</span>}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/** "See it in action": real app screens in phone frames, in dark or light. */
function AppTour() {
  const [look, setLook] = useState<Look>('light');
  const accent = useAccent();
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-white via-accent/5 to-white py-16 text-ink md:py-24" data-testid="landing-app-tour">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_45%_at_15%_10%,rgb(var(--accent)/0.14),transparent),radial-gradient(45%_40%_at_90%_90%,rgb(var(--primary)/0.10),transparent)] blur-2xl" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] font-bold uppercase tracking-wider text-accent">See it in action</p>
            <h2 className="mt-2 text-[30px] font-extrabold tracking-tight md:text-[40px]">Everything you eat, in one calm place.</h2>
          </div>
          <div className="flex rounded-full border border-black/5 bg-white/70 p-1 text-[14px] font-semibold shadow-sm backdrop-blur-xl" role="group" aria-label="App look">
            {(['dark', 'light'] as const).map((l) => (
              <button key={l} type="button" onClick={() => setLook(l)} aria-pressed={look === l}
                className={`rounded-full px-4 py-1.5 capitalize transition ${look === l ? 'bg-primary text-on-primary' : 'text-ink/70'}`}>{l}</button>
            ))}
          </div>
        </div>
        <div className="-mx-5 mt-10 flex snap-x snap-mandatory gap-8 overflow-x-auto px-5 pb-6 md:gap-10">
          {SCREENS.map((x) => (
            <figure key={x.key} className="m-0 w-[78%] max-w-[330px] shrink-0 snap-center sm:w-[330px]">
              <Phone src={shot(accent, look, x.key)} alt={`Nutivili app: ${x.title}`} dark={look === 'dark'} />
              <figcaption className="mt-4">
                <p className="text-[16px] font-bold">{x.title}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-silver">{x.text}</p>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-10 text-[12px] text-dim">Real screens from the app on an iPhone 17 Pro screen size, with a sample diary. Swipe for more.</p>
      </div>
    </section>
  );
}

/** The public website: what Nutivili is, for people who haven't signed in yet. */
/** Scroll to a section without adding #section to the web address. */
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export default function Landing({ signedIn = false }: { signedIn?: boolean }) {
  const nav = useNavigate();
  const accent = useAccent();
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
    <div data-theme="light" className="min-h-dvh bg-white text-ink">
      <header className="pt-safe sticky top-0 z-30 border-b border-black/5 bg-white/70 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-2"><Logo size={30} /><BrandName className="text-lg" /></div>
          <nav className="flex items-center gap-2 text-[14px] font-semibold">
            <button type="button" onClick={() => jump('pricing')} className="hidden px-2 text-silver sm:inline">Pricing</button>
            <button type="button" onClick={() => jump('faq')} className="hidden px-2 text-silver sm:inline">FAQ</button>
            {signedIn
              ? <button onClick={openApp} className="px-2 text-silver" data-testid="landing-login">Log in</button>
              : <Link to="/start?login=1" className="px-2 text-silver" data-testid="landing-login">Log in</Link>}
            {signedIn
              ? <button onClick={openApp} className="btn-primary !h-10 !px-4 text-[14px]" data-testid="landing-signup">Sign up</button>
              : <Link to="/start" className="btn-primary !h-10 !px-4 text-[14px]" data-testid="landing-signup">Sign up</Link>}
          </nav>
        </div>
      </header>

      <main>
        <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -left-32 -top-24 h-[420px] w-[420px] rounded-full bg-accent/20 blur-3xl" />
          <div className="absolute -right-24 top-40 h-[380px] w-[380px] rounded-full bg-primary/10 blur-3xl" />
          <div className="absolute bottom-0 left-1/3 h-[260px] w-[260px] rounded-full bg-sky-100/70 blur-3xl" />
        </div>
        <section className="relative mx-auto grid max-w-6xl items-center gap-8 px-5 pb-14 pt-10 md:grid-cols-[1.05fr_1fr] md:gap-12 md:pt-16" data-testid="landing-hero">
          <div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] font-bold uppercase tracking-wider text-accent">Nutrition tracking for real life</p>
              <ColourDots />
            </div>
            <h1 className="mt-3 text-[40px] font-extrabold leading-[1.05] tracking-tight md:text-[52px]">Eat the food you love. <span className="text-accent">Know what’s in it.</span></h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-silver">Track calories, protein, carbs, vitamins and minerals for the meals you actually eat, from any kitchen in the world. Snap it, say it or search it. Logging takes seconds.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              {signedIn ? <button onClick={openApp} className="btn-primary !h-12 !px-7">Sign up free</button> : <Link to="/start" className="btn-primary !h-12 !px-7">Sign up free</Link>}
              {signedIn ? <button onClick={openApp} className="btn-ghost !h-12 !px-7">Log in</button> : <Link to="/start?login=1" className="btn-ghost !h-12 !px-7">Log in</Link>}
              <button type="button" onClick={() => jump('how')} className="btn-ghost !h-12 !px-6">See how it works</button>
            </div>
            <p className="mt-4 text-[13px] text-dim">Free forever plan. No card needed.</p>
          </div>
          <div className="relative pb-28 md:pb-36" data-testid="landing-hero-visual">
            <Pic photos={[HERO]} eager figClass="m-0 md:ml-16" className="aspect-[4/3] w-full rounded-[28px] object-cover shadow-xl" testId="landing-hero-photo" />
            <Phone src={shot(accent, 'light', 'food')} alt="Nutivili app: logging a plate of grilled chicken with rice and vegetables" eager className="absolute -bottom-4 left-3 z-10 w-[34%] max-w-[240px] -rotate-3 md:-bottom-2 md:-left-6 md:w-[36%]" />
            <div className="absolute right-3 top-3 rounded-2xl border border-white/60 bg-white/75 px-4 py-2.5 text-ink shadow-lg backdrop-blur-xl md:right-5 md:top-5">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-ink/60">½ fillet · 178 g</p>
              <p className="text-[15px] font-bold">Grilled salmon</p>
              <p className="text-[13px] text-ink/75">367 kcal · 39 g protein</p>
            </div>
          </div>
        </section>
        </div>

        <AppTour />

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

        <Reviews />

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
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {signedIn ? <button onClick={openApp} className="btn-primary !h-12 !px-8">Sign up free</button> : <Link to="/start" className="btn-primary !h-12 !px-8">Sign up free</Link>}
                {signedIn ? <button onClick={openApp} className="btn-ghost !h-12 !px-8">Log in</button> : <Link to="/start?login=1" className="btn-ghost !h-12 !px-8">Log in</Link>}
              </div>
            </div>
            <Pic photos={[DISHES[1], HERO_BACKUP]} figClass="relative m-0 h-full" className="h-full min-h-[220px] w-full object-cover" caption={(x) => <Credit p={x} className="absolute bottom-2 right-3 rounded-md bg-black/55 px-2 py-0.5 !text-white/90" />} />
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
