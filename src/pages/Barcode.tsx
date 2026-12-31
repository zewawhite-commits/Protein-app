import { CreateFood } from '@/components/CreateFood';
import { useStore } from '@/store/useStore';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackHeader';
import { Loader2, ScanBarcode } from 'lucide-react';
import { lookupBarcode } from '@/lib/foodSearch';
import { todayKey } from '@/lib/dates';
import type { Food } from '@/lib/types';
import { FoodSheet } from '@/components/FoodSheet';
import { haptic } from '@/components/fx';
import { barcodeForms, shopOwnCode, validBarcode } from '@/lib/barcodes';
import { startScanner } from '@/lib/scanner';

/** Why a barcode gave no food, in plain words, and what helps next. */
interface Miss { code: string; title: string; text: string; retry?: boolean; byName?: boolean }

/**
 * Scan a packaged food's barcode with the camera (or type the number). Nutrition comes from the
 * product's label data: our own copy of Open Food Facts and USDA Branded Foods, plus their live versions
 * (through /api/foods, cached). A pack nobody has listed can be added from its label and is then remembered.
 */
export default function Barcode() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const date = params.get('date') ?? todayKey();
  const back = () => nav(date === todayKey() ? '/' : `/?date=${date}`);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<'starting' | 'on' | 'off'>('starting');
  const [code, setCode] = useState('');
  const [state, setState] = useState<{ busy: boolean; miss?: Miss }>({ busy: false });
  const [food, setFood] = useState<Food | null>(null);
  const [creating, setCreating] = useState(false);
  const busyRef = useRef(false);
  // The camera keeps seeing the same pack: a code that wasn't found isn't looked up again until asked.
  const missedRef = useRef('');
  // The pack still in view must not replace the answer for a number typed since.
  const seenRef = useRef('');

  async function lookup(raw: string, scanned = false) {
    const c = raw.replace(/\D/g, '');
    if (c.length < 8 || busyRef.current || (scanned && (missedRef.current === c || seenRef.current === c))) return;
    if (scanned) seenRef.current = c;
    busyRef.current = true;
    setState({ busy: true });
    const miss = (m: Omit<Miss, 'code'>) => { missedRef.current = c; setState({ busy: false, miss: { code: c, ...m } }); };
    const found = (f: Food) => { missedRef.current = ''; seenRef.current = ''; haptic([10, 30, 10]); setFood(f); setState({ busy: false }); };
    try {
      // Added or scanned before: works offline from this phone.
      const forms = barcodeForms(c);
      const { customFoods, remoteFoods } = useStore.getState();
      const known = customFoods.find((f) => !f.archived && !!f.ref && forms.includes(f.ref)) ?? Object.values(remoteFoods).find((f) => f.source === 'off' && forms.includes(f.ref ?? f.id.slice(4)));
      if (known) return found(known);
      if (!navigator.onLine) return miss({ title: 'You’re offline', text: 'New barcodes need internet. Packs you’ve scanned before still work.', retry: true });
      const r = await lookupBarcode(c);
      if (r.food) return found(r.food);
      if (shopOwnCode(c)) return miss({ title: 'This is the shop’s own barcode', text: 'Shops print these for weighed or fresh food. Search for the food by name instead.', byName: true });
      if (r.known) return miss({ title: r.known, text: 'We know this product, but its nutrition isn’t listed yet. Scan the label on the pack and we’ll use those numbers.' });
      if (r.unsure) return miss({ title: 'We couldn’t check everywhere', text: 'A product database didn’t answer. Try again in a moment.', retry: true });
      miss(validBarcode(c) ? { title: 'We don’t have this one yet', text: 'Scan the nutrition label to add it. Next time, the barcode will find it.' } : { title: 'Check the number', text: `${c} isn’t a complete barcode. A digit may be missing or wrong.`, retry: true });
    } catch {
      miss({ title: 'No connection', text: 'We couldn’t reach the product database.', retry: true });
    } finally {
      busyRef.current = false;
    }
  }

  // The latest found food, read inside the scanner callback (which keeps its first closure).
  const foodRef = useRef(food);
  foodRef.current = food;
  const creatingRef = useRef(creating);
  creatingRef.current = creating;
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    const start = async () => {
      try {
        const end = await startScanner(videoRef.current!, (c) => { if (!foodRef.current && !creatingRef.current) void lookup(c, true); });
        if (cancelled) end();
        else { stop = end; setBlocked(false); setCamera('on'); }
      } catch (e) {
        if (!cancelled) { setBlocked((e as DOMException)?.name === 'NotAllowedError'); setCamera('off'); }
      }
    };
    void start();
    // Phones stop the camera in the background; restart it when the app comes back.
    const onVis = () => {
      if (document.visibilityState === 'hidden') { stop?.(); stop = undefined; }
      else if (!cancelled && !stop) { setCamera('starting'); void start(); }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVis); stop?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-12">
      <header className="pt-safe flex items-center pb-4">
        <BackButton onClick={back} />
      </header>
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Scan a barcode</h1>
      <p className="mt-1 text-[15px] text-silver">Point your camera at the barcode on the pack.</p>
      <Link to={`/snap?mode=label${location.search ? `&${location.search.slice(1)}` : ''}`} className="mt-2 inline-block text-[14px] font-semibold text-accent" data-testid="to-label">No barcode? Scan the nutrition label →</Link>

      <div className="relative mt-5 aspect-[4/3] overflow-hidden rounded-3xl bg-primary">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
        <div className="pointer-events-none absolute inset-x-10 top-1/2 h-24 -translate-y-1/2 rounded-2xl border-[3px] border-white/90" />
        {camera !== 'on' && (
          <div className="absolute inset-0 grid place-items-center text-center text-on-primary">
            {camera === 'starting' ? <Loader2 className="animate-spin" /> : <p className="px-6 text-sm leading-relaxed"><ScanBarcode className="mx-auto mb-2" />{blocked ? 'Camera access is off. Allow it in your browser’s site settings (iPhone: Settings → Safari → Camera; Android: lock icon → Permissions), or type the number below.' : 'Camera not available — type the number below.'}</p>}
          </div>
        )}
        {state.busy && <div className="absolute inset-0 grid place-items-center bg-black/40 text-white"><Loader2 className="animate-spin" /></div>}
      </div>

      <label className="label mt-6" htmlFor="bc">Or type the barcode number</label>
      <div className="flex gap-2">
        <input id="bc" inputMode="numeric" className="field flex-1 text-lg font-semibold tracking-wider" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 14))} placeholder="5012345678900" />
        <button onClick={() => void lookup(code)} disabled={code.length < 8 || state.busy} className="btn-primary !px-5">Find</button>
      </div>
      {state.miss && (
        <div className="card mt-3 p-4" data-testid="barcode-miss" role="status">
          <p className="text-[17px] font-bold">{state.miss.title}</p>
          <p className="mt-1 text-sm text-silver">{state.miss.text}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {state.miss.retry ? <button onClick={() => { missedRef.current = ''; void lookup(state.miss!.code); }} className="btn-primary !h-12 text-sm">Try again</button>
              : state.miss.byName ? <Link to={`/add${location.search}`} className="btn-primary !h-12 text-sm">Search by name</Link>
              : <Link to={`/snap?mode=label&barcode=${state.miss.code}${location.search ? `&${location.search.slice(1)}` : ''}`} className="btn-primary !h-12 text-sm">Scan the label</Link>}
            {state.miss.byName ? <Link to="/snap?mode=describe" className="btn-ghost !h-12 text-sm">Describe it</Link> : <Link to={`/add${location.search}`} className="btn-ghost !h-12 text-sm">Search by name</Link>}
          </div>
          {!state.miss.byName && <button onClick={() => setCreating(true)} className="btn-ghost mt-2 w-full !h-12 text-sm">Type the numbers yourself</button>}
        </div>
      )}

      <FoodSheet food={food} date={date} onClose={() => setFood(null)} onSaved={back} onSwitchFood={setFood} />
      <CreateFood barcode={state.miss?.code} open={creating} onClose={() => setCreating(false)} onSaved={(f) => setFood(f)} />
    </div>
  );
}
