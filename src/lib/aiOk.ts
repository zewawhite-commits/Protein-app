/**
 * Permission before anything personal goes to the outside AI. Asked once, by name, the first time it's needed; kept with the
 * person's settings and switched off again in Settings → Privacy. The App Store requires this, and it's fair to people.
 */
import { useStore } from '@/store/useStore';

/** They said no: nothing was sent. */
export class AiOffError extends Error {
  constructor(what = 'AI is off, so nothing was sent. Try again to turn it on.') { super(what); this.name = 'AiOffError'; }
}

type Answer = (ok: boolean) => void;
let open: ((answer: Answer) => void) | null = null, asking: Promise<boolean> | null = null;
/** The screen that asks (components/AiPermission) says it's ready here. */
export const onAsk = (f: typeof open) => { open = f; return () => { if (open === f) open = null; }; };

/** Goes on only with permission. Several requests at once share one question. */
export async function aiAllowed(no?: string): Promise<void> {
  if (useStore.getState().settings.aiOkAt) return;
  if (!open) throw new AiOffError(no);
  const show = open;
  asking ??= new Promise<boolean>((done) => show(done)).finally(() => { asking = null; });
  if (!(await asking)) throw new AiOffError(no);
  if (!useStore.getState().settings.aiOkAt) useStore.getState().updateSettings({ aiOkAt: Date.now() });
}
