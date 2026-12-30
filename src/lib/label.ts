/**
 * Nutrition-label reading (shared by api/recognize.ts). The AI only transcribes what is
 * printed on the pack — these are the manufacturer's own numbers, like barcode data —
 * and the person checks them against the label before saving.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { RECOGNITION_MODEL } from './recognition.js';
import type { Per100 } from './types.js';

export interface LabelRead {
  isLabel: boolean;
  name: string;
  /** What the printed column is per: 100 g, 100 ml, or one serving. */
  basis: 'per100g' | 'per100ml' | 'perServing';
  servingGrams: number;
  kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null;
  sugar: number | null; addedSugar?: number | null; satFat: number | null; sodiumMg: number | null; saltG: number | null;
  note: string;
}

const N = { type: ['number', 'null'] } as const;
const SCHEMA = {
  type: 'object',
  properties: {
    isLabel: { type: 'boolean' }, name: { type: 'string' },
    basis: { type: 'string', enum: ['per100g', 'per100ml', 'perServing'] }, servingGrams: { type: 'number' },
    kcal: N, protein: N, carbs: N, fat: N, fiber: N, sugar: N, addedSugar: N, satFat: N, sodiumMg: N, saltG: N,
    note: { type: 'string' },
  },
  required: ['isLabel', 'name', 'basis', 'servingGrams', 'kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'addedSugar', 'satFat', 'sodiumMg', 'saltG', 'note'],
  additionalProperties: false,
} as const;

const SYSTEM = `You read the nutrition information panel printed on food packaging for a nutrition-tracking app.

Transcribe ONLY what is printed. Never estimate, fill in or correct a value: if a nutrient isn't printed or you can't read it clearly, return null for it.
- Prefer the "per 100 g" (or "per 100 ml") column when the label has one and set "basis" accordingly. If the label only gives values per serving, use those and set "basis" to "perServing".
- "servingGrams": the serving size in grams (or ml) if printed, else 0.
- "kcal": energy in kilocalories. If only kJ is printed, convert (kJ ÷ 4.184) and say so in "note".
- "sodiumMg" if sodium is printed (in mg); "saltG" if salt is printed (in g). Don't convert between them.
- "carbs" = total carbohydrate; "sugar" = of which sugars (total); "addedSugar" = "Includes Xg Added Sugars" / "added sugars" if the label lists it, else null; "fat" = total fat; "satFat" = saturates; "fiber" = fibre.
- "name": the product name if visible in the photo, else "".
- "note": one short line on anything the person should double-check (blurry digits, cut-off rows, kJ conversion), else "".
If the photo is not a nutrition label, set isLabel to false, all values null, and explain briefly in "note".`;

export async function readLabelWithClient(client: Anthropic, imageBase64: string, mediaType: string): Promise<LabelRead> {
  const response = await client.beta.messages.create({
    model: RECOGNITION_MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
    system: SYSTEM,
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: mediaType as 'image/jpeg', data: imageBase64 } },
      { type: 'text', text: 'Read this nutrition label.' },
    ] }],
  });
  if (response.stop_reason === 'refusal') throw new Error('The photo could not be read. Try another photo.');
  const text = response.content.find((b) => b.type === 'text');
  if (response.stop_reason !== 'end_turn' || !text || text.type !== 'text') throw new Error('The label reader didn’t finish. Please try again.');
  let raw: Partial<LabelRead>;
  try { raw = JSON.parse(text.text) as Partial<LabelRead>; } catch { throw new Error('The label reader didn’t finish. Please try again.'); }
  return checkEnergy(sanitizeLabel(raw));
}

const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null);

export function sanitizeLabel(raw: Partial<LabelRead>): LabelRead {
  return {
    isLabel: !!raw.isLabel,
    name: String(raw.name ?? '').slice(0, 80),
    basis: raw.basis === 'perServing' || raw.basis === 'per100ml' ? raw.basis : 'per100g',
    servingGrams: num(raw.servingGrams, 2000) ?? 0,
    kcal: num(raw.kcal, 5000), protein: num(raw.protein, 1000), carbs: num(raw.carbs, 1000), fat: num(raw.fat, 1000), fiber: num(raw.fiber, 1000),
    sugar: num(raw.sugar, 1000), addedSugar: num(raw.addedSugar, 1000), satFat: num(raw.satFat, 1000), sodiumMg: num(raw.sodiumMg, 100000), saltG: num(raw.saltG, 1000),
    note: String(raw.note ?? '').slice(0, 200),
  };
}

