import { describe, expect, it } from 'vitest';
import { barcodeForms, codeFromScan, expandShort, labelEnergy, shopOwnCode, validBarcode } from './barcodes';
import { impossible, mended } from './foodCheck';
import type { Food } from './types';

describe('barcodes', () => {
  it('finds a US pack however it was scanned or stored', () => {
    for (const c of ['049000028904', '0049000028904', '00049000028904']) expect(barcodeForms(c)).toEqual(expect.arrayContaining(['0049000028904', '049000028904', '04900002890', '4900002890']));
    expect(barcodeForms('049000028904')[0]).toBe('049000028904');
  });
  it('expands the short code on small US packs', () => {
    expect(expandShort('04963406')).toBe('049000006346');
    expect(expandShort('01234565')).toBe('012345000065');
    expect(barcodeForms('04963406')).toContain('0049000006346');
    expect(expandShort('96385074')).toBeNull();
    expect(expandShort('04963407')).toBeNull();
  });
  it('leaves other countries’ codes alone', () => {
    expect(barcodeForms('5000159407236')).toEqual(['5000159407236', '05000159407236']);
    expect(barcodeForms('96385074')).toEqual(expect.arrayContaining(['96385074', '0000096385074']));
  });
  it('finds the single pack from the code on a case', () => {
    expect(barcodeForms('10049000028901')).toContain('0049000028904');
  });
  it('spots misreads, web links and shop counter codes', () => {
    expect(validBarcode('5000159407236')).toBe(true);
    expect(validBarcode('5000159407237')).toBe(false);
    expect(codeFromScan('https://example.com/p/12345678901234?x=1')).toBeNull();
    expect(codeFromScan('https://id.gs1.org/01/05000159407236/10/ABC')).toBe('05000159407236');
    expect(codeFromScan('(01)05000159407236(17)270101')).toBe('05000159407236');
    expect(codeFromScan('5000159407237')).toBeNull();
    expect(shopOwnCode('2012345001234')).toBe(true);
    expect(shopOwnCode('5000159407236')).toBe(false);
  });
});

describe('labels with gaps', () => {
  it('converts kJ and counts no protein only when carbs and fat explain the calories', () => {
    expect(labelEnergy({ kcal: null, kj: 180, protein: 0, carbs: 10.6, fat: 0 })).toEqual({ kcal: 43, protein: 0 });
    expect(labelEnergy({ kcal: 42, kj: null, protein: null, carbs: 10.6, fat: 0 })).toEqual({ kcal: 42, protein: 0 });
    expect(labelEnergy({ kcal: 250, kj: null, protein: null, carbs: 20, fat: 5 })).toEqual({ kcal: 250, protein: null });
    expect(labelEnergy({ kcal: 42, kj: null, protein: null, carbs: 10, fat: null })).toEqual({ kcal: 42, protein: null });
  });
  it('shows oils at no more than pure fat', () => {
    for (const kcal of [923, 929, 947]) { const f = mended({ per100: { kcal, protein: 0, carbs: 0, fat: 100, fiber: null } as Food['per100'] }); expect(f.per100.kcal).toBe(900); expect(impossible(f)).toBe(false); }
  });
});
