import { describe, expect, it } from 'vitest';
import { dateOf, importKey, parseCsv, readImport } from './importCsv';

describe('parseCsv', () => {
  it('handles quotes, commas inside quotes, CRLF and BOM', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","he said ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'he said "hi"']]);
  });
  it('detects semicolon exports', () => {
    expect(parseCsv('Date;Calories\n2026-01-02;250,5')).toEqual([['Date', 'Calories'], ['2026-01-02', '250,5']]);
  });
});

describe('dateOf', () => {
  it('reads ISO and slash dates in the chosen order', () => {
    expect(dateOf('2026-03-04', 'mdy')).toBe('2026-03-04');
    expect(dateOf('03/04/2026', 'mdy')).toBe('2026-03-04');
    expect(dateOf('03/04/2026', 'dmy')).toBe('2026-04-03');
    expect(dateOf('31/02/2026', 'dmy')).toBeNull();
    expect(dateOf('nonsense', 'mdy')).toBeNull();
  });
});

describe('readImport', () => {
  it('reads a MyFitnessPal-style meal summary', () => {
    const csv = 'Date,Meal,Calories,Fat (g),Saturated Fat,Carbohydrates (g),Fiber,Sugar,Protein (g),Sodium (mg)\n2026-11-01,Breakfast,420,12,3,55,6,9,24,380\n2026-11-01,Dinner,700,25,8,60,7,5,45,900\n';
    const r = readImport(csv);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ date: '2026-11-01', meal: 'breakfast', name: 'Breakfast total', kcal: 420, protein: 24, carbs: 55, fat: 12, fiber: 6, sugar: 9, sodium: 380 });
    expect(r.rows[1].meal).toBe('dinner');
    expect(r.found).toContain('Calories');
  });
  it('reads a Cronometer-style servings file with names and amounts', () => {
    const csv = 'Day,Time,Group,Food Name,Amount,Energy (kcal),Protein (g),Carbs (g),Fat (g),Fiber (g)\n2026-11-02,08:00,Breakfast,"Oats, rolled",1.00 cup,307,10.7,54.8,5.3,8.2\n2026-11-02,,Snacks,Apple,1 medium,95,0.5,25,0.3,4.4\n';
    const r = readImport(csv);
    expect(r.rows.map((x) => x.name)).toEqual(['Oats, rolled (1.00 cup)', 'Apple (1 medium)']);
    expect(r.rows[1].meal).toBe('snack');
    expect(r.from).toBe('2026-11-02');
  });
  it('skips rows without a date or any numbers, never inventing values', () => {
    const csv = 'Date,Name,Calories,Protein\n,Ghost,100,5\n11/03/2026,Toast,,\n11/03/2026,Egg,78,\n';
    const r = readImport(csv);
    expect(r.skipped).toBe(2);
    expect(r.rows).toEqual([expect.objectContaining({ date: '2026-11-03', name: 'Egg', kcal: 78, protein: null, carbs: null })]);
    expect(r.ambiguousDates).toBe(true);
  });
  it('finds the header after a title line', () => {
    expect(readImport('My export\nDate,Calories\n2026-01-01,100').rows).toHaveLength(1);
  });
  it('returns nothing for a file without dates or calories', () => {
    expect(readImport('a,b\n1,2').rows).toEqual([]);
  });
  it('gives the same key for the same row', () => {
    const r = readImport('Date,Name,Calories\n2026-01-01,Rice,200\n2026-01-01,Rice,200');
    expect(importKey(r.rows[0])).toBe(importKey(r.rows[1]));
  });
});
