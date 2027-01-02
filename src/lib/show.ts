/**
 * How amounts are written for this person: energy in kcal or kJ, body weight in kg, lb or stone, water in ml or fl oz.
 * Everything is stored in kcal, kg and ml; only the words on screen change. Never use these in text for the AI.
 */
import { useStore } from '@/store/useStore';
import { setFirstDay } from './dates';

export const KJ = 4.184, FL_OZ = 29.5735;
const S = () => useStore.getState().settings;
const say = (n: number, d = 0) => n.toLocaleString(undefined, { maximumFractionDigits: d });

export const energyUnit = (): 'kcal' | 'kJ' => (S().energyUnit === 'kJ' ? 'kJ' : 'kcal');
/** The number alone, in the person's unit. */
export const energyNum = (kcal: number) => (energyUnit() === 'kJ' ? Math.round(kcal * KJ) : kcal);
/** "520 kcal" or "2,176 kJ". */
export const energy = (kcal: number | null | undefined) => `${kcal == null ? '—' : say(energyNum(kcal))} ${energyUnit()}`;

/** "72.5 kg", "159.8 lb" or "11 st 5.8 lb". */
export function bodyW(kg: number, unit = S().bodyUnit): string {
  if (unit === 'kg') return `${say(kg, 1)} kg`;
  const lb = Math.round((kg / 0.45359237) * 10) / 10;
  if (!S().stone) return `${say(lb, 1)} lb`;
  const st = Math.floor(lb / 14), rest = Math.round((lb - st * 14) * 10) / 10;
  return st ? `${st} st${rest ? ` ${say(rest, 1)} lb` : ''}` : `${say(lb, 1)} lb`;
}

export const isOz = () => S().waterUnit === 'oz';
/** A drink: "330 ml", "1.5 litres" or "11 fl oz". */
export const drink = (ml: number) => (isOz() ? `${say(ml / FL_OZ, ml < 300 ? 1 : 0)} fl oz` : ml >= 1000 ? `${+(ml / 1000).toFixed(2)} ${ml === 1000 ? 'litre' : 'litres'}` : `${say(ml)} ml`);
/** A day's total: "1.5 L" or "51 fl oz". */
export const waterSum = (ml: number, d = 1) => (isOz() ? `${say(ml / FL_OZ)} fl oz` : `${say(ml / 1000, d)} L`);

setFirstDay(S().weekStart);
useStore.subscribe((s, prev) => { if (s.settings.weekStart !== prev.settings.weekStart) setFirstDay(s.settings.weekStart); });
/** A ready-made sentence ("about 250 kcal more") in the person's energy unit. */
export const inUnits = (text: string) => (energyUnit() === 'kJ' ? text.replace(/(\d[\d,]*(?:\.\d+)?)( ?[–-] ?(\d[\d,]*))? ?kcal\b/g, (_, a: string, r?: string, b?: string) => { const n = (x: string) => say(energyNum(Number(x.replace(/,/g, '')))); return `${n(a)}${r && b ? `–${n(b)}` : ''} kJ`; }) : text);
