/**
 * The photo of a product's own pack, by barcode, for product rows. Pack photos are taken by Open Food Facts
 * contributors (CC BY-SA). Each phone asks only for the rows it shows, a few at a time, and remembers the
 * answer, which keeps well inside Open Food Facts' limit of 100 product reads a minute.
 */
import { useEffect, useState } from 'react';
import { barcodeForms, validBarcode } from './barcodes';
import type { Food } from './types';

const KEY = 'nutivili-pack-photos';
const KEEP = 600, AGAIN = 30 * 864e5, AT_ONCE = 4, PER_MINUTE = 60;
const IMAGES = 'https://images.openfoodfacts.org/images/products/';
/** barcode → the photo's address after IMAGES ('' = there is none), and when it was asked. */
type Known = Record<string, [string, number]>;

let known: Known | null = null;
const load = (): Known => { if (!known) { try { known = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Known; } catch { known = {}; } } return known; };
const store = () => {
  const rows = Object.entries(load()).sort((a, b) => b[1][1] - a[1][1]).slice(0, KEEP);
  known = Object.fromEntries(rows);
  try { localStorage.setItem(KEY, JSON.stringify(known)); } catch { /* full or private: kept for this visit */ }
};

const waiting = new Map<string, Set<() => void>>();
let running = 0, paused = 0;
let sent: number[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

async function ask(code: string) {
  const c = barcodeForms(code).find((x) => x.length === 13) ?? code;
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=image_front_small_url`);
  if (r.status !== 404 && !r.ok) throw new Error(String(r.status));
  const url = r.ok ? ((await r.json()) as { product?: { image_front_small_url?: string } }).product?.image_front_small_url ?? '' : '';
  load()[code] = [url.startsWith(IMAGES) ? url.slice(IMAGES.length) : '', Date.now()];
  store();
}

function next() {
  const now = Date.now();
  sent = sent.filter((t) => now - t < 60_000);
  if (now < paused || sent.length >= PER_MINUTE) { clearTimeout(timer); timer = setTimeout(next, 5000); return; }
  while (running < AT_ONCE && sent.length < PER_MINUTE) {
    const code = [...waiting.keys()].find((c) => !busy.has(c));
    if (!code) return;
    busy.add(code); running++; sent.push(now);
    ask(code).catch(() => { paused = Date.now() + 30_000; }).finally(() => {
      running--; busy.delete(code);
      const tell = waiting.get(code); waiting.delete(code); tell?.forEach((f) => f());
      next();
    });
  }
}
const busy = new Set<string>();

/** The barcode to look a pack photo up by, for packaged products only. */
export const packCode = (f?: Pick<Food, 'source' | 'ref'> | null): string | undefined => (f && (f.source === 'off' || f.source === 'usda-branded') && f.ref && validBarcode(f.ref) ? f.ref : undefined);

export function usePackPhoto(code: string | undefined): string | undefined {
  const [, tick] = useState(0);
  const hit = code ? load()[code] : undefined;
  const fresh = !!hit && Date.now() - hit[1] < AGAIN;
  useEffect(() => {
    if (!code || fresh || !navigator.onLine) return;
    const f = () => tick((n) => n + 1);
    const set = waiting.get(code) ?? new Set();
    set.add(f); waiting.set(code, set); next();
    // Scrolled away or typed something else before its turn: don't ask at all.
    return () => { set.delete(f); if (!set.size && !busy.has(code)) waiting.delete(code); };
  }, [code, fresh]);
  return hit?.[0] ? IMAGES + hit[0] : undefined;
}
