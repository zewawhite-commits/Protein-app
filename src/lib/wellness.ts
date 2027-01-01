import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { WELLNESS } from '@/data/wellnessIndex';
import { useStore } from '@/store/useStore';
import { addDays, todayKey } from './dates';
import { aiHeaders } from './premium';
import { SITE, webOrigin } from './web';

/** The Wellness Library: titles are in the app, the guides come from the server, for members only. */
export type Cat = 'hair' | 'skin' | 'natural' | 'nails' | 'body' | 'women' | 'food' | 'sleep' | 'habits' | 'oral' | 'eyes' | 'mind' | 'fitness' | 'supplements' | 'lifestyle';
export type GuideKind = 'guide' | 'concern' | 'routine' | 'ingredient';
export type Basis = 'strong' | 'limited' | 'insufficient' | 'traditional' | 'general';
export type When = 'morning' | 'evening' | 'weekly' | 'any';
export interface GuideInfo { id: string; cat: Cat; sub: string; kind: GuideKind; title: string; sum: string; tags: string[]; min: number; easy?: true; when?: When; nutrients?: string[] }
export interface GuideText { id: string; body: [string, Basis, string | string[]][]; steps?: [string, string][]; safety: string[]; help?: string; image?: string; checked: string; sources: [string, string][]; next: string[] }

/** All 15 categories. The first eight are the cards on the library's front page. */
export const CATS: { id: Cat; label: string; sub: string }[] = [
  { id: 'hair', label: 'Hair & Scalp', sub: 'Growth, breakage, wash days' },
  { id: 'skin', label: 'Skin & Beauty', sub: 'Acne, dark spots, routines' },
  { id: 'natural', label: 'Natural Ingredients', sub: 'Herbs, oils, kitchen remedies' },
  { id: 'women', label: 'Women’s Wellness', sub: 'Your cycle, pregnancy, menopause' },
  { id: 'body', label: 'Body Care', sub: 'Dry skin, feet, freshness' },
  { id: 'habits', label: 'Daily Habits', sub: 'Mornings, planning, sticking with it' },
  { id: 'sleep', label: 'Sleep & Recovery', sub: 'Better nights, rest days' },
  { id: 'food', label: 'Nutrition & Beauty', sub: 'Eating for hair, skin and nails' },
  { id: 'nails', label: 'Nails & Hands', sub: 'Strength, cuticles, dry hands' },
  { id: 'mind', label: 'Mental Wellbeing', sub: 'Stress, feelings, boundaries' },
  { id: 'fitness', label: 'Fitness & Movement', sub: 'Strength, walking, stretching' },
  { id: 'oral', label: 'Oral Health', sub: 'Teeth, gums, fresh breath' },
  { id: 'eyes', label: 'Eye Health', sub: 'Screens, dryness, lenses' },
  { id: 'supplements', label: 'Supplements', sub: 'What works, labels, safety' },
  { id: 'lifestyle', label: 'Healthy Living', sub: 'Gut, heart, bones, check-ups' },
];
export const FRONT = CATS.slice(0, 8);
export const KINDS: { id: GuideKind; label: string; one: string }[] = [{ id: 'guide', label: 'Guides', one: 'Guide' }, { id: 'concern', label: 'Concerns', one: 'Concern' }, { id: 'routine', label: 'Routines', one: 'Routine' }, { id: 'ingredient', label: 'Ingredients', one: 'Ingredient' }];
export const WHEN: Record<When, string> = { morning: 'Morning', evening: 'Evening', weekly: 'Weekly', any: 'Any time' };
export const BASIS: Record<Basis, { label: string; says: string }> = {
  strong: { label: 'Strong evidence', says: 'Good studies agree, or health bodies advise it' },
  limited: { label: 'Limited evidence', says: 'Some studies, but small or mixed' },
  insufficient: { label: 'Insufficient evidence', says: 'Not enough proof either way' },
  traditional: { label: 'Traditional use', says: 'Used for a long time, which isn’t proof' },
  general: { label: 'Everyday advice', says: 'Sensible and low-risk, not a tested claim' },
};

