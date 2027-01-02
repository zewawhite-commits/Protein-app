import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Search } from 'lucide-react';
import { haptic, toast } from '@/components/fx';
import { fmt } from '@/components/ui';
import { SignInButtons } from '@/components/SignIn';
import { PremiumRequiredError, SignInRequiredError, searchWebFood } from '@/lib/recognize-client';
import { isAlcoholic } from '@/lib/alcohol';
import { requireOnline } from '@/lib/online';
import type { WebFood } from '@/lib/webFood';
import type { Food } from '@/lib/types';
import { useStore } from '@/store/useStore';

/**
 * For a food none of the sources list: looks further, shows the numbers, and saves it (to My foods) only when the
 * person says it's theirs. It reads like any other result; like every food, its source is in its details.
 */
export function WebLookup({ query, onUse, main }: { query: string; onUse: (f: Food) => void; /** Nothing else was found, so this is the best next step. */ main?: boolean }) {
  const country = useStore((s) => s.profile?.country);
  const save = useStore((s) => s.upsertCustomFood);
  const [state, setState] = useState<{ q: string; busy?: boolean; food?: WebFood | null; error?: string; link?: [string, string]; signIn?: boolean } | null>(null);
  const q = query.trim(), now = state?.q === q ? state : null;
  if (q.length < 3 || isAlcoholic(q)) return null;

  async function look() {
    haptic();
    setState({ q, busy: true });
    try {
      requireOnline();
      setState({ q, food: await searchWebFood(q, country) });
    } catch (e) {
      setState({ q, error: (e as Error).message, ...(e instanceof SignInRequiredError ? { signIn: true } : e instanceof PremiumRequiredError ? { link: ['/premium', 'See Plus'] } : {}) });
    }
  }
  function use(f: WebFood) {
    haptic();
    const food = save({
      name: f.brand && !f.name.toLowerCase().includes(f.brand.toLowerCase()) ? `${f.name}, ${f.brand}` : f.name, category: 'My foods', state: 'na', per100: f.per100,
      portions: f.serving ? [f.serving] : [], sourceNote: `Source: ${f.source.url.replace(/^https?:\/\/(www\.)?/, '').split(/[?#]/)[0]}`,
    });
    toast('Saved to My foods');
    onUse(food);
  }

  if (now?.food) {
    const f = now.food, g = f.serving?.grams ?? 100, at = (v: number | null) => (v == null ? '–' : fmt((v * g) / 100, (v * g) / 100 < 10 ? 1 : 0));
    return (
      <div className="rounded-3xl bg-raised p-4 animate-fade-up" data-testid="web-food">
        <p className="text-[16px] font-bold leading-snug">{f.name}</p>
        <p className="text-[13px] text-silver">{[f.brand, f.serving ? `${f.serving.label}, ${fmt(g, g % 1 ? 1 : 0)} g` : 'per 100 g'].filter(Boolean).join(' · ')}</p>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          {([['kcal', at(f.per100.kcal)], ['Protein', `${at(f.per100.protein)} g`], ['Carbs', `${at(f.per100.carbs)} g`], ['Fat', `${at(f.per100.fat)} g`]] as const).map(([l, v]) => <div key={l}><p className="num text-[17px] font-extrabold">{v}</p><p className="text-[12px] text-silver">{l}</p></div>)}
        </div>
        <p className="mt-3 text-[13px] leading-snug text-silver">{f.check ? 'The calories don’t quite fit the protein, carbs and fat. Check them against the pack.' : 'Make sure it matches your pack.'}</p>
        <button onClick={() => use(f)} className="btn-primary mt-3 w-full !h-12 text-sm">Use this</button>
      </div>
    );
  }
  return (
    <>
      <button onClick={() => void look()} disabled={now?.busy} className={`${main ? 'btn-primary' : 'btn-ghost'} w-full !h-12 text-sm`} data-testid="search-web">
        {now?.busy ? <><Loader2 size={17} className="animate-spin" /> Searching…</> : <><Search size={17} className="shrink-0" /> <span className="truncate">Search all foods for “{q}”</span></>}
      </button>
      {now && now.food === null && <p className="mt-2 text-center text-[13px] text-silver" role="status">We couldn’t find reliable numbers for it. Scan its label or enter it yourself.</p>}
      {now?.error && <p className="mt-2 text-center text-[13px] text-silver" role="alert">{now.error}{now.link && <> <Link to={now.link[0]} className="font-semibold text-accent">{now.link[1]}</Link></>}</p>}
      {now?.signIn && <div className="mt-2"><SignInButtons /></div>}
    </>
  );
}
