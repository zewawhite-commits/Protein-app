import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GUIDES, editable, indexOf } from '../../api/_lib/wellness/index';
import { missing, tidy } from '../../api/_lib/wellness/check';
import { TOPICS } from '../../api/_lib/wellness/topics';
import { SOURCES } from '../../api/_lib/wellness/types';
import { WELLNESS } from '@/data/wellnessIndex';
import { BASIS, CATS, FRONT, doneNow, findGuides, guideIn, guideLink, guidesAbout, info, lastDays, library, narrow, setChanges, START, suggest, withChanges, type Me } from './wellness';
import { blank, slug, toForm, toGuide, type FullGuide } from './guideEdit';
import { NUTRIENTS } from './nutrients';
import { mergeSnapshots } from './sync';
import { useStore } from '@/store/useStore';

vi.stubGlobal('window', { location: { origin: 'https://app.test' } });

const text = (g: (typeof GUIDES)[number]) => [g.title, g.sum, ...g.body.flat(2), ...(g.steps ?? []).flat(), ...g.safety, g.help ?? ''].join(' ');
const top = (q: string, n = 3) => findGuides(q).slice(0, n).map((g) => g.id);

describe('the guides', () => {
  it('the titles in the app match the guides on the server (run scripts/build-wellness-index.ts)', () => expect(WELLNESS).toEqual(JSON.parse(JSON.stringify(GUIDES.map(indexOf)))));
  it('the app carries no guide text', () => { for (const g of WELLNESS) expect(Object.keys(g).every((k) => ['id', 'cat', 'sub', 'kind', 'title', 'sum', 'tags', 'min', 'easy', 'when', 'nutrients'].includes(k))).toBe(true); });
  it('15 categories, eight on the front page, each with real content', () => {
    expect(CATS).toHaveLength(15); expect(FRONT.map((c) => c.label)).toEqual(['Hair & Scalp', 'Skin & Beauty', 'Natural Ingredients', 'Women’s Wellness', 'Body Care', 'Daily Habits', 'Sleep & Recovery', 'Nutrition & Beauty']);
    for (const c of CATS) expect(GUIDES.filter((g) => g.cat === c.id).length, c.id).toBeGreaterThanOrEqual(9);
  });
  it('every guide has sources, somewhere to go next, and enough to say', () => {
    expect(new Set(GUIDES.map((g) => g.id)).size).toBe(GUIDES.length); expect(new Set(GUIDES.map((g) => g.title)).size).toBe(GUIDES.length);
    for (const g of GUIDES) {
      expect(g.id).toMatch(/^[a-z0-9-]+$/);
      expect(text(g).split(/\s+/).length, g.id).toBeGreaterThan(g.kind === 'routine' ? 70 : 80);
      expect(g.src.length, g.id).toBeGreaterThan(0); for (const s of g.src) expect(SOURCES[s as string]?.[1], `${g.id} ${s}`).toMatch(/^https:\/\//);
      expect(g.next.length, g.id).toBeGreaterThan(0); for (const n of g.next) { expect(info(n), `${g.id} → ${n}`).toBeTruthy(); expect(n).not.toBe(g.id); }
      for (const n of g.nutrients ?? []) if (!['protein', 'water', 'fiber', 'carbs', 'fat'].includes(n)) expect(n in NUTRIENTS, `${g.id} ${n}`).toBe(true);
      for (const [h, b] of g.body) expect(b in BASIS, `${g.id} ${h}`).toBe(true);
      if (g.kind === 'routine') { expect(g.steps?.length, g.id).toBeGreaterThanOrEqual(4); expect(g.when, g.id).toBeTruthy(); }
      if (g.kind === 'ingredient') { expect(g.safety.length, g.id).toBeGreaterThan(0); expect(g.body.some(([, b]) => b !== 'general' && b !== 'traditional'), g.id).toBe(true); }
      expect(text(g), g.id).not.toMatch(/\b(miracle|guaranteed|alcohol|wine|beer)\b/i);
    }
  });
  it('each one passes the same check the owner’s articles do', () => { const ids = new Set(GUIDES.map((g) => g.id)); for (const g of GUIDES) { const t = tidy(JSON.parse(JSON.stringify(editable(g))))!; expect(missing(t, ids, '2027-01-02'), g.id).toEqual([]); expect(t, g.id).toEqual(JSON.parse(JSON.stringify(editable(g)))); } });
  it('no two guides say the same thing', () => { const seen = new Map<string, string>(); for (const g of GUIDES) for (const [h, , t] of g.body) for (const l of Array.isArray(t) ? [t.join(' ')] : [t]) { if (l.length < 60) continue; expect(seen.get(l), `${g.id} repeats ${seen.get(l)}: ${h}`).toBeUndefined(); seen.set(l, g.id); } });
  it('every natural ingredient answers the same questions, with a grade that isn’t the tradition', () => {
    for (const g of GUIDES.filter((x) => x.cat === 'natural' && x.kind === 'ingredient')) {
      const h = g.body.map(([x]) => x); for (const want of ['What it is', 'Traditional uses', 'What studies show', 'On hair', 'On skin', 'How it’s prepared']) expect(h, g.id).toContain(want);
      expect(g.body.find(([x]) => x === 'Traditional uses')![1], g.id).toBe('traditional'); expect(['strong', 'limited', 'insufficient'], g.id).toContain(g.body.find(([x]) => x === 'What studies show')![1]);
      expect(g.safety.some((s) => s.startsWith('Allergy and irritation:')) && g.safety.some((s) => s.startsWith('Ask first:')), g.id).toBe(true);
    }
  });
  it('supplements never tell someone how much to take', () => { for (const g of GUIDES.filter((x) => x.cat === 'supplements')) expect(text(g), g.id).not.toMatch(/\b(?:take|try|start with|use) \d[\d,.]*\s?(?:mg|g|mcg|µg|micrograms?|iu)\b/i); });
});

describe('every topic asked for', () => {
  const rows = Object.entries(TOPICS).flatMap(([c, t]) => Object.entries(t).map(([name, id]) => ({ c, name, id })));
  it('all 15 sections and 315 topics lead to a guide', () => { expect(Object.keys(TOPICS)).toHaveLength(15); expect(rows).toHaveLength(315); for (const r of rows) expect(info(r.id), `${r.c}: ${r.name}`).toBeTruthy(); });
  it('searching a topic’s own name finds its guide', () => { const lost = rows.filter((r) => !top(r.name, 6).includes(r.id)).map((r) => `${r.name} → ${r.id} (got ${top(r.name, 3).join(', ')})`); expect(lost).toEqual([]); });
});

describe('finding a guide', () => {
  it.each([['dark spots', 'dark-spots'], ['hyperpigmentation', 'dark-spots'], ['my hair is thinning what do i do', 'thicker-hair'], ['edges', 'protective-styles'], ['pimples', 'acne'], ['brittle nails', 'brittle-nails'], ['body odor', 'body-freshness'], ['how to stop breakage', 'breakage'], ['4c', 'coily-hair'], ['rosemary', 'rosemary-oil'], ['bleaching cream', 'skin-lightening-safety'], ['hair loss iron', 'iron-hair'], ['back pain', 'posture'], ['can’t sleep insomnia', 'sleep-better'], ['stress', 'stress-everyday'], ['bad breath', 'bad-breath'], ['period cramps', 'period-food'], ['blue light glasses', 'eye-strain'], ['creatine', 'creatine'], ['constipation', 'gut-health']])('%s', (q, id) => expect(top(q, 4)).toContain(id));
  it('nonsense finds nothing', () => { expect(findGuides('zxqv')).toEqual([]); expect(findGuides('   ')).toEqual([]); });
  it('food searches aren’t taken for concerns', () => { for (const q of ['jollof rice', 'chicken breast', 'tofu scramble', 'burger', 'oat milk latte', 'sushi', 'pad thai']) expect(findGuides(q), q).toEqual([]); });
  it('filters narrow by type, level, reading time, time of day and topic', () => {
    const all = library(), only = (f: Parameters<typeof narrow>[1]) => narrow(all, f);
    expect(only({})).toHaveLength(all.length);
    for (const k of ['guide', 'concern', 'routine', 'ingredient'] as const) { const l = only({ kind: k }); expect(l.length, k).toBeGreaterThan(15); expect(l.every((g) => g.kind === k)).toBe(true); }
    expect(only({ easy: true }).every((g) => g.easy)).toBe(true); expect(only({ time: 'short' }).length + only({ time: 'long' }).length).toBe(all.length); expect(only({ time: 'short' }).length).toBeGreaterThan(40); expect(only({ time: 'long' }).length).toBeGreaterThan(40);
    for (const w of ['morning', 'evening', 'weekly'] as const) expect(only({ when: w, kind: 'routine' }).length, w).toBeGreaterThanOrEqual(2);
    expect(only({ cat: 'skin', sub: 'Skin concerns', easy: true }).every((g) => g.cat === 'skin' && g.sub === 'Skin concerns' && g.easy)).toBe(true);
  });
});

describe('Coach', () => {
  it('offers guides when a concern is named', () => { expect(guidesAbout('My hair is thin and I have bad dandruff, what can I eat?').map((g) => g.id)).toContain('dandruff'); expect(guidesAbout('Any tips for dark spots on my face?')[0].id).toBe('dark-spots'); expect(guidesAbout('I get hair loss').length).toBeGreaterThan(0); expect(guidesAbout('my gums bleed, bleeding gums every day')[0].id).toBe('gum-health'); });
  it('stays quiet on food and training', () => { for (const q of ['How much protein did I have today?', 'Give me a high protein dinner with avocado', 'What should I eat after the gym?', 'How do I lose weight?', 'Is honey better than sugar?', 'Did I drink enough water?', 'Plan my week', 'Is ginger tea good?', 'How many steps today?', 'Give me a chest workout', 'I want a vegan breakfast with seeds and berries', 'How much fibre is in beans?', 'What is a balanced diet?', 'Should I eat eggs or fish?', 'I feel happy with my food today']) expect(guidesAbout(q).map((g) => g.id), q).toEqual([]); });
  it('never more than two', () => expect(guidesAbout('acne dark spots dandruff brittle nails body odour stress').length).toBe(2));
});

describe('suggestions', () => {
  const me = (o: Partial<Me> = {}): Me => ({ saved: [], recent: [], hour: 8, day: '2027-01-01', ...o });
  it('four, never one already read or saved, steady for the day', () => {
    const a = suggest(me({ recent: ['acne', 'dark-spots'], saved: ['sleep-better'] })); expect(a).toHaveLength(4); expect(new Set(a.map((x) => x.g.id)).size).toBe(4);
    for (const x of a) expect(['acne', 'dark-spots', 'sleep-better']).not.toContain(x.g.id); expect(a[0].why).toBe('Because you read Acne: what helps'.replace('Acne: what helps', info('acne')!.title)); expect(suggest(me({ recent: ['acne', 'dark-spots'], saved: ['sleep-better'] }))).toEqual(a);
  });
  it('a new person gets a routine for the time of day and places to start', () => { const a = suggest(me({ hour: 20 })); expect(a).toHaveLength(4); expect(a[0]).toMatchObject({ why: 'For this evening', g: { kind: 'routine', when: 'evening' } }); });
  it('women’s topics only for people who track a cycle or chose pregnancy, and no wording about health', () => {
    for (let d = 1; d < 29; d++) for (const x of suggest(me({ day: `2027-02-${String(d).padStart(2, '0')}` }))) expect(x.g.cat).not.toBe('women');
    expect(suggest(me({ cycle: true })).some((x) => x.g.cat === 'women')).toBe(true); expect(suggest(me({ cycle: true, pregnant: true })).some((x) => x.why === 'For pregnancy and after')).toBe(true);
    for (const x of suggest(me({ cycle: true, goals: ['muscle'] }))) expect(x.why).not.toMatch(/you have|deficien|risk|symptom/i);
  });
  it('the starting points exist', () => { for (const id of START) expect(info(id)?.easy, id).toBe(true); });
});

describe('routines, recents and saving', () => {
  beforeEach(() => useStore.setState({ savedGuides: [], recentGuides: [], routineDays: [], deleted: {} }));
  const st = () => useStore.getState();
  it('a shared guide is its link, shown as a card without the link', () => {
    expect(guideIn(`Try this\n\n${guideLink('acne')}`)).toMatchObject({ text: 'Try this', guide: { id: 'acne' } });
    expect(guideIn('https://nutiviliai.vercel.app/library/honey').guide?.id).toBe('honey');
    for (const t of ['https://evil.example/library/acne', `${guideLink('acne').replace('acne', 'nope')}`, 'hello', '']) expect(guideIn(t)).toEqual({ text: t });
    expect(guideIn(null)).toEqual({ text: '' });
  });
  it('saved guides follow the person, and a removed one stays removed', () => {
    expect(st().toggleSavedGuide('acne')).toBe(true); expect(st().savedGuides).toHaveLength(1);
    const other = { savedGuides: st().savedGuides };
    expect(st().toggleSavedGuide('acne')).toBe(false);
    expect(mergeSnapshots({ savedGuides: st().savedGuides, deleted: st().deleted }, other, Date.now(), Date.now()).savedGuides).toEqual([]);
  });
  it('a daily routine counts for the day, a weekly one for the week, and both can be undone on every phone', () => {
    const day = '2027-01-10', daily = info('oral-routine')!, weekly = info('self-care-week')!;
    st().setRoutineDone(daily.id, day, true); st().setRoutineDone(daily.id, day, true); expect(st().routineDays).toHaveLength(1);
    expect(doneNow(daily, st().routineDays, day)).toBe(true); expect(doneNow(daily, st().routineDays, '2027-01-11')).toBe(false);
    st().setRoutineDone(weekly.id, day, true); expect(doneNow(weekly, st().routineDays, '2027-01-16')).toBe(true); expect(doneNow(weekly, st().routineDays, '2027-01-17')).toBe(false);
    const other = { routineDays: st().routineDays }; st().setRoutineDone(daily.id, day, false);
    expect(mergeSnapshots({ routineDays: st().routineDays, deleted: st().deleted }, other, Date.now(), Date.now()).routineDays!.map((x) => x.id)).toEqual([`${weekly.id}:${day}`]);
    expect(lastDays(7, '2027-03-02')).toEqual(['2027-02-24', '2027-02-25', '2027-02-26', '2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02']);
  });
  it('recently viewed keeps the newest first, once each, and survives un-saving', () => {
    for (const id of ['acne', 'honey', 'acne']) st().sawGuide(id);
    expect(st().recentGuides.map((x) => x.id)).toEqual(['acne', 'honey']); st().toggleSavedGuide('acne'); st().toggleSavedGuide('acne');
    expect(mergeSnapshots({ recentGuides: st().recentGuides, deleted: st().deleted }, {}, Date.now(), Date.now()).recentGuides!.map((x) => x.id)).toContain('acne');
  });
});

describe('the owner’s changes reach the app', () => {
  const extra = { ...WELLNESS[0], id: 'rice-water', title: 'Rice water' };
  it('new, edited and taken-down guides', () => {
    expect(withChanges(null)).toBe(WELLNESS);
    const l = withChanges({ hidden: ['acne'], items: [extra, { ...info('honey')!, title: 'Honey, updated' }, { ...extra, id: 'odd', cat: 'cars' as never }] });
    expect(l).toHaveLength(WELLNESS.length); expect(l.find((g) => g.id === 'acne')).toBeUndefined(); expect(l.find((g) => g.id === 'honey')!.title).toBe('Honey, updated'); expect(l.find((g) => g.id === 'odd')).toBeUndefined();
    setChanges({ hidden: ['acne'], items: [extra] }); expect(findGuides('rice water').map((g) => g.id)).toContain('rice-water'); expect(info('acne')).toBeUndefined(); setChanges({ hidden: [], items: [] }); expect(info('acne')).toBeTruthy();
  });
  it('the editor gives back exactly what it was given', () => { for (const g of GUIDES) { const e = JSON.parse(JSON.stringify(editable(g))) as FullGuide; expect(toGuide(toForm(e)), g.id).toEqual(e); } expect(slug('Rice Water: Does it work?')).toBe('rice-water-does-it-work'); expect(toGuide({ ...blank(), title: 'Crème brûlée skin' }).id).toBe('creme-brulee-skin'); });
  it('nothing half-finished or over-promising can be published', () => {
    const ids = new Set(GUIDES.map((g) => g.id)), bad = missing(tidy({ id: 'x1' })!, ids, '2027-01-02'); expect(bad.length).toBeGreaterThanOrEqual(6);
    const ok = JSON.parse(JSON.stringify(editable(GUIDES[0]))) as FullGuide; expect(missing(tidy(ok)!, ids, '2027-01-02')).toEqual([]);
    expect(missing(tidy({ ...ok, sum: 'This oil cures acne for good.' })!, ids, '2027-01-02').join()).toMatch(/promises too much/); expect(missing(tidy({ ...ok, src: [['Me', 'http://x.y']] })!, ids, '2027-01-02').join()).toMatch(/source/);
    expect(missing(tidy({ ...ok, next: ['nope'] })!, ids, '2027-01-02').join()).toMatch(/nope/); expect(missing(tidy({ ...ok, checked: '2030-01-01' })!, ids, '2027-01-02').join()).toMatch(/future/);
    for (const id of ['', 'A B', '../x', 'manage', 'new', '<b>']) expect(tidy({ ...ok, id }), id).toBeNull();
    expect(tidy({ ...ok, image: 'javascript:alert(1)', evil: 1 })).not.toHaveProperty('image'); expect(tidy({ ...ok, evil: 1 })).not.toHaveProperty('evil');
  });
});
