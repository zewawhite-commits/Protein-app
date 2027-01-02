import { aiAllowed } from '@/lib/aiOk';
import { useRef, useState } from 'react';
import { BookOpen, Camera, FileText, Link2, Loader2, TextQuote } from 'lucide-react';
import { docKind, documentText } from '@/lib/docText';
import { aiHeaders } from '@/lib/premium';
import { blobToBase64, resizeImage } from '@/lib/photos';
import { confidentMatch, splitName } from '@/lib/foods';
import type { ImportedRecipe } from '@/lib/recipeImport';
import type { RecipeDef } from '@/lib/types';
import { Segmented, cx } from './ui';
import { haptic } from './fx';

type Mode = 'paste' | 'link' | 'photo' | 'file';
export interface ImportResult { title: string; servings: number; items: RecipeDef['ingredients']; unmatched: string[]; guessed: string[]; missing: string[]; steps: string[]; note: string; /** Every ingredient line as written (for the allergen check). */ lines: string[]; /** Another recipe picked from the same cookbook: replaces what was imported before. */ replace?: boolean }

/**
 * Bring a recipe in from text, a web link or a photo. The AI reads the ingredient list;
 * each line is matched to the food database, and anything unsure is listed to check.
 */
export function RecipeImport({ onImported }: { onImported: (r: ImportResult) => void }) {
  const [mode, setMode] = useState<Mode>('paste');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  // A cookbook (PDF or long text) with several recipes: the others, to pick from, and how to read the file again.
  const [others, setOthers] = useState<string[]>([]);
  const [lastInput, setLastInput] = useState<Record<string, unknown> | null>(null);
  const [docName, setDocName] = useState('');

  async function run(input: Record<string, unknown>) {
    setErr(''); setBusy(true);
    try {
      await aiAllowed();
      const res = await fetch('/api/recipe', { method: 'POST', headers: await aiHeaders(), body: JSON.stringify({ import: input }) });
      const isJson = res.headers.get('content-type')?.includes('json');
      if (!isJson || res.status === 404 || res.status === 501) throw new Error('Recipe import isn’t switched on yet.');
      const data = (await res.json()) as ImportedRecipe & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Couldn’t read that recipe.');
      if (!data.isRecipe || !data.ingredients.length) throw new Error(data.note || 'No ingredients found. Check it’s a recipe with an ingredient list.');
      const items: RecipeDef['ingredients'] = [];
      const unmatched: string[] = [];
      const missing: string[] = [];
      for (const ing of data.ingredients) {
        const food = confidentMatch([...ing.searchQueries, ing.name]);
        // Matched but no amount written: added with 0 g so the person types the real amount.
        if (food) { items.push({ foodId: food.id, name: splitName(food.name).title, grams: ing.grams > 0 ? ing.grams : 0, per100: food.per100 }); if (!(ing.grams > 0)) missing.push(ing.original || ing.name); }
        else unmatched.push(ing.original || ing.name);
      }
      haptic([10, 30, 10]);
      setOthers((data.otherRecipes ?? []).filter((t) => t && t !== data.title));
      setLastInput(input);
      onImported({ title: data.title, servings: data.servings, items, unmatched, guessed: data.ingredients.filter((i) => i.guessed && i.grams > 0).map((i) => i.original || i.name), missing, steps: data.steps ?? [], note: data.note, lines: data.ingredients.map((i) => i.original || i.name), replace: !!input.pick });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function doc(f?: File) {
    if (!f) return;
    setErr(''); setDocName(f.name);
    try {
      const kind = docKind(f);
      if (kind === 'pdf') {
        if (f.size > 3_000_000) throw new Error('That PDF is over 3 MB. Save just the recipe pages as a PDF, or take photos of them.');
        return await run({ pdf: { data: await blobToBase64(f) } });
      }
      const text = await documentText(f);
      if (text.trim().length < 15) throw new Error('Couldn’t find recipe text in that file.');
      await run({ text });
    } catch (e) { setErr((e as Error).message); }
  }

  async function photo(f?: File) {
    if (!f) return;
    const small = await resizeImage(f, 1600);
    await run({ image: { data: await blobToBase64(small), mediaType: 'image/jpeg' } });
  }

  return (
    <div className="card p-4">
      <p className="font-bold">Import a recipe</p>
      <p className="mt-0.5 text-sm text-silver">Wherever your recipe lives: paste it, add a link, snap a page or upload a document. You check every ingredient before saving.</p>
      <div className="mt-3"><Segmented full value={mode} onChange={setMode} options={[{ value: 'paste', label: 'Paste' }, { value: 'link', label: 'Link' }, { value: 'photo', label: 'Photo' }, { value: 'file', label: 'Document' }]} /></div>
      {mode === 'paste' && (
        <>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={15000} placeholder={'Ingredients\n500 g beef\n2 cups rice\n3 tbsp palm oil…'} className="field mt-3 !h-auto resize-none py-3 text-[15px]" aria-label="Recipe text" />
          <button disabled={busy || text.trim().length < 15} onClick={() => run({ text })} className="btn-primary mt-3 w-full">{busy ? <Loader2 size={18} className="animate-spin" /> : <TextQuote size={18} />} Read recipe</button>
        </>
      )}
      {mode === 'link' && (
        <>
          <input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… recipe page" className="field mt-3" aria-label="Recipe link" />
          <button disabled={busy || !/^https:\/\/\S+\.\S+/.test(url.trim())} onClick={() => run({ url: url.trim() })} className="btn-primary mt-3 w-full">{busy ? <Loader2 size={18} className="animate-spin" /> : <Link2 size={18} />} Import from link</button>
        </>
      )}
      {mode === 'photo' && (
        <>
          <button disabled={busy} onClick={() => fileRef.current?.click()} className={cx('btn-primary mt-3 w-full')}>{busy ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />} {busy ? 'Reading…' : 'Take or choose a photo'}</button>
          <input ref={fileRef} type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ''; }} />
          <p className="mt-2 text-[13px] text-silver">Cookbook pages, screenshots and handwritten recipes (JPG, PNG, HEIC).</p>
        </>
      )}
      {mode === 'file' && (
        <>
          <button disabled={busy} onClick={() => docRef.current?.click()} className="btn-primary mt-3 w-full" data-testid="import-doc">{busy ? <Loader2 size={18} className="animate-spin" /> : <FileText size={18} />} {busy ? `Reading ${docName || 'document'}…` : 'Upload a document'}</button>
          <input ref={docRef} type="file" accept=".pdf,.docx,.xlsx,.csv,.txt,.md,application/pdf,text/plain,text/csv" hidden onChange={(e) => { void doc(e.target.files?.[0]); e.target.value = ''; }} data-testid="import-doc-input" />
          <p className="mt-2 text-[13px] text-silver">PDF (also scanned), Word (.docx), Excel (.xlsx), CSV or a text file. A cookbook with several recipes? You choose which one.</p>
        </>
      )}
      {others.length > 0 && lastInput && !busy && (
        <div className="mt-3 rounded-2xl bg-raised p-3" data-testid="import-others">
          <p className="flex items-center gap-1.5 text-[14px] font-semibold"><BookOpen size={15} className="text-accent" /> {others.length} more {others.length === 1 ? 'recipe' : 'recipes'} in this {lastInput.pdf || mode === 'file' ? 'document' : 'text'}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {others.slice(0, 20).map((t) => <button key={t} onClick={() => { haptic(); void run({ ...lastInput, pick: t }); }} className="chip !h-9 text-[13px]">{t}</button>)}
          </div>
        </div>
      )}
      {err && <p className="mt-3 rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{err}</p>}
    </div>
  );
}
