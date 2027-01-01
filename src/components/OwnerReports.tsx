import { useCallback, useEffect, useState } from 'react';
import { aiHeaders } from '@/lib/premium';
import { Sheet } from './ui';
import { toast } from './fx';

interface Report { id: number; target_type: string; category: string; details: string | null; created_at: string; who: string; words: string; pictures: string[]; gone: boolean }
type Action = 'keep' | 'remove' | 'suspend';
const WHAT: Record<string, string> = { user: 'Account', post: 'Post', image: 'Photo', comment: 'Comment', message: 'Message' };
const WHY: Record<string, string> = { harassment: 'Harassment', spam: 'Spam', inappropriate: 'Inappropriate', fake: 'Fake account', unwanted_messages: 'Unwanted messages', other: 'Something else' };

/** Owner only: what people and the automatic check reported, oldest first, with what to do about each. */
export function OwnerReports() {
  const [list, setList] = useState<Report[] | null>(null), [bad, setBad] = useState(false), [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<Report | null>(null);
  const load = useCallback(async () => {
    setBad(false);
    try { const r = await fetch('/api/stats?reports=1', { headers: await aiHeaders() }); if (!r.ok) throw new Error(); setList((await r.json() as { reports: Report[] }).reports); } catch { setBad(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const act = async (r: Report, action: Action) => {
    setBusy(true);
    try {
      const res = await fetch('/api/stats', { method: 'POST', headers: await aiHeaders(), body: JSON.stringify({ report: { id: r.id, action } }) });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(d.error ?? 'That didn’t save. Try again.');
      toast(action === 'keep' ? 'Kept' : action === 'remove' ? 'Removed' : 'Account suspended'); setSure(null); await load();
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  return (
    <section className="mb-8" aria-label="Reports" data-testid="owner-reports">
      <h2 className="text-[19px] font-bold">Reports{list?.length ? ` (${list.length})` : ''}</h2>
      {bad ? <p className="mt-2 text-silver">Couldn’t load reports. <button onClick={() => void load()} className="font-semibold text-accent">Try again</button></p>
        : !list ? <p className="mt-2 text-silver">Loading…</p>
          : !list.length ? <p className="mt-2 text-silver">Nothing waiting for you.</p>
            : <ul className="mt-2 divide-y divide-line">{list.map((r) => (
              <li key={r.id} className="py-4">
                <p className="font-semibold">{WHAT[r.target_type] ?? 'Item'} by {r.who}</p>
                <p className="text-[15px] text-silver">{WHY[r.category] ?? r.category} · {new Date(r.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</p>
                {r.details && <p className="mt-1 break-words text-[15px]">{r.details}</p>}
                {r.pictures.length > 0 && <details className="mt-2"><summary className="cursor-pointer py-2 font-semibold text-accent">Show {r.pictures.length === 1 ? 'the photo' : `${r.pictures.length} photos`}</summary><div className="flex gap-2 overflow-x-auto no-scrollbar">{r.pictures.map((u) => <img key={u} src={u} alt="Reported" className="h-44 w-44 shrink-0 rounded-2xl object-cover" />)}</div></details>}
                {r.words && <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap break-words border-l-2 border-line pl-3 text-[15px]">{r.words}</p>}
                {r.gone && <p className="mt-1 text-[15px] text-silver">Already deleted.</p>}
                <div className="mt-3 flex gap-5 font-semibold">
                  <button disabled={busy} onClick={() => void act(r, 'keep')} className="h-11 text-accent">{r.gone ? 'Clear' : 'Keep'}</button>
                  {!r.gone && r.target_type !== 'user' && <button disabled={busy} onClick={() => void act(r, 'remove')} className="h-11 text-danger">Remove</button>}
                  <button disabled={busy} onClick={() => setSure(r)} className="h-11 text-danger">Suspend account</button>
                </div>
              </li>))}</ul>}
      <Sheet open={!!sure} onClose={() => setSure(null)} title="Suspend this account?">
        <p>{sure?.who} won’t be able to sign in any more, and what was reported is deleted.</p>
        <button disabled={busy} onClick={() => sure && void act(sure, 'suspend')} className="btn-primary mt-5 w-full !bg-danger">Suspend</button>
        <button onClick={() => setSure(null)} className="btn-ghost mt-2 w-full">Cancel</button>
      </Sheet>
    </section>
  );
}
