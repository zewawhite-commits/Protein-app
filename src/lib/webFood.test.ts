import { describe, expect, it, vi } from 'vitest';
import { checkWebFood, webFoodWithClient } from './webFood';

const page = 'https://www.brand.com/bars/peanut';
const raw = { found: true, name: 'Peanut bar', brand: 'Brand', basis: 'per_serving', servingLabel: '1 bar', servingGrams: 50, kcal: 200, protein: 20, carbs: 16, fat: 7, fiber: 3, sugar: 2, satFat: 3, sodiumMg: 150, sourceUrl: page };

describe('a food found on the web', () => {
  it('is worked out per 100 g from the serving on the page', () => {
    const f = checkWebFood(raw, [`${page}?x=1`])!;
    expect(f.per100).toMatchObject({ kcal: 400, protein: 40, carbs: 32, fat: 14, sodium: 300 });
    expect(f.serving).toEqual({ label: '1 bar', grams: 50 });
    expect(f.source.site).toBe('brand.com');
    expect(f.check).toBeUndefined();
  });
  it('is refused when the page was never found, the serving has no weight, or the numbers are impossible', () => {
    expect(checkWebFood(raw, ['https://other.com/x'])).toBeNull();
    expect(checkWebFood({ ...raw, servingGrams: null }, [page])).toBeNull();
    expect(checkWebFood({ ...raw, basis: 'per_100', kcal: 1674 }, [page])).toBeNull(); // kJ read as kcal
    expect(checkWebFood({ ...raw, kcal: null }, [page])).toBeNull();
    expect(checkWebFood({ ...raw, found: false }, [page])).toBeNull();
    expect(checkWebFood({ ...raw, sourceUrl: 'javascript:alert(1)' }, ['javascript:alert(1)'])).toBeNull();
  });
  it('leaves what the page does not say unknown, and flags calories that do not fit', () => {
    expect(checkWebFood({ ...raw, fiber: null, sugar: 40 }, [page])!.per100).toMatchObject({ fiber: null, sugar: null });
    expect(checkWebFood({ ...raw, kcal: 330 }, [page])!.check).toBe(true);
  });
  it('continues a search that paused, and only believes pages the search returned', async () => {
    const hit = { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: page }] };
    const create = vi.fn()
      .mockResolvedValueOnce({ stop_reason: 'pause_turn', content: [hit] })
      .mockResolvedValueOnce({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'report_food', input: raw }] });
    const f = await webFoodWithClient({ beta: { messages: { create } } } as never, 'peanut bar');
    expect(f?.per100.kcal).toBe(400);
    expect(create).toHaveBeenCalledTimes(2);
  });
});
