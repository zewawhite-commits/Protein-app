import { useEffect, useState } from 'react';
import { searchExternal } from './foodSearch';
import { useOnline } from './online';
import type { Food } from './types';

/** Written in letters other than ours: Japanese, Arabic, Russian… One or two of them can be a whole word. */
const otherAlphabet = (q: string) => /[\u0370-\u1dff\u3005-\ud7ff\uf900-\ufaff]/.test(q);
export const tooShort = (q: string) => q.trim().length < (otherAlphabet(q) ? 2 : 3);

/** True when some food's name contains every word typed (so it's really there, not just a near-spelling). */
export function closeMatch(query: string, names: string[]): boolean {
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ');
  const words = norm(query).split(/\s+/).filter((w) => w.length > 2 && !['and', 'with', 'the'].includes(w));
  if (!words.length) return !otherAlphabet(query);
  return names.some((n) => { const t = norm(n); return words.every((w) => t.includes(w.replace(/s$/, ''))); });
}

/** Products whose own name also turns up in dishes: "nutella" means the jar, before Nutella toast. */
const PRODUCT_NAME = /^(nutella|fan ?(ice|yogo)|alyonka|salo|gansito|oreos?|pringles|doritos|cheetos|lay'?s|kit ?kats?|snickers|twix|bounty|toblerone|ferrero( rocher)?|kinder( bueno)?|milka|cadbury|lindt|skittles|haribo|m&m'?s|cheerios|weetabix|philadelphia|babybel|maggi|biscoff|lotus biscoff|quorn|huel|ritz|tuc|magnum|chobani|activia|yakult|coca[- ]?cola|coke|pepsi( max)?|fanta|sprite|red bull|monster( energy)?|dr\.? ?pepper|takis|up ?(&|and|n) ?go|choco ?pies?|tango|ting|laughing cow|indomie|skyr|ajvar|brunost|labneh|merguez( sausages?)?|horlicks|ovaltine|cr[eè]me br[uû]l[eé]e)$/i;
export const isProductName = (query: string): boolean => PRODUCT_NAME.test(query.trim().replace(/’/g, "'"));

export interface MoreFoods { foods: Food[]; loading: boolean; error: boolean; offline: boolean; hasMore: boolean; more: () => void; retry: () => void; /** Nothing matched every word; these are for these words. */ near?: string }

/**
 * The foods beyond the ones on the phone, for whatever is typed: our full database, and other approved
 * sources when it has few answers (api/_lib/foodSearch.ts). It looks by itself, a moment after typing stops.
 */
export function useMoreFoods(query: string, packaged = false): MoreFoods {
  const q = query.trim();
  const online = useOnline();
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<{ q: string; foods: Food[]; page: number; hasMore: boolean; error?: boolean; loading: boolean; near?: string } | null>(null);
  const active = online && !tooShort(q);
  const id = `${q}|${packaged}`;

  useEffect(() => {
    if (!active) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchExternal(q, 1, ctrl.signal, packaged)
        .then((r) => setState({ q: id, foods: r.foods, page: 1, hasMore: r.hasMore, loading: false, near: r.near }))
        .catch((e: Error) => { if (e.name === 'AbortError') return; console.warn('food search failed', e); setState({ q: id, foods: [], page: 1, hasMore: false, loading: false, error: true }); });
    }, 450);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, id, active, packaged, tries]);

  // Answers for the words before these are never shown as if they were for these.
  const now = state?.q === id ? state : null;
  async function more() {
    if (!now || now.loading) return;
    const page = now.page + 1;
    setState({ ...now, loading: true });
    try {
      const r = await searchExternal(q, page, undefined, packaged);
      const have = new Set(now.foods.map((f) => f.id));
      setState((s) => (s?.q === id ? { ...now, foods: [...now.foods, ...r.foods.filter((f) => !have.has(f.id))], page, hasMore: r.hasMore, loading: false } : s));
    } catch { setState((s) => (s?.q === id ? { ...now, loading: false, hasMore: false } : s)); }
  }
  return { foods: now?.foods ?? [], loading: active && (!now || now.loading), near: now?.near, error: !!now?.error, offline: !online && !tooShort(q), hasMore: !!now?.hasMore, more: () => void more(), retry: () => { setState(null); setTries((n) => n + 1); } };
}