/* The list: what came with the app, plus what the owner has published, changed or taken down since. */
interface Changes { hidden: string[]; items: GuideInfo[] }
const KEY = 'nutivili-library', isCat = (c: string) => CATS.some((x) => x.id === c);
export function withChanges(c: Changes | null): GuideInfo[] {
  if (!c?.items?.length && !c?.hidden?.length) return WELLNESS;
  const now = new Map(c.items.filter((g) => isCat(g.cat)).map((g) => [g.id, g])), off = new Set(c.hidden), had = new Set(WELLNESS.map((g) => g.id));
  return [...WELLNESS.filter((g) => !off.has(g.id)).map((g) => now.get(g.id) ?? g), ...[...now.values()].filter((g) => !had.has(g.id))];
}
const stored = (): Changes | null => { try { const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Changes | null; return c && Array.isArray(c.items) && Array.isArray(c.hidden) ? c : null; } catch { return null; } };
let all = withChanges(stored()), asked = 0, fresh = false;
const hear = new Set<() => void>();
export const library = () => all;
export function setChanges(c: Changes) { all = withChanges(c); fresh = true; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* storage blocked */ } hear.forEach((f) => f()); }
/** Asks for what's new, at most every five minutes. */
export async function refreshLibrary(now = false) {
  if (!now && Date.now() - asked < 3e5) return;
  asked = Date.now();
  try {
    const r = await fetch('/api/usage?library=1'), c = r.ok && r.headers.get('content-type')?.includes('json') ? ((await r.json()) as Changes) : null;
    if (c && Array.isArray(c.items) && Array.isArray(c.hidden)) return setChanges(c);
  } catch { /* offline: the list we have still works */ }
  fresh = true; hear.forEach((f) => f());
}
const listen = (f: () => void) => { hear.add(f); return () => { hear.delete(f); }; };
export function useLibrary() { const list = useSyncExternalStore(listen, library), ready = useSyncExternalStore(listen, () => fresh); useEffect(() => { void refreshLibrary(); }, []); return { list, ready }; }
export const info = (id: string) => all.find((g) => g.id === id);

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SAME: [RegExp, string][] = [[/\bpimples?\b|\bzits?\b/g, 'acne'], [/\bedges\b/g, 'hairline'], [/\bcolor/g, 'colour'], [/\bodor/g, 'odour'], [/\bmoisturiz/g, 'moisturis'], [/\banemia\b/g, 'anaemia'], [/\bfiber\b/g, 'fibre'], [/\baging\b/g, 'ageing'], [/\borganiz/g, 'organis'], [/\bdiscoloration\b/g, 'discolouration'], [/\bvitamin (a|b\d*|c|d|e|k)\b/g, 'vitamin$1']];
const said = (s: string) => SAME.reduce((t, [a, b]) => t.replace(a, b), plain(s)).replace(/\b(my|the|a|an|for|to|of|and|is|are|how|do|i|get|rid|what|helps?|with|best|stop|why|when|have|need|that|requires?|between|before|understanding|managing|about|education|awareness|building|creating|arrange)\b/g, ' ').split(' ').filter((w) => w.length > 1);
// Words that fit nearly every guide: they help with the order, but a guide isn't left out for not having them.
const SOFT = /^(health|healthy|signs?|management|maintenance|care|advice|support|medical|wellness|wellbeing|everyday|affecting|factors|different|types?|techniques?|habits?|properly|natural|seek)$/;
const stem = (w: string) => (w.length < 5 ? w : w.replace(/(isation|ations?|ements?|ional|ings?|ives?|ions?|ities|ity|als?|ies|es|s|e|y)$/, (e, _, at: number) => (at >= 4 || e === 's' ? '' : e)));
const starts = (hay: string, w: string) => ` ${hay}`.includes(` ${stem(w)}`);
const same = (s: string) => SAME.reduce((t, [a, b]) => t.replace(a, b), plain(s));

