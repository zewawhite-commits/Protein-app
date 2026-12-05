/**
 * Optional period tracker. Off by default and never assumed: the person switches it on.
 * The coach only sees it with separate consent. Predictions are simple averages of the
 * person's own logged cycles, labelled as estimates — never used for contraception or diagnosis.
 */
import { addDays } from './dates.js';

export type Flow = 'light' | 'medium' | 'heavy';
export interface Period { start: string; end?: string; flow?: Flow; symptoms?: string[]; note?: string }
export interface CycleSettings { on: boolean; aiConsent?: boolean; periods: Period[]; updatedAt?: number }

export const SYMPTOMS = ['Cramps', 'Tiredness', 'Headache', 'Bloating', 'Cravings', 'Low mood', 'Back pain', 'Acne'];

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 864e5);

/** Average days between period starts, from the person's own history (needs 2+ periods). */
export function avgCycle(periods: Period[]): number | null {
  const starts = [...new Set(periods.map((p) => p.start))].sort();
  const gaps: number[] = [];
  for (let i = 1; i < starts.length; i++) { const g = days(starts[i - 1], starts[i]); if (g >= 15 && g <= 60) gaps.push(g); }
  const recent = gaps.slice(-6);
  return recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : null;
}

/** A period with no end date counts as still going for this many days; after that the app asks when it ended. */
export const ONGOING_MAX_DAYS = 10;

/** The period that is still going (started, no end yet, within ONGOING_MAX_DAYS), if any. */
export function ongoingPeriod(periods: Period[], today: string): { period: Period; day: number } | null {
  const last = [...periods].filter((p) => p.start <= today).sort((a, b) => a.start.localeCompare(b.start)).pop();
  if (!last || last.end) return null;
  const day = days(last.start, today) + 1;
  return day <= ONGOING_MAX_DAYS ? { period: last, day } : null;
}

/** A period left without an end date for too long: the app asks when it ended. */
export function missingEnd(periods: Period[], today: string): Period | null {
  const last = [...periods].filter((p) => p.start <= today).sort((a, b) => a.start.localeCompare(b.start)).pop();
  return last && !last.end && days(last.start, today) + 1 > ONGOING_MAX_DAYS ? last : null;
}

/** Last day shown as a period day: the end date, or today while it is still going. */
export function periodLastDay(p: Period, today: string): string {
  if (p.end) return p.end;
  const cap = addDays(p.start, ONGOING_MAX_DAYS - 1);
  return today < cap ? today : cap;
}

/** Where today falls, from the person's own logs. */
export function cycleStatus(periods: Period[], today: string): { day: number | null; onPeriod: boolean; nextStart: string | null } {
  const sorted = [...periods].sort((a, b) => a.start.localeCompare(b.start));
  const last = [...sorted].reverse().find((p) => p.start <= today);
  if (!last) return { day: null, onPeriod: false, nextStart: null };
  const day = days(last.start, today) + 1;
  // No end date yet means "still going" (ended later with one tap), up to ONGOING_MAX_DAYS.
  const onPeriod = last.end ? today <= last.end : day <= ONGOING_MAX_DAYS;
  const avg = avgCycle(sorted);
  return { day, onPeriod, nextStart: avg ? addDays(last.start, avg) : null };
}

/** For the coach — only when the person agreed to share it. */
export function cycleForCoach(c: CycleSettings | undefined, today: string): string[] {
  if (!c?.on || !c.aiConsent || !c.periods.length) return [];
  const s = cycleStatus(c.periods, today);
  const last = [...c.periods].sort((a, b) => a.start.localeCompare(b.start)).pop()!;
  const out = [`Cycle (shared with consent, estimate only): ${s.onPeriod ? 'on their period now' : s.day ? `day ${s.day} of their cycle` : 'no recent period logged'}${last.flow === 'heavy' ? '; last period was heavy' : ''}${last.symptoms?.length ? `; symptoms: ${last.symptoms.join(', ')}` : ''}.`];
  out.push('Cycle: be kind about cravings and lower energy; iron-rich food helps after heavy periods. Never diagnose; anything unusual goes to their doctor.');
  return out;
}
