import { describe, expect, it } from 'vitest';
import { closeMatch } from '@/lib/useMoreFoods';

describe('online search starts by itself when the dish is not really in the app', () => {
  it('matches when every word typed is in a local food name', () => {
    expect(closeMatch('jollof rice', ['Jollof rice with chicken', 'Rice, white'])).toBe(true);
    expect(closeMatch('fried plantains', ['Plantain, fried'])).toBe(true);
    expect(closeMatch('Égusi soup', ['Egusi soup'])).toBe(true);
  });
  it('does not count near-spellings or partial matches as having the dish', () => {
    expect(closeMatch('chicken katsu curry', ['Chicken curry', 'Chicken breast'])).toBe(false);
    expect(closeMatch('mofongo relleno', ['Mango', 'Mofongo'])).toBe(false);
  });
});
