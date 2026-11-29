import { describe, expect, it } from 'vitest';
import { veganCheck } from './veganCheck';

describe('Is this vegan?', () => {
  it('finds dairy, egg, honey and meat, and says vegetarian when only dairy/egg', () => {
    expect(veganCheck('Wheat flour, sugar, butter, skimmed milk powder, salt')).toMatchObject({ vegan: 'no', vegetarian: 'yes', animal: ['dairy'] });
    expect(veganCheck('Oats, honey, almonds')).toMatchObject({ vegan: 'no', vegetarian: 'yes' });
    expect(veganCheck('Sugar, glucose syrup, gelatine, citric acid')).toMatchObject({ vegan: 'no', vegetarian: 'no' });
    expect(veganCheck('Rice noodles, fish sauce, peanuts')).toMatchObject({ vegan: 'no', vegetarian: 'no' });
  });
  it('does not mistake plant foods with animal-sounding names', () => {
    expect(veganCheck('Coconut milk, peanut butter, butter beans, cocoa butter, eggplant, salt').vegan).toBe('yes');
  });
  it('flags uncertainty instead of guessing', () => {
    const r = veganCheck('Potatoes, sunflower oil, natural flavouring, E471');
    expect(r.vegan).toBe('unsure');
    expect(r.unsure.length).toBe(2);
    expect(veganCheck('Potatoes, sunflower oil, natural flavouring', ['en:vegan']).vegan).toBe('yes');
  });
  it('says unknown when there is no ingredient list and no label', () => {
    expect(veganCheck(undefined).vegan).toBe('unknown');
    expect(veganCheck(undefined, ['en:vegan']).vegan).toBe('yes');
    expect(veganCheck(undefined, ['en:vegetarian'])).toMatchObject({ vegan: 'unsure', vegetarian: 'yes' });
  });
  it('does not call a product vegan when the database is unsure (Nutella listed as "sugar, palm oil")', () => {
    expect(veganCheck('sugar, palm oil', ['en:vegetarian', 'en:maybe-vegan']).vegan).toBe('unsure');
    expect(veganCheck('sugar, palm oil', ['en:non-vegan']).vegan).toBe('no');
  });
});
