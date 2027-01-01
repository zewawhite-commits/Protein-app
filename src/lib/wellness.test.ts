import { describe, expect, it, vi } from 'vitest';
import { GUIDES, guide, indexOf } from '../../api/_lib/wellness/index';
import { SOURCES } from '../../api/_lib/wellness/types';
import { WELLNESS } from '@/data/wellnessIndex';
import { CATS, findGuides, guideIn, guideLink, guidesAbout, info } from './wellness';
import { NUTRIENTS } from './nutrients';
import { mergeSnapshots } from './sync';
import { useStore } from '@/store/useStore';

vi.stubGlobal('window', { location: { origin: 'https://app.test' } });

const text = (g: (typeof GUIDES)[number]) => [g.title, g.sum, ...g.body.flat(2), ...(g.steps ?? []).flat(), ...g.safety, g.help ?? ''].join(' ');
const top = (q: string) => findGuides(q).slice(0, 3).map((g) => g.id);

describe('the guides', () => {
  it('the titles in the app match the guides on the server (run scripts/build-wellness-index.ts)', () => expect(WELLNESS).toEqual(JSON.parse(JSON.stringify(GUIDES.map(indexOf)))));
  it('the app carries no guide text', () => { for (const g of WELLNESS) expect(Object.keys(g).every((k) => ['id', 'cat', 'sub', 'kind', 'title', 'sum', 'tags', 'min', 'nutrients'].includes(k))).toBe(true); });
  it('every area has real content, and every guide has sources and somewhere to go next', () => {
    expect(new Set(GUIDES.map((g) => g.id)).size).toBe(GUIDES.length);
    for (const c of CATS) expect(GUIDES.filter((g) => g.cat === c.id).length, c.id).toBeGreaterThanOrEqual(5);
    for (const g of GUIDES) {
      expect(g.id).toMatch(/^[a-z0-9-]+$/);
      expect(text(g).split(/\s+/).length, g.id).toBeGreaterThan(70);
      expect(g.src.length, g.id).toBeGreaterThan(0); for (const s of g.src) expect(SOURCES[s]?.[1], `${g.id} ${s}`).toMatch(/^https:\/\//);
      for (const n of g.next) { expect(info(n), `${g.id} → ${n}`).toBeTruthy(); expect(n).not.toBe(g.id); }
      for (const n of g.nutrients ?? []) if (!['protein', 'water'].includes(n)) expect(n in NUTRIENTS, `${g.id} ${n}`).toBe(true);
      if (g.kind === 'routine') expect(g.steps?.length, g.id).toBeGreaterThanOrEqual(4);
      if (g.kind === 'ingredient') { expect(g.safety.length, g.id).toBeGreaterThan(0); expect(g.body.some(([, b]) => b === 'research'), g.id).toBe(true); }
      expect(text(g), g.id).not.toMatch(/\b(cures?|miracle|guaranteed|detox|alcohol|wine|beer)\b(?!d)/i);
    }
  });
  it('an unknown guide is nothing', () => expect(guide('../secret')).toBeNull());
});

describe('finding a guide', () => {
  it.each([['dark spots', 'dark-spots'], ['hyperpigmentation', 'dark-spots'], ['my hair is thinning what do i do', 'thicker-hair'], ['edges', 'protective-styles'], ['pimples', 'acne'], ['brittle nails', 'brittle-nails'], ['body odor', 'body-freshness'], ['how to stop breakage', 'breakage'], ['4c', 'wash-day-curly'], ['rosemary', 'rosemary-oil'], ['bleaching cream', 'skin-lightening-safety'], ['hair loss iron', 'iron-hair'], ['back pain', 'posture'], ['can’t sleep insomnia', 'sleep-better'], ['stress', 'breathing-reset']])('%s', (q, id) => expect(top(q)).toContain(id));
  it('nonsense finds nothing', () => { expect(findGuides('zxqv')).toEqual([]); expect(findGuides('   ')).toEqual([]); });
  it('food searches aren’t taken for concerns', () => { for (const q of ['jollof rice', 'chicken breast', 'protein shake', 'burger', 'oat milk latte']) expect(findGuides(q), q).toEqual([]); });
});

describe('Coach', () => {
  it('offers guides when a concern is named', () => { expect(guidesAbout('My hair is thin and I have bad dandruff, what can I eat?').map((g) => g.id)).toContain('dandruff'); expect(guidesAbout('Any tips for dark spots on my face?')[0].id).toBe('dark-spots'); expect(guidesAbout('I get hair loss').length).toBeGreaterThan(0); });
  it('stays quiet on food and training', () => { for (const q of ['How much protein did I have today?', 'Give me a high protein dinner with avocado', 'What should I eat after the gym?', 'How do I lose weight?', 'Is honey better than sugar?', 'Did I drink enough water?', 'Plan my week']) expect(guidesAbout(q), q).toEqual([]); });
  it('never more than two', () => expect(guidesAbout('acne dark spots dandruff brittle nails body odour stress').length).toBe(2));
});

describe('sharing and saving', () => {
  it('a shared guide is its link, shown as a card without the link', () => {
    expect(guideIn(`Try this\n\n${guideLink('acne')}`)).toMatchObject({ text: 'Try this', guide: { id: 'acne' } });
    expect(guideIn('https://nutiviliai.vercel.app/library/honey').guide?.id).toBe('honey');
    for (const t of ['https://evil.example/library/acne', `${guideLink('acne').replace('acne', 'nope')}`, 'hello', '']) expect(guideIn(t)).toEqual({ text: t });
    expect(guideIn(null)).toEqual({ text: '' });
  });
  it('saved guides follow the person, and a removed one stays removed', () => {
    useStore.setState({ savedGuides: [], deleted: {} });
    expect(useStore.getState().toggleSavedGuide('acne')).toBe(true); expect(useStore.getState().savedGuides).toHaveLength(1);
    const other = { savedGuides: useStore.getState().savedGuides };
    expect(useStore.getState().toggleSavedGuide('acne')).toBe(false);
    const { savedGuides, deleted } = useStore.getState();
    expect(mergeSnapshots({ savedGuides, deleted }, other, Date.now(), Date.now()).savedGuides).toEqual([]);
  });
});
