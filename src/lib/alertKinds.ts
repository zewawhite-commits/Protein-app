/** The kinds of account notices someone can switch off, each on its own. Used by the bell and by phone alerts (server). */
export type AlertKind = 'message' | 'like' | 'comment' | 'follow';
export const kindOf = (kind: string): AlertKind | null => (kind === 'message' || kind === 'request' || kind === 'request_accepted' ? 'message' : kind === 'like' ? 'like' : kind === 'comment' || kind === 'reply' ? 'comment' : kind.startsWith('follow') ? 'follow' : null);
/** Is this notice switched off? Anything unknown or unset is on. */
export const isOff = (kind: string, off: unknown): boolean => { const k = kindOf(kind); return !!k && Array.isArray(off) && off.includes(k); };

/** Hours with no phone alerts, on the person's own clock. The notices still wait in the bell. */
export interface QuietHours { from: string; to: string; /** Their time zone, e.g. "Asia/Dubai". */ tz: string }
const mins = (t: unknown): number | null => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(t)); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
/** Is it inside someone's quiet hours now? Runs over midnight too (22:00 to 07:00). Anything unreadable means no. */
export function inQuiet(q: unknown, now = Date.now()): boolean {
  const { from, to, tz } = (q ?? {}) as Partial<QuietHours>, a = mins(from), b = mins(to);
  if (a == null || b == null || a === b || typeof tz !== 'string') return false;
  let at: number | null;
  try { at = mins(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now)); } catch { return false; }
  return at != null && (a < b ? at >= a && at < b : at >= a || at < b);
}
