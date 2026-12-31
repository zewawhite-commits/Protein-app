import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import { FileUp } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { importKey, readImport, type CsvImport, type DateOrder } from '@/lib/importCsv';
import type { LogEntry } from '@/lib/types';
import { Segmented, Sheet, fmt } from './ui';
import { haptic, toast } from './fx';

type RowFn = (p: { icon: ReactNode; label: string; chevron?: boolean; children?: ReactNode }) => ReactElement;

/**
 * Settings → Your data → Import from another app. Reads a CSV export (MyFitnessPal, Cronometer, Lose It!…),
 * shows what it found, and adds each row as a diary entry with exactly the file's numbers.
 */
export function ImportHistoryRow({ Row }: { Row: RowFn }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [order, setOrder] = useState<DateOrder>('mdy');
  const fileRef = useRef<HTMLInputElement>(null);
  const read: CsvImport | null = text == null ? null : readImport(text, order);
  const existing = useStore((s) => s.entries);
  const known = new Set(existing.map((e) => e.food.ref).filter(Boolean));
  const fresh = read ? read.rows.filter((r) => !known.has(importKey(r))) : [];
  const fmtDay = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  const pick = async (f?: File) => {
    if (!f) return;
    if (f.size > 15_000_000) { toast('That file is too big (over 15 MB).'); return; }
    setFileName(f.name);
    setText(await f.text());
  };
  const close = () => { setOpen(false); setText(null); setFileName(''); };

  const go = () => {
    if (!fresh.length) return;
    haptic(15);
    const now = Date.now();
    const added: LogEntry[] = fresh.map((r) => ({
      id: crypto.randomUUID(),
      date: r.date,
      loggedAt: now,
      updatedAt: now,
      meal: r.meal,
      foodId: `import:${importKey(r)}`,
      // Stored as one 100 g "portion" holding exactly the file's numbers, like a manual entry.
      food: {
        name: r.name, state: 'na', source: 'custom', ref: importKey(r),
        sourceNote: `Imported from ${fileName || 'another app'} (numbers from your file)`,
        per100: { kcal: r.kcal, protein: r.protein ?? 0, carbs: r.carbs, fat: r.fat, fiber: r.fiber, sugar: r.sugar, sodium: r.sodium },
      },
      grams: 100,
      ...(r.protein == null ? { note: 'Protein not in the imported file' } : {}),
    }));
    useStore.setState((s) => ({ entries: [...s.entries, ...added] }));
    toast(`Imported ${added.length} entr${added.length === 1 ? 'y' : 'ies'}`);
    close();
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="w-full" data-testid="import-history"><Row icon={<FileUp size={18} />} label="Import from another app" chevron /></button>
      <Sheet open={open} onClose={close} title="Import your food history">
        <p className="text-[14px] leading-relaxed text-silver">Export your diary as a CSV file from MyFitnessPal, Cronometer, Lose It! or a similar app, then choose it here. Each row is added to your Diary with exactly the numbers in the file.</p>
        <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} data-testid="import-file" />
        <button onClick={() => fileRef.current?.click()} className="btn-ghost mt-4 w-full">{fileName ? `Choose a different file` : 'Choose a CSV file'}</button>
        {read && (
          <div className="mt-4 rounded-2xl bg-raised p-4 text-[14px]" data-testid="import-preview">
            <p className="font-semibold">{fileName}</p>
            {read.rows.length === 0 ? (
              <p className="mt-1 text-silver">No food rows found. The file needs a Date column and a Calories or Protein column.</p>
            ) : (
              <>
                <p className="mt-1">{fmt(read.rows.length)} entries, {read.from && read.to ? `${fmtDay(read.from)} – ${fmtDay(read.to)}` : ''}</p>
                <p className="mt-1 text-silver">Columns found: {read.found.join(', ')}</p>
                {read.skipped > 0 && <p className="mt-1 text-silver">{fmt(read.skipped)} row{read.skipped === 1 ? '' : 's'} without a date or numbers will be skipped.</p>}
                {fresh.length < read.rows.length && <p className="mt-1 text-silver">{fmt(read.rows.length - fresh.length)} already imported, so they won’t be added again.</p>}
                {read.ambiguousDates && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-silver">Dates like 03/04 in this file are:</p>
                    <Segmented full value={order} onChange={(v) => setOrder(v)} options={[{ value: 'mdy', label: 'Month / day' }, { value: 'dmy', label: 'Day / month' }]} />
                  </div>
                )}
              </>
            )}
          </div>
        )}
        <button onClick={go} disabled={!fresh.length} className="btn-primary mt-4 w-full" data-testid="import-go">{fresh.length ? `Import ${fmt(fresh.length)} entr${fresh.length === 1 ? 'y' : 'ies'}` : 'Import'}</button>
        <p className="mt-2 text-center text-[13px] text-dim">Your file stays on this device. Nothing is looked up or guessed.</p>
      </Sheet>
    </>
  );
}
