/**
 * Big jobs wait their turn. Reading the food list takes a phone up to a second or two; done at once, it kept
 * the screen blank on iPhones. The page is drawn first, then the work is done in short steps between taps.
 */
const pause = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));

/** Waits until the opened screen is really showing (nothing marked data-booting), for at most `max` ms. */
export async function pageShown(max = 1500): Promise<void> {
  if (typeof document === 'undefined' || !document.getElementById?.('root')) return; // tests, workers
  const end = Date.now() + max;
  while (Date.now() < end) {
    const root = document.getElementById('root');
    if (root?.childElementCount && !document.querySelector('[data-booting]')) break;
    await pause(30);
  }
  await pause(30); // one more moment to paint
}

/** Array.map in short steps (about 12 ms each), letting the screen react in between. Same result, same order. */
export async function mapInSteps<T, U>(list: readonly T[], fn: (x: T) => U, step = 12): Promise<U[]> {
  const out: U[] = [];
  if (typeof document === 'undefined') { for (const x of list) out.push(fn(x)); return out; }
  let t = performance.now();
  for (let i = 0; i < list.length; i++) {
    out.push(fn(list[i]));
    if (i % 25 === 24 && performance.now() - t > step) { await pause(); t = performance.now(); }
  }
  return out;
}
