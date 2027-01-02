import { afterEach, describe, expect, it } from 'vitest';
import { useStore } from '@/store/useStore';
import { bodyW, drink, energy, inUnits, waterSum } from './show';
import { fromFirst, weekOf } from './dates';
import { weekStart } from './workoutStats';
import { lastWeekStart } from './weekly';
import { goodTimes, nameMeals, ramadanMeals, ramadanNow } from './ramadan';
import { alertsAhead } from './ahead';
import { computeNudges } from './nudges';
import { fitsDiet } from './goals';

const set = (p: object) => useStore.getState().updateSettings(p);
afterEach(() => set({ energyUnit: undefined, waterUnit: undefined, stone: undefined, bodyUnit: 'kg', weekStart: undefined }));

describe('units people choose', () => {
  it('shows kcal unless they pick kJ', () => {
    expect(energy(500)).toBe('500 kcal'); expect(inUnits('About 250 kcal')).toBe('About 250 kcal');
    set({ energyUnit: 'kJ' });
    expect(energy(500)).toBe('2,092 kJ'); expect(energy(null)).toBe('— kJ');
    expect(inUnits('About 250 kcal, then 100–200 kcal more')).toBe('About 1,046 kJ, then 418–837 kJ more');
  });
  it('writes stone and pounds', () => {
    expect(bodyW(72.5)).toBe('72.5 kg'); set({ bodyUnit: 'lb' }); expect(bodyW(72.5)).toBe('159.8 lb');
    set({ stone: true }); expect(bodyW(72.5)).toBe('11 st 5.8 lb'); expect(bodyW(14 * 11 * 0.45359237)).toBe('11 st'); expect(bodyW(5)).toBe('11 lb');
    // Never "10 st 14 lb".
    for (let kg = 30; kg < 200; kg += 0.05) { const m = /st (\d+(\.\d)?) lb/.exec(bodyW(kg)); if (m) expect(Number(m[1])).toBeLessThan(14); }
  });
  it('writes water in fluid ounces', () => {
    expect(drink(330)).toBe('330 ml'); expect(waterSum(1500)).toBe('1.5 L'); set({ waterUnit: 'oz' });
    expect([drink(237), drink(355), drink(591), waterSum(2000)]).toEqual(['8 fl oz', '12 fl oz', '20 fl oz', '68 fl oz']);
  });
});

describe('the day the week starts', () => {
  it('moves every week together', () => {
    // 2 Jan 2027 is a Saturday.
    expect(weekOf('2027-01-02')[0]).toBe('2026-12-28'); expect(lastWeekStart('2027-01-02')).toBe('2026-12-21');
    set({ weekStart: 0 }); expect(weekOf('2027-01-02')[0]).toBe('2026-12-27'); expect(weekOf('2027-01-02')[6]).toBe('2027-01-02'); expect(weekStart('2027-01-02')).toBe('2026-12-27'); expect(lastWeekStart('2027-01-02')).toBe('2026-12-20');
    expect(fromFirst(['S', 'M', 'T'])[0]).toBe('S');
    set({ weekStart: 6 }); expect(weekOf('2027-01-02')[0]).toBe('2027-01-02'); expect(weekOf('2027-01-01')[0]).toBe('2026-12-26');
  });
});

describe('Ramadan times', () => {
  const r = { suhoor: '05:10', iftar: '18:20' }, at = (h: number, m = 0) => new Date(2027, 1, 10, h, m), D = '2027-02-10';
  it('knows when they fast', () => {
    expect(ramadanNow(r, at(12))).toMatchObject({ fasting: true, until: '18:20', left: 380 });
    expect(ramadanNow(r, at(5, 10)).fasting).toBe(true); expect(ramadanNow(r, at(18, 20)).fasting).toBe(false);
    expect(ramadanNow(r, at(20))).toMatchObject({ fasting: false, until: '05:10', left: 550 }); expect(ramadanNow(r, at(4)).left).toBe(70);
    expect(goodTimes({ suhoor: '05:00', iftar: '05:30' })).toBe(false);
  });
  it('renames the two meals and puts them back', () => {
    const on = nameMeals(undefined, 4, true, r)!; expect(on.names).toMatchObject({ breakfast: 'Suhoor', dinner: 'Iftar' }); expect(on.times).toMatchObject({ breakfast: '04:40', dinner: '18:20' });
    const off = nameMeals(on, 4, false)!; expect(off.names).toEqual({}); expect(off.times).toEqual({});
    expect(nameMeals({ order: ['breakfast', 'dinner'], names: { dinner: 'Supper' } }, 4, true, r)!.names).toEqual({ breakfast: 'Suhoor', dinner: 'Supper' });
  });
  it('moves reminders to suhoor and iftar, and stays quiet while fasting', () => {
    expect(ramadanMeals(r).map((m) => m.time)).toEqual(['04:40', '18:20']);
    expect(alertsAhead(at(0), [D], { enabled: true }, { entries: [], plans: [], workedOut: false, weighed: false, ramadan: r }).map((a) => `${a.at.getHours()}:${a.at.getMinutes()} ${a.title}`)).toEqual(['4:40 Suhoor ends soon', '18:20 Iftar time']);
    const base = { date: D, entries: [], totals: { kcal: 0, protein: 0, sodium: 0, fiber: 0 } as never, proteinGoal: 0, targets: null, streak: 5, times: { enabled: true }, water: { ml: 0, goal: 2000, tracks: true }, ramadan: r };
    expect(computeNudges({ ...base, now: at(16) }).filter((n) => n.kind === 'meal' || n.icon === 'water')).toEqual([]);
    expect(computeNudges({ ...base, now: at(20, 30) }).map((n) => n.title)).toEqual(expect.arrayContaining(['Iftar time', 'Hydration check']));
    expect(computeNudges({ ...base, ramadan: null, now: at(16) }).some((n) => n.icon === 'water')).toBe(true);
  });
});

describe('Jain diet', () => {
  const ok = (name: string, ingredients?: string[]) => fitsDiet({ name, ...(ingredients && { source: 'recipe', recipe: { ingredients: ingredients.map((n) => ({ name: n })) } }) }, 'jain');
  it('leaves out roots, bulbs, eggs, honey and mushrooms', () => {
    for (const n of ['Potato, boiled', 'Onions, raw', 'Garlic, raw', 'Carrots, raw', 'Beetroot', 'Egg, boiled', 'Honey', 'Mushrooms, white', 'Chicken breast', 'Salmon', 'Cassava flour', 'Sweet potato', 'Ginger root, raw', 'Vegetable curry', 'Red wine']) expect(ok(n), n).toBe(false);
    for (const n of ['Rice, cooked', 'Milk, whole', 'Paneer', 'Apple', 'Tomatoes, raw', 'Lentils, boiled', 'Ginger, ground', 'Ground ginger', 'Turmeric, ground', 'Peanuts', 'Cabbage', 'Okra']) expect(ok(n), n).toBe(true);
  });
  it('reads a recipe\'s ingredients', () => {
    expect(ok('Paneer curry', ['Paneer', 'Tomato', 'Cream', 'Turmeric powder'])).toBe(true);
    expect(ok('Paneer curry', ['Paneer', 'Onion', 'Cream'])).toBe(false);
  });
});
