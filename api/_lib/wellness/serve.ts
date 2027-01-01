import { admin } from '../accounts.js';
import { missing, tidy } from './check.js';
import { editable, GUIDES, indexOf, readable, type Guide } from './index.js';

/** The library as it is right now: the built-in guides, with the owner's published edits and new articles over them. */
interface Row { id: string; draft: Guide | null; live: Guide | null; hidden: boolean; updated_at: string }
const KEEP = 30_000;
let kept: { at: number; rows: Map<string, Row> } | null = null;
export const forget = () => { kept = null; };

// The table isn't there until the owner has run supabase/wellness.sql: then the built-in guides are the whole library.
const noTable = (e: { code?: string }) => e.code === 'PGRST205' || e.code === '42P01';
export class Unavailable extends Error {}
async function rows(fresh = false): Promise<Map<string, Row>> {
  if (!fresh && kept && Date.now() - kept.at < KEEP) return kept.rows;
  const db = admin(), got = new Map<string, Row>();
  if (!db) return got;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('wellness_articles').select('id, draft, live, hidden, updated_at').order('id').range(from, from + 999);
    // Never guess: an article that was taken down must not come back because the database was slow to answer.
    if (error && !noTable(error)) { if (!fresh && kept) return kept.rows; throw new Unavailable(error.message); }
    for (const r of (data ?? []) as Row[]) got.set(r.id, r);
    if ((data?.length ?? 0) < 1000) break;
  }
  kept = { at: Date.now(), rows: got };
  return got;
}
const BUILT = new Map(GUIDES.map((g) => [g.id, g]));
const showing = (id: string, all: Map<string, Row>) => { const r = all.get(id); return r?.hidden ? null : r?.live ?? BUILT.get(id) ?? null; };
const ids = (all: Map<string, Row>) => new Set([...BUILT.keys(), ...all.keys()].filter((id) => showing(id, all)));

/** One guide for a member. Drafts and hidden guides are "not here", the same as ones that never existed. */
export async function open(id: string) {
  const all = await rows(), g = showing(id, all);
  if (!g) return null;
  const there = ids(all);
  return { ...readable(g), next: g.next.filter((n) => there.has(n)) };
}
/** What changed since the app was built: names only. */
export async function changes() {
  const all = await rows();
  return { hidden: [...all.values()].filter((r) => r.hidden).map((r) => r.id), items: [...all.values()].filter((r) => r.live && !r.hidden).map((r) => indexOf(r.live!)) };
}

/* ---- For the owner ---- */
export async function manageList() {
  const all = await rows(true);
  return [...new Set([...BUILT.keys(), ...all.keys()])].map((id) => {
    const r = all.get(id), g = r?.draft ?? r?.live ?? BUILT.get(id)!;
    return { id, title: g.title, cat: g.cat, sub: g.sub, kind: g.kind, checked: editable(g).checked, status: r?.hidden ? 'hidden' : r?.live || BUILT.has(id) ? 'published' : 'draft', draft: !!r?.draft, edited: !!r?.live, builtIn: BUILT.has(id) };
  });
}
export async function manageOne(id: string) {
  const all = await rows(true), r = all.get(id), g = r?.draft ?? r?.live ?? BUILT.get(id);
  return g ? { guide: editable(g), draft: !!r?.draft, hidden: !!r?.hidden, edited: !!r?.live, builtIn: BUILT.has(id), published: !!showing(id, all) } : null;
}
type Done = { ok: true } | { error: string; problems?: string[] };
export async function change(what: unknown, body: { id?: unknown; guide?: unknown }, by: string): Promise<Done> {
  const db = admin(); if (!db) return { error: 'Accounts aren’t set up.' };
  const all = await rows(true), id = typeof body.id === 'string' ? body.id : '', r = all.get(id);
  const put = async (row: Partial<Row> & { id: string }): Promise<Done> => {
    const { error } = await db.from('wellness_articles').upsert({ draft: null, live: null, hidden: false, ...all.get(row.id), ...row, updated_at: new Date().toISOString(), updated_by: by });
    forget();
    return error ? { error: noTable(error) ? 'The library’s table isn’t set up yet.' : 'That didn’t save. Try again.' } : { ok: true };
  };
  if (what === 'save' || what === 'publish') {
    const g = tidy(body.guide); if (!g) return { error: 'The address can only use small letters, numbers and dashes.' };
    if (what === 'save') return put({ id: g.id, draft: g });
    const problems = missing(g, ids(all), new Date(Date.now() + 14 * 36e5).toISOString().slice(0, 10));
    return problems.length ? { error: 'Not ready to publish yet.', problems } : put({ id: g.id, draft: null, live: g, hidden: false });
  }
  if (!r && !BUILT.has(id)) return { error: 'That guide isn’t here any more.' };
  if (what === 'unpublish') return put({ id, hidden: true });
  if (what === 'republish') return r?.live || BUILT.has(id) ? put({ id, hidden: false }) : { error: 'Publish it from the editor first.' };
  if (what === 'discard') return put({ id, draft: null });
  return { error: 'Unknown change.' };
}