// Each guide's words, worked out once.
const WORDS = new WeakMap<GuideInfo, { title: string; tags: string; rest: string; own: string[]; name: string }>();
const wordsOf = (g: GuideInfo) => { let w = WORDS.get(g); if (!w) { w = { title: same(g.title), tags: same(g.tags.join(' ')), rest: same(`${g.sub} ${g.sum} ${CATS.find((c) => c.id === g.cat)!.label} ${g.kind}`), own: g.tags.map((t) => said(t).join(' ')), name: said(g.title).join(' ') }; WORDS.set(g, w); } return w; };
/** Every word has to fit somewhere. A match in the title or a concern counts more than one in the summary. */
export function findGuides(q: string, list: GuideInfo[] = all): GuideInfo[] {
  const words = said(q);
  if (!words.length) return [];
  const whole = words.join(' '), firm = words.filter((w) => !SOFT.test(w)), must = firm.length ? firm : words;
  const hits = list.map((g) => {
    const { title, tags, rest, own, name } = wordsOf(g);
    let score = 0, got = 0;
    for (const w of words) { const s = starts(title, w) ? 5 : starts(tags, w) ? 4 : starts(rest, w) ? 1 : 0; score += s; if (s && must.includes(w)) got++; }
    if (own.includes(whole)) score += 3 * words.length;
    if (name === whole) score += 6 * words.length;
    return { g, score: score / words.length, part: got / must.length };
  });
  const order = (l: typeof hits) => l.sort((a, b) => b.part - a.part || b.score - a.score).map((x) => x.g), full = hits.filter((x) => x.part === 1);
  // "My edges are thinning": no guide has every word, but the concern is named. Failing that, most of a longer question will do.
  if (full.length) return order(full);
  const named = guidesAbout(q).filter((g) => list.includes(g));
  return named.length ? named : order(hits.filter((x) => x.part > 0.6));
}

/* Narrowing a list down. */
export interface Filters { kind?: GuideKind; cat?: Cat; sub?: string; easy?: boolean; time?: 'short' | 'long'; when?: When }
export const SHORT = 1;
export const narrow = (list: GuideInfo[], f: Filters) => list.filter((g) => (!f.kind || g.kind === f.kind) && (!f.cat || g.cat === f.cat) && (!f.sub || g.sub === f.sub) && (!f.easy || g.easy) && (!f.time || (g.min <= SHORT) === (f.time === 'short')) && (!f.when || g.when === f.when));