/**
 * The energy on a label has to agree with its protein, carbs and fat (4, 4 and 9 kcal a gram). When it's about
 * 4.2 times too high, the kJ figure was read instead of kcal: put right. Any other clear mismatch is pointed out.
 */
export function checkEnergy(l: LabelRead): LabelRead {
  if (l.kcal == null || l.protein == null || l.carbs == null || l.fat == null) return l;
  const made = 4 * l.protein + 4 * l.carbs + 9 * l.fat;
  if (made < 20) return l;
  const x = l.kcal / made;
  const say = (t: string) => (l.note ? `${t} ${l.note}` : t).slice(0, 200);
  if (x > 3.5 && x < 4.9) return { ...l, kcal: Math.round(l.kcal / 4.184), note: say('The label’s kJ figure was changed to kcal. Please check it.') };
  // Fibre, polyols and alcohol move the sum a little; more than this is a misread digit.
  if (Math.abs(l.kcal - made) > 40 && (x > 1.45 || x < 0.6)) return { ...l, note: say('The calories don’t match the protein, carbs and fat. Please check the numbers.') };
  return l;
}

/**
 * Label values as per-100 g (or per-100 ml) numbers. Per-serving labels are scaled by the
 * printed serving size; without one they can't be converted, so this returns null.
 * A label must at least give energy or protein, and no value may exceed what 100 g can hold.
 */
/**
 * Plain-language highlights for a label, using the UK front-of-pack thresholds per 100 g
 * (halved for drinks per 100 ml): high/low in sugar, fat, saturates and salt, plus
 * protein and fibre claims (EU: protein ≥ 12% of energy; fibre ≥ 3 g / 6 g per 100 g).
 */
export function labelHighlights(p: { kcal: number | null; protein: number; sugar?: number | null; fat?: number | null; satFat?: number | null; sodium?: number | null; fiber?: number | null }, unit: 'g' | 'ml'): { tone: 'good' | 'watch' | 'neutral'; text: string }[] {
  const d = unit === 'ml' ? 0.5 : 1;
  const out: { tone: 'good' | 'watch' | 'neutral'; text: string }[] = [];
  const rate = (v: number | null | undefined, low: number, high: number, what: string) => {
    if (v == null) return;
    if (v > high * d) out.push({ tone: 'watch', text: `High in ${what}` });
    else if (v <= low * d) out.push({ tone: 'good', text: `Low in ${what}` });
  };
  rate(p.sugar, 5, 22.5, 'sugar');
  rate(p.fat, 3, 17.5, 'fat');
  rate(p.satFat, 1.5, 5, 'saturated fat');
  rate(p.sodium != null ? (p.sodium * 2.5) / 1000 : null, 0.3, 1.5, 'salt');
  if (p.kcal && p.kcal > 0 && (p.protein * 4) / p.kcal >= 0.2) out.push({ tone: 'good', text: 'High in protein' });
  else if (p.kcal && p.kcal > 0 && (p.protein * 4) / p.kcal >= 0.12) out.push({ tone: 'good', text: 'Source of protein' });
  if (p.fiber != null && p.fiber >= 6) out.push({ tone: 'good', text: 'High in fibre' });
  else if (p.fiber != null && p.fiber >= 3) out.push({ tone: 'good', text: 'Source of fibre' });
  return out;
}

export function labelPer100(l: LabelRead): Per100 | null {
  if (!l.isLabel || (l.kcal == null && l.protein == null)) return null;
  const k = l.basis === 'perServing' ? (l.servingGrams > 0 ? 100 / l.servingGrams : 0) : 1;
  if (!k) return null;
  const s = (v: number | null, d = 1) => (v == null ? null : Math.round(v * k * 10 ** d) / 10 ** d);
  const sodium = l.sodiumMg ?? (l.saltG != null ? l.saltG * 400 : null);
  const out: Per100 = { protein: s(l.protein) ?? 0, kcal: s(l.kcal, 0), fat: s(l.fat), carbs: s(l.carbs), fiber: s(l.fiber), sugar: s(l.sugar), addedSugar: s(l.addedSugar ?? null), satFat: s(l.satFat), sodium: s(sodium, 0) };
  const mass = (out.protein ?? 0) + (out.fat ?? 0) + (out.carbs ?? 0);
  if (mass > 101 || (out.kcal ?? 0) > 905) return null; // more than 100 g of macros in 100 g, or denser than pure fat: misread
  return out;
}
