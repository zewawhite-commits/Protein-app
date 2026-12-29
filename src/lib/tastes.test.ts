import { describe, expect, it } from 'vitest';
import { AI_TASTE, isNigerian, mayOffer, wantsNigerian } from './tastes';
import { varietiesFor } from './varieties';

describe('Nigerian dishes are never recommended by default', () => {
  it('only when the person says they enjoy that food', () => {
    for (const n of ['Egusi soup', 'Jollof rice', 'Pounded yam', 'Moi moi', 'Suya', 'Nigerian fried rice']) { expect(mayOffer(n), n).toBe(false); expect(mayOffer(n, ['West African']), n).toBe(true); expect(mayOffer(n, ['Italian']), n).toBe(false); }
    expect(isNigerian('Beans and plantain', 'Nigeria')).toBe(true);
    expect(wantsNigerian(['Nigerian'])).toBe(true);
  });
  it('leaves everything else alone', () => {
    for (const n of ['Waakye', 'Banku and tilapia', 'Chicken curry', 'Oatmeal', 'Beef stew', 'Ewe cheese', 'Boiled eggs', 'Paella', 'Doro wat', 'Yam, raw', 'Pap al pomodoro']) expect(mayOffer(n), n).toBe(true);
  });
  it('the AI is told the same, and kinds of food don’t start with one', () => {
    expect(AI_TASTE).toMatch(/Never suggest or recommend Nigerian/);
    for (const k of ['soup', 'stew', 'beef', 'beans', 'swallow', 'porridge', 'goat', 'snack', 'breakfast', 'vegan']) { const o = varietiesFor(k)!.options.map((x) => x.label); expect(isNigerian(o[0]), `${k}: ${o[0]}`).toBe(false); }
  });
});