// Words that are in everyday food and fitness talk: on their own they don't mean someone wants a guide.
const COMMON = new Set(['protein', 'diet', 'nutrition', 'iron', 'zinc', 'water', 'energy', 'collagen', 'healing', 'sun', 'bones', 'winter', 'tea', 'digestion', 'balance', 'basics', 'men', 'routine', 'fruit', 'vegetables', 'avocado', 'tomato', 'papaya', 'cucumber', 'honey', 'ginger', 'turmeric', 'lemon', 'lime', 'oats', 'oatmeal', 'rest', 'drink more', 'caffeine', 'tired', 'skin', 'hair', 'nails', 'weave', 'office', 'desk', 'hips', 'face', 'bath', 'burn', 'beginner', 'motivation', 'overdose', 'vitamins', 'supplements', 'omega 3', 'vitamin c', 'vitamin d', 'vitamin a', 'selenium', 'fish oil', 'coconut', 'olive oil', 'coconut oil', 'wash day', 'moisturiser', 'healthy lifestyle', 'wellness', 'stretch', 'stretching', 'relax', 'consistency', 'discipline', 'habits', 'natural', 'glow', 'mobility', 'flexibility', 'recovery', 'rest day', 'sleep', 'hydration', 'diy', 'shoulders', 'hygiene', 'epa', 'dha', 'ala', 'scars', 'safety', 'herbs', 'ridges', 'allergy', 'panic', 'calm', 'stiff', 'edges']);
const EVERYDAY = /^(?:(?:protein|whey|casein|muscle|gym|workout|strength|weights?|cardio|running|cycling|walking|walk|steps?|dumbbell|exercise|workout|chest|breast|shake|fibre|fiber|beans?|salt|sodium|sugar|carbs?|calcium|magnesium|potassium|copper|folate|b12|nuts?|seeds?|berries|carrots?|liver|dairy|meat|fish|salmon|eggs?|spinach|almonds|butter|cocoa|chocolate|garlic|cinnamon|cloves|mint|hibiscus|sorrel|zobo|kefir|yogh?urt|kimchi|vegan|vegetarian|pregnan(?:t|cy)|period|plan(?:ning)?|time|busy|happy|happiness|mood|health|healthy|ageing|older|food|meal|portions?|balanced diet|healthy plate|food groups|label|dose|dosage|how much|thirsty|dehydration|electrolytes?|sports drink|juice|calendar|friends?|community|social|music|phone|weekly|daily|morning|evening|night|weekend|face cream|lotion|gel|towels|feet|hands|arms|legs|knees|neck|back|heart|gut|immune|immunity|flu|cold|cramps|weight|weight loss|goals?|realistic goals|lifestyle change|exercise plan|workout routine|long term|creatine|creatine monohydrate|protein powder|multivitamin|probiotics?|prebiotics?|omega|iu|rda|10000 steps|7000 steps|amino acids|bcaa|superfood|antioxidants?|coconut water|green tea|matcha|seed|butter|oil)$)/;
const KNOWN = new Map<string, boolean>();
const telling = (tag: string) => { let k = KNOWN.get(tag); if (k === undefined) { k = !COMMON.has(tag) && !EVERYDAY.test(tag) && !INGREDIENT.has(tag); KNOWN.set(tag, k); } return k; };
// An ingredient's own name is food talk too ("is ginger healthy?").
const INGREDIENT = new Set(WELLNESS.filter((g) => g.kind === 'ingredient' && (g.cat === 'natural' || g.cat === 'food' || g.cat === 'supplements')).flatMap((g) => { const own = `${plain(g.title)} ${plain(g.id)}`, first = own.split(' ')[0]; return g.tags.map(plain).filter((t) => own.includes(t) || t.includes(first)); }));
/** Guides worth offering next to what someone asked Coach. At most two, and only when a concern is named. */
export function guidesAbout(text: string): GuideInfo[] {
  const t = ` ${plain(text)} `;
  return all.map((g) => ({ g, n: g.tags.reduce((n, tag) => { const w = plain(tag); return n + (w && telling(w) && (t.includes(` ${w} `) || t.includes(` ${w}s `)) ? w.split(' ').length + (plain(g.title).includes(w) ? 0.5 : 0) : 0); }, 0) }))
    .filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 2).map((x) => x.g);
}

/* Your own library: saved, recent, routines and suggestions. */
const useInfos = (rows: { id: string }[] | undefined) => { const { list } = useLibrary(); return useMemo(() => { const by = new Map(list.map((g) => [g.id, g])); return (rows ?? []).map((x) => by.get(x.id)).filter((g): g is GuideInfo => !!g); }, [rows, list]); };
export const useSavedGuides = () => useInfos(useStore((s) => s.savedGuides));
export const useRecentGuides = () => useInfos(useStore((s) => s.recentGuides)).slice(0, 12);
export const isDone = (log: { id: string }[] | undefined, id: string, day: string) => (log ?? []).some((x) => x.id === `${id}:${day}`);
export const lastDays = (n: number, today = todayKey()) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
/** A weekly routine is done for the week; the others are done for the day. */
export const doneNow = (g: GuideInfo, log: { id: string }[] | undefined, today = todayKey()) => (g.when === 'weekly' ? lastDays(7, today) : [today]).some((d) => isDone(log, g.id, d));

