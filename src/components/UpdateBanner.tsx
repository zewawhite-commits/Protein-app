import { NATIVE } from '@/lib/web';
import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { haptic, toast } from '@/components/fx';

type Updater = { apply: () => void; check: () => Promise<'new' | 'latest' | 'failed'> };
const updater = () => (window as unknown as { nutiviliUpdate?: Updater }).nutiviliUpdate;

/** "A new version is ready" — shown when an update downloads while the app is open. One tap switches to it. */
export function UpdateBanner() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const on = () => setReady(true);
    window.addEventListener('nutivili-update', on);
    return () => window.removeEventListener('nutivili-update', on);
  }, []);
  if (!ready) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[60] mx-auto max-w-lg px-4 pt-[max(env(safe-area-inset-top),0.75rem)]" data-testid="update-banner">
      <div className="flex items-center gap-3 rounded-3xl bg-surface p-2.5 pl-4" style={{ boxShadow: 'var(--shadow)' }}>
        <RefreshCw size={18} className="shrink-0 text-accent" />
        <p className="min-w-0 flex-1 text-[14px] font-semibold">A new version of Nutivili is ready</p>
        <button onClick={() => { haptic(); updater()?.apply(); }} className="btn-primary !h-10 !px-4 text-[14px]">Update</button>
        <button onClick={() => setReady(false)} className="grid h-9 w-9 place-items-center rounded-full text-silver" aria-label="Later"><X size={16} /></button>
      </div>
    </div>
  );
}

/** Version line under Profile with a manual "Check for updates". */
export function VersionLine() {
  const [busy, setBusy] = useState(false);
  return (
    <div className="pt-3 text-center" data-testid="version-line">
      <p className="text-[13px] font-medium text-dim">Nutivili AI {__APP_VERSION__} · build {__BUILD_ID__}</p>
      {!NATIVE && <button
        disabled={busy}
        onClick={async () => {
          haptic(); setBusy(true);
          const found = await (updater()?.check() ?? Promise.resolve('failed' as const));
          setBusy(false);
          if (found === 'new') { toast('Updating to the latest version…'); updater()?.apply(); }
          else toast(found === 'latest' ? 'You have the latest version' : 'Couldn’t get the update. Check your connection and try again.');
        }}
        className="hit mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent disabled:opacity-50"
        data-testid="check-updates"
      >
        <RefreshCw size={13} className={busy ? 'animate-spin' : ''} /> {busy ? 'Getting the newest version…' : 'Check for updates'}
      </button>}
    </div>
  );
}
