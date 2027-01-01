import { useEffect, useMemo, useState } from 'react';
import { WELLNESS } from '@/data/wellnessIndex';
import { useStore } from '@/store/useStore';
import { aiHeaders } from './premium';
import { SITE, webOrigin } from './web';

/** The Wellness Library: titles are in the app, the guides come from the server, for members only. */
export type Cat = 'hair' | 'skin' | 'nails' | 'natural' | 'habits' | 'body' | 'food';
export type GuideKind = 'guide' | 'routine' | 'ingredient';
export type Basis = 'research' | 'traditional' | 'general';
export interface GuideInfo { id: string; cat: Cat; sub: string; kind: GuideKind; title: string; sum: string; tags: string[]; min: number; nutrients?: string[] }
export interface GuideText { id: string; body: [string, Basis, string | string[]][]; steps?: [string, string][]; safety: string[]; help?: string; sources: [string, string][]; next: string[] }

export const CATS: { id: Cat; label: string; sub: string }[] = [
  { id: 'hair', label: 'Hair & scalp', sub: 'Growth, breakage, wash days' },
  { id: 'skin', label: 'Skin & beauty', sub: 'Acne, dark spots, routines' },
  { id: 'nails', label: 'Nails & hands', sub: 'Strength, cuticles, dry hands' },
  { id: 'natural', label: 'Natural ingredients', sub: 'Herbs, oils, kitchen remedies' },
  { id: 'habits', label: 'Healthy habits', sub: 'Morning, evening, sleep, calm' },
  { id: 'body', label: 'Body & lifestyle', sub: 'Posture, mobility, recovery' },
  { id: 'food', label: 'Beauty nutrition', sub: 'What to eat for hair, skin, nails' },
];
export const KINDS: { id: GuideKind; label: string; one: string }[] = [{ id: 'guide', label: 'Guides', one: 'Guide' }, { id: 'routine', label: 'Routines', one: 'Routine' }, { id: 'ingredient', label: 'Ingredients', one: 'Ingredient' }];
export const BASIS: Record<Basis, { label: string; says: string }> = {
  research: { label: 'Research', says: 'Tested in studies, or advice from health bodies' },
  traditional: { label: 'Traditional', says: 'Used for a long time, not proven' },
  general: { label: 'Good habit', says: 'Sensible everyday advice' },
};
export const info = (id: string) => WELLNESS.find((g) => g.id === id);

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SAME: [RegExp, string][] = [[/\bpimples?\b|\bzits?\b/g, 'acne'], [/\bedges\b/g, 'hairline'], [/\bcolor/g, 'colour'], [/\bodor/g, 'odour'], [/\bmoisturizer/g, 'moisturiser'], [/\banemia\b/g, 'anaemia']];
const said = (s: string) => SAME.reduce((t, [a, b]) => t.replace(a, b), plain(s)).replace(/\b(my|the|a|an|for|to|of|and|is|are|how|do|i|get|rid|what|helps?|with|best|stop|why)\b/g, ' ').split(' ').filter((w) => w.length > 1);
const starts = (hay: string, w: string) => ` ${hay}`.includes(` ${w.length > 4 ? w.replace(/(ing|es|s)$/, '') : w}`);

/** Every word has to fit somewhere. A match in the title or a concern counts more than one in the summary. */
export function findGuides(q: string, list: GuideInfo[] = WELLNESS): GuideInfo[] {
  const words = said(q);
  if (!words.length) return [];
  const hits = list.map((g) => {
    const title = plain(g.title), tags = plain(g.tags.join(' ')), rest = plain(`${g.sub} ${g.sum} ${CATS.find((c) => c.id === g.cat)!.label} ${g.kind}`);
    let score = 0;
    for (const w of words) { const s = starts(title, w) ? 5 : starts(tags, w) ? 4 : starts(rest, w) ? 1 : 0; if (!s) return null; score += s; }
    if (g.tags.some((t) => plain(t) === words.join(' '))) score += 3;
    return { g, score };
  }).filter((x) => x !== null).sort((a, b) => b.score - a.score).map((x) => x.g);
  // "My edges are thinning": no guide has every word, but the concern is named.
  return hits.length ? hits : guidesAbout(q).filter((g) => list.includes(g));
}