export interface Me { saved: string[]; recent: string[]; hour: number; day: string; cycle?: boolean; pregnant?: boolean; goals?: string[] }
/** Guides that fit what someone reads, saves and tracks. Interests only: nothing here says anything about their health. */
export function suggest(me: Me, list: GuideInfo[] = all, n = 4): { g: GuideInfo; why: string }[] {
  const by = new Map(list.map((g) => [g.id, g])), seen = new Set([...me.recent, ...me.saved]), out: { g: GuideInfo; why: string }[] = [];
  const turn = [...me.day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const add = (pool: GuideInfo[], why: string) => { const p = pool.filter((g) => !seen.has(g.id)); if (!p.length || out.length >= n) return; const g = p[turn % p.length]; seen.add(g.id); out.push({ g, why }); };
  const when: When = me.hour < 12 ? 'morning' : 'evening';
  const liked = [...new Set([...me.recent, ...me.saved])].map((id) => by.get(id)).filter((g): g is GuideInfo => !!g);
  for (const l of liked.slice(0, 2)) add(list.filter((g) => g.cat === l.cat && g.sub === l.sub), `Because you read ${l.title}`);
  if (me.pregnant) add(list.filter((g) => ['pregnancy-food', 'pelvic-floor', 'postpartum', 'folate'].includes(g.id)), 'For pregnancy and after');
  else if (me.cycle) add(list.filter((g) => g.cat === 'women' && g.sub === 'Your cycle'), 'Goes with your cycle tracking');
  add(list.filter((g) => g.kind === 'routine' && g.when === when), when === 'morning' ? 'For this morning' : 'For this evening');
  if (me.goals?.some((g) => /muscle|strong|strength|gain/.test(g))) add(list.filter((g) => ['strength-basics', 'muscle-health', 'rest-days', 'sleep-exercise', 'warm-up'].includes(g.id)), 'For your goal');
  for (let i = 0; out.length < n && i < 6; i++) add(list.filter((g) => g.easy && START.includes(g.id)), 'A good place to start');
  return out;
}
export const START = ['simple-skincare', 'brushing', 'beauty-plate', 'walking', 'sleep-schedule', 'dry-skin', 'natural-remedies-safely', 'habits-that-stick', 'hair-type-guide', 'stress-everyday', 'supplement-claims', 'sun-protection'];

export const guidePath = (id: string) => `/library/${id}`;
export const guideLink = (id: string) => `${webOrigin()}${guidePath(id)}`;
/** A guide shared in a post or message is its link. Shown as a card, with the link itself taken out of the words. */
export function guideIn(text: string | null | undefined): { text: string; guide?: GuideInfo } {
  if (!text) return { text: '' };
  for (const m of text.matchAll(/https?:\/\/[^\s/]+\/library\/([a-z0-9-]+)/g)) {
    const g = (m[0].startsWith(`${SITE}/`) || m[0].startsWith(`${webOrigin()}/`)) && info(m[1]);
    if (g) return { text: text.replace(m[0], '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), guide: g };
  }
  return { text };
}

export class GuideError extends Error { constructor(message: string, public why: 'sign-in' | 'plus' | 'gone' | 'other') { super(message); } }
const kept = new Map<string, GuideText>();
export const forgetGuides = () => kept.clear();
export async function openGuide(id: string): Promise<GuideText> {
  const have = kept.get(id);
  if (have) return have;
  const res = await fetch(`/api/usage?guide=${encodeURIComponent(id)}`, { headers: await aiHeaders() });
  const d = (await res.json().catch(() => ({}))) as GuideText & { error?: string; signIn?: boolean; premium?: boolean };
  if (!res.ok || !d.body) throw new GuideError(d.error ?? 'That didn’t load. Try again.', d.signIn ? 'sign-in' : d.premium ? 'plus' : res.status === 404 ? 'gone' : 'other');
  kept.set(id, d);
  return d;
}
export function useGuide(id: string) {
  const [text, setText] = useState<GuideText | null>(kept.get(id) ?? null), [error, setError] = useState<GuideError | Error | null>(null), [n, setN] = useState(0);
  useEffect(() => { let live = true; setError(null); setText(kept.get(id) ?? null); openGuide(id).then((t) => { if (live) setText(t); }, (e: Error) => { if (live) setError(e); }); return () => { live = false; }; }, [id, n]);
  return { text, error, retry: () => setN((x) => x + 1) };
}
