import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { report, REPORT_CATEGORIES, type ReportCategory } from '@/lib/dm';
import { Sheet, cx } from '../ui';
import { toast } from '../fx';

/** Pick a reason and send a report. The person reported isn't told who reported them. */
export function ReportSheet({ open, onClose, target, what = 'this' }: { open: boolean; onClose: () => void; target: Parameters<typeof report>[0]; what?: string }) {
  const [cat, setCat] = useState<ReportCategory | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={`Report ${what}`}>
      <div className="grid gap-2">
        {REPORT_CATEGORIES.map(([v, l]) => <button key={v} onClick={() => setCat(v)} aria-pressed={cat === v} className={cx('chip !h-11 justify-start !px-4', cat === v && 'chip-on')}>{l}</button>)}
      </div>
      <textarea className="field mt-3 !h-24 py-3" maxLength={1000} placeholder="Anything else we should know? (optional)" value={details} onChange={(e) => setDetails(e.target.value)} />
      <button disabled={!cat || busy} onClick={async () => { setBusy(true); try { await report(target, cat!, details); toast('Reported. Thank you — our team will review it.'); setCat(null); setDetails(''); onClose(); } catch (e) { toast((e as Error).message); } finally { setBusy(false); } }} className="btn-primary mt-4 w-full">{busy && <Loader2 size={17} className="animate-spin" />} Send report</button>
      <p className="mt-2 text-center text-[13px] text-dim">Reports are private. If someone is in danger, contact local emergency services.</p>
    </Sheet>
  );
}
