/**
 * Nutivili has no alcohol, so dishes don't need to say so: "Coq au vin, alcohol-free" is shown as "Coq au vin".
 * The ingredients (in the dish's details) already show none. Changes names only, never numbers or ids.
 * The recipe scripts and recipe-ids.json keep the full names (ids hang on them).
 * Run with --write after rebuilding the food files; a second run changes nothing.
 */
import { readFileSync, writeFileSync } from 'node:fs';
export const plainName = (s) => s
  .replace(/caipirinha-style limeade/gi, 'Brazilian limeade').replace(/rum-free |beer-free /g, '')
  .replace(/ ?\((alcohol-free|no alcohol)\)/g, '').replace(/,? (alcohol-free|sin alcohol|no alcohol|no marsala|no kirsch|no rum|without rum)\b/g, '')
  .replace(/^Horiatiki \(/, 'Greek salad (horiatiki, ').replace(/^Horiatiki$/, 'Greek salad')
  .replace(/ ,/g, ',').replace(/ {2,}/g, ' ').trim();
if (import.meta.url === `file://${process.argv[1]}`) {
const write = process.argv.includes('--write'), renamed = new Map();
for (const p of ['public/data/foods.json', 'public/data/foods-more.json']) {
  const text = readFileSync(p, 'utf8'), d = JSON.parse(text);
  for (const r of d.foods) {
    if (r[10] !== 'r') continue;
    // The note names the dish it came from ("…(Carbonnade served with bread), per 460 g cooked: …"); the ingredients after it stay as they are.
    if (r[12]) { const at = r[12].indexOf(', per '); if (at > 0) r[12] = plainName(r[12].slice(0, at)) + r[12].slice(at); }
    const now = plainName(r[1]);
    if (now !== r[1]) { renamed.set(r[1], now); renamed.set(r[1].replace(/ \(.*\)$/, ''), now.replace(/ \(.*\)$/, '')); r[1] = now; }
  }
  if (write) writeFileSync(p, JSON.stringify(d) + (text.endsWith('\n') ? '\n' : ''));
}
// The lists that point at dishes by name follow.
for (const p of ['src/data/countryDishes.ts', 'src/data/photoQueries.ts', 'src/data/foodPhotos.ts']) {
  let t = readFileSync(p, 'utf8'); const before = t;
  for (const [a, b] of renamed) for (const q of ['"', "'"]) t = t.split(q + a + q).join(q + b + q);
  if (write && t !== before) writeFileSync(p, t);
  console.log(p, t === before ? 'same' : 'updated');
}
for (const [a, b] of renamed) if (a.includes('(')) console.log(a, '→', b);
}
