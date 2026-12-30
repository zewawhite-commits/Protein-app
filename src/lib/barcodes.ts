/**
 * One product's barcode can be written several ways: 12 digits on a US or Canadian pack, 13 with a zero
 * in front in most databases, 8 on small packs (a shortened 12), 14 on a case. These helpers find the
 * product whichever way it was scanned and whichever way a source stored it.
 */
const checkDigit = (body: string): string => {
  let t = 0;
  for (let i = 0; i < body.length; i++) t += Number(body[body.length - 1 - i]) * (i % 2 ? 1 : 3);
  return String((10 - (t % 10)) % 10);
};
const checks = (code: string) => checkDigit(code.slice(0, -1)) === code.slice(-1);

/** The full 12 digits behind the short 8-digit code on small US packs, or null when it isn't one. */
export function expandShort(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [n, a, b, c, d, e, last, chk] = code;
  const body = '012'.includes(last) ? `${n}${a}${b}${last}0000${c}${d}${e}` : last === '3' ? `${n}${a}${b}${c}00000${d}${e}` : last === '4' ? `${n}${a}${b}${c}${d}00000${e}` : `${n}${a}${b}${c}${d}${e}0000${last}`;
  return checkDigit(body) === chk ? body + chk : null;
}

/** Whether the last digit agrees with the others. A wrong one means a misread or a typing slip. */
export const validBarcode = (code: string): boolean => /^(\d{8}|\d{12,14})$/.test(code) && (checks(code) || !!expandShort(code));

/** Every way this product's code may be stored, most likely first. */
export function barcodeForms(code: string): string[] {
  const out: string[] = [];
  const add = (x: string) => { if (x.length >= 6 && !out.includes(x)) out.push(x); };
  const forms = (full: string) => {
    const base = full.replace(/^0+/, '');
    for (const n of [13, 12, 14, 8]) if (base.length <= n) add(base.padStart(n, '0'));
    add(base);
  };
  add(code);
  const long = expandShort(code);
  // An 8-digit code that is only valid once expanded is a short US code, so the expanded one comes first.
  if (long) forms(long);
  if (!long || checks(code)) forms(code);
  if (/^[1-9]\d{13}$/.test(code)) { const inner = code.slice(1, 13); forms(inner + checkDigit(inner)); }
  // USDA lists some US products without the last (check) digit.
  const us = [long, code].find((x) => x && x.replace(/^0+/, '').length <= 12 && x.replace(/^0+/, '').length >= 9 && checks(x));
  if (us) { const eleven = us.replace(/^0+/, '').padStart(12, '0').slice(0, 11); add(eleven); add(eleven.replace(/^0+/, '')); }
  return out;
}

/** The product code in something the camera read, or null (web links, loyalty cards, misreads). */
export function codeFromScan(text: string): string | null {
  const t = text.trim();
  if (validBarcode(t)) return t;
  const inside = /(?:^|\/)01\/(\d{8,14})(?:\D|$)/.exec(t)?.[1] ?? /^(?:\]\w\d)?\(?01\)?(\d{14})/.exec(t)?.[1];
  return inside && validBarcode(inside) ? inside : null;
}

/** Codes a shop prints for its own counter (weighed meat, bakery): no database can know them. */
export const shopOwnCode = (code: string): boolean => /^(2\d{12}|02\d{11}|2\d{11})$/.test(code);

/**
 * Calories and protein as printed. Calories given only in kJ are converted. Many drinks, sweets and oils leave
 * protein off the label; when the calories are fully explained by the carbs and fat, there is none to count.
 * Otherwise a missing value stays missing.
 */
export function labelEnergy(v: { kcal: number | null; kj: number | null; protein: number | null; carbs: number | null; fat: number | null }): { kcal: number | null; protein: number | null } {
  const kcal = v.kcal ?? (v.kj == null ? null : Math.round((v.kj / 4.184) * 10) / 10);
  if (v.protein != null || kcal == null || v.carbs == null || v.fat == null) return { kcal, protein: v.protein };
  return { kcal, protein: kcal - (4 * v.carbs + 9 * v.fat) <= 4 ? 0 : null };
}
