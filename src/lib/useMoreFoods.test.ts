import { expect, it } from 'vitest';
import { isProductName } from './useMoreFoods';
it('knows when a product itself is meant', () => {
  for (const q of ['Nutella', 'oreo', 'Kit Kat', 'coca-cola', "M&M’s"]) expect(isProductName(q)).toBe(true);
  for (const q of ['nutella toast', 'milk', 'lasagna', 'mars', 'almonds']) expect(isProductName(q)).toBe(false);
});
