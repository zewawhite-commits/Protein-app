/** The kinds of account notices someone can switch off, each on its own. Used by the bell and by phone alerts (server). */
export type AlertKind = 'message' | 'like' | 'comment' | 'follow';
export const kindOf = (kind: string): AlertKind | null => (kind === 'message' || kind === 'request' || kind === 'request_accepted' ? 'message' : kind === 'like' ? 'like' : kind === 'comment' || kind === 'reply' ? 'comment' : kind.startsWith('follow') ? 'follow' : null);
/** Is this notice switched off? Anything unknown or unset is on. */
export const isOff = (kind: string, off: unknown): boolean => { const k = kindOf(kind); return !!k && Array.isArray(off) && off.includes(k); };