// Words that are in everyday food and fitness talk: on their own they don't mean someone wants a guide.
const COMMON = new Set(['protein', 'diet', 'nutrition', 'iron', 'zinc', 'water', 'energy', 'collagen', 'healing', 'sun', 'bones', 'winter', 'tea', 'digestion', 'balance', 'basics', 'men', 'routine', 'fruit', 'vegetables', 'avocado', 'tomato', 'papaya', 'cucumber', 'honey', 'ginger', 'turmeric', 'lemon', 'lime', 'oats', 'oatmeal', 'rest', 'drink more', 'caffeine', 'tired', 'skin', 'hair', 'nails', 'weave', 'office', 'desk', 'hips', 'face', 'bath', 'burn', 'beginner', 'motivation', 'overdose', 'vitamins', 'supplements', 'omega 3', 'vitamin c', 'vitamin d', 'vitamin a', 'selenium', 'fish oil', 'coconut', 'olive oil', 'coconut oil', 'wash day', 'moisturiser', 'healthy lifestyle', 'wellness', 'stretch', 'stretching', 'relax', 'consistency', 'discipline', 'habits', 'natural', 'glow', 'mobility', 'flexibility', 'recovery', 'rest day', 'sleep', 'hydration', 'diy', 'shoulders', 'hygiene', 'epa', 'dha', 'ala', 'scars', 'safety', 'herbs', 'ridges', 'allergy', 'panic', 'calm', 'stiff', 'edges']);
/** Guides worth offering next to what someone asked Coach. At most two, and only when a concern is named. */
export function guidesAbout(text: string): GuideInfo[] {
  const t = ` ${plain(text)} `;
  return WELLNESS.map((g) => ({ g, n: g.tags.reduce((n, tag) => { const w = plain(tag); return n + (!COMMON.has(w) && (t.includes(` ${w} `) || t.includes(` ${w}s `)) ? w.split(' ').length : 0); }, 0) }))
    .filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 2).map((x) => x.g);
}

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

export class GuideError extends Error { constructor(message: string, public why: 'sign-in' | 'plus' | 'other') { super(message); } }
const kept = new Map<string, GuideText>();
export const forgetGuides = () => kept.clear();
export async function openGuide(id: string): Promise<GuideText> {
  const have = kept.get(id);
  if (have) return have;
  const res = await fetch(`/api/usage?guide=${encodeURIComponent(id)}`, { headers: await aiHeaders() });
  const d = (await res.json().catch(() => ({}))) as GuideText & { error?: string; signIn?: boolean; premium?: boolean };
  if (!res.ok || !d.body) throw new GuideError(d.error ?? 'That didn’t load. Try again.', d.signIn ? 'sign-in' : d.premium ? 'plus' : 'other');
  kept.set(id, d);
  return d;
}
export function useGuide(id: string) {
  const [text, setText] = useState<GuideText | null>(kept.get(id) ?? null), [error, setError] = useState<GuideError | Error | null>(null), [n, setN] = useState(0);
  useEffect(() => { let live = true; setError(null); setText(kept.get(id) ?? null); openGuide(id).then((t) => { if (live) setText(t); }, (e: Error) => { if (live) setError(e); }); return () => { live = false; }; }, [id, n]);
  return { text, error, retry: () => setN((x) => x + 1) };
}

export const useSavedGuides = () => { const ids = useStore((s) => s.savedGuides); return useMemo(() => (ids ?? []).map((x) => info(x.id)).filter((g): g is GuideInfo => !!g), [ids]); };
