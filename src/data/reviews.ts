/**
 * Reviews shown on the website. ONLY real people who really used Nutivili, in their own words,
 * who said yes to being quoted. Never write or edit a review yourself: invented reviews are
 * illegal in the US (FTC rule on fake reviews) and the UK (DMCC Act), with large fines.
 *
 * To add one: copy their words exactly, use the name they agreed to (first name + initial is fine),
 * and the date they sent it. The section stays hidden on the website until there is at least one.
 */
export interface Review {
  /** As they agreed to be named, e.g. "Emma R." */
  name: string;
  /** Optional, e.g. "Manchester, UK" or "Uses Nutivili for 3 months" */
  about?: string;
  /** Only if they gave a star rating themselves (1–5). */
  stars?: 1 | 2 | 3 | 4 | 5;
  /** Their exact words. */
  text: string;
  /** When they sent it, YYYY-MM-DD. */
  date: string;
  /** Must be true: they said yes to being quoted on the website. */
  agreedToBeQuoted: true;
}

export const REVIEWS: Review[] = [];
