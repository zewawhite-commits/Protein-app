import type { DetailKey } from './nutrients.js';

const n = (v: unknown): number | null => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : null; };
const mg = (v: unknown) => n(Number(v) * 1e3), ug = (v: unknown) => n(Number(v) * 1e6);

/** Detailed nutrients a pack can list. Only the ones it does list are kept, so nothing is stored as "unknown" twice. */
const LABEL: [DetailKey, string, (v: unknown) => number | null][] = [
  ['solubleFiber', 'soluble-fiber', n], ['insolubleFiber', 'insoluble-fiber', n], ['glucose', 'glucose', n], ['fructose', 'fructose', n], ['sucrose', 'sucrose', n], ['lactose', 'lactose', n], ['maltose', 'maltose', n],
  ['ala', 'alpha-linolenic-acid', n], ['epa', 'eicosapentaenoic-acid', n], ['dha', 'docosahexaenoic-acid', n], ['linoleic', 'linoleic-acid', n], ['arachidonic', 'arachidonic-acid', n],
  ['chloride', 'chloride', mg], ['chromium', 'chromium', ug], ['molybdenum', 'molybdenum', ug], ['fluoride', 'fluoride', ug], ['choline', 'choline', mg], ['caffeine', 'caffeine', mg], ['betaCarotene', 'beta-carotene', ug],
];
export const labelDetails = (nu: Record<string, unknown>): Partial<Record<DetailKey, number>> =>
  Object.fromEntries(LABEL.flatMap(([k, tag, unit]) => { const raw = nu[`${tag}_100g`], v = raw === '' || raw == null ? null : unit(raw); return v == null ? [] : [[k, v]]; }));
