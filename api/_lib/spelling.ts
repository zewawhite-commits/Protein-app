/**
 * Spelling correction for food searches: "chiken brest" → "chicken breast".
 *
 * Comparing a misspelled search with all 3.6 million names takes the database several seconds, so each
 * unknown word is matched here against the words used in food names and brands (foodWords.ts, made by
 * scripts/build-food-words.mjs) and the search runs again with the corrected words.
 */
import { FOOD_WORDS } from './foodWords.js';

/** Words in order of how common they are: the position doubles as the rank. */
const RANK = new Map(FOOD_WORDS.split(' ').map((w, i) => [w, i]));

/** Edits between two words, counting two swapped letters as one. Stops early above `cap`. */
export function typoDistance(a: string, b: string, cap: number): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      row.push(d);
      if (d < best) best = d;
    }
    if (best > cap) return cap + 1;
    before = prev;
    prev = row;
  }
  return prev[b.length];
}

/** The closest known word, or the word itself when it is known, too short or not close to anything. */
export function correctWord(word: string): string {
  if (word.length < 4 || !/^[a-z]+$/.test(word) || RANK.has(word)) return word;
  // Plurals of known words are fine, except "potatos" for "potatoes".
  if (word.endsWith('s') && RANK.has(word.slice(0, -1)) && !RANK.has(`${word.slice(0, -1)}es`)) return word;
  const cap = word.length >= 7 ? 2 : 1;
  let best = word;
  let bestScore = Infinity;
  for (const [w, rank] of RANK) {
    if (Math.abs(w.length - word.length) > cap) continue;
    const d = typoDistance(word, w, cap);
    if (d > cap) continue;
    // Fewest edits first; then the same first letter (rarely mistyped), then the more common word.
    const score = d * 10 + (w[0] === word[0] ? 0 : 6) + (rank / RANK.size) * 5;
    if (score < bestScore) { bestScore = score; best = w; }
  }
  return best;
}

/** The corrected search, or null when there is nothing to correct. Takes text cleaned by searchKey. */
export function correctSearch(key: string): string | null {
  const fixed = key.split(' ').map(correctWord).join(' ');
  return fixed === key ? null : fixed;
}
