import { confirmSaved } from './account';
import { toast } from '@/components/fx';

/**
 * Say where something was saved, and only once it's true: "saved" for an account means the server
 * has confirmed it. Offers to open it from there.
 */
export async function sayWhereSaved(what: string, place: string, open?: () => void): Promise<'account' | 'phone' | 'guest'> {
  const slow = setTimeout(() => toast('Saving…', { ms: 2500 }), 500);
  const where = await confirmSaved();
  clearTimeout(slow);
  const text = where === 'account' ? `${what} saved in ${place}` : where === 'guest' ? `${what} saved on this phone, in ${place}`
    : `${what} is kept on this phone. It goes to your account when the connection is back.`;
  toast(text, { ms: 6000, ...(open && { action: { label: 'Open', run: open } }) });
  return where;
}

/** Point the address at the plan on screen, so a refresh opens it again. */
export const here = (view: string, id?: string) => window.history.replaceState(window.history.state, '', `/coach?view=${view}${id ? `&open=${id}` : ''}`);
