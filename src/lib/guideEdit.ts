import { aiHeaders } from './premium';
import { forgetGuides, refreshLibrary, type Basis, type Cat, type GuideInfo, type GuideKind, type GuideText, type When } from './wellness';

/** The owner's side of the Wellness Library: what's typed in the editor, and the guide it becomes. */
export interface FullGuide extends Omit<GuideInfo, 'min'> { body: GuideText['body']; steps?: [string, string][]; safety: string[]; help?: string; image?: string; checked?: string; src: [string, string][]; next: string[] }
export interface ManageRow { id: string; title: string; cat: Cat; sub: string; kind: GuideKind; checked: string; status: 'published' | 'hidden' | 'draft'; draft: boolean; edited: boolean; builtIn: boolean }
export interface ManageOne { guide: FullGuide; draft: boolean; hidden: boolean; edited: boolean; builtIn: boolean; published: boolean }

/** Every field as the text in its box. */
export interface Form { id: string; title: string; sum: string; cat: Cat; sub: string; kind: GuideKind; easy: boolean; when: When; tags: string; sections: { h: string; b: Basis; t: string }[]; steps: string; safety: string; help: string; src: string; next: string; image: string; checked: string; nutrients?: string[] }
export const blank = (): Form => ({ id: '', title: '', sum: '', cat: 'hair', sub: '', kind: 'guide', easy: false, when: 'any', tags: '', sections: [{ h: '', b: 'general', t: '' }], steps: '', safety: '', help: '', src: '', next: '', image: '', checked: '' });
export const slug = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
const rows = (t: string) => t.split('\n').map((l) => l.trim()).filter(Boolean);
const cut = (l: string): [string, string] => { const i = l.indexOf('|'); return i < 0 ? [l, ''] : [l.slice(0, i).trim(), l.slice(i + 1).trim()]; };

export const toForm = (g: FullGuide): Form => ({
  id: g.id, title: g.title, sum: g.sum, cat: g.cat, sub: g.sub, kind: g.kind, easy: !!g.easy, when: g.when ?? 'any', tags: g.tags.join(', '),
  sections: g.body.map(([h, b, t]) => ({ h, b, t: Array.isArray(t) ? t.map((l) => `- ${l}`).join('\n') : t })), steps: (g.steps ?? []).map(([t, d]) => (d ? `${t} | ${d}` : t)).join('\n'),
  safety: g.safety.join('\n'), help: g.help ?? '', src: g.src.map(([n, u]) => `${n} | ${u}`).join('\n'), next: g.next.join(', '), image: g.image ?? '', checked: g.checked ?? '', nutrients: g.nutrients,
});
/** Lines that start with a dash are a list; anything else is a paragraph. */
export const toGuide = (f: Form): FullGuide => ({
  id: f.id || slug(f.title), title: f.title.trim(), sum: f.sum.trim(), cat: f.cat, sub: f.sub.trim(), kind: f.kind, ...(f.easy && { easy: true as const }), ...(f.kind === 'routine' && { when: f.when, steps: rows(f.steps).map(cut) }),
  tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), body: f.sections.filter((s) => s.h.trim() && s.t.trim()).map((s) => { const l = rows(s.t); return [s.h.trim(), s.b, l.every((x) => /^[-•]\s+/.test(x)) ? l.map((x) => x.replace(/^[-•]\s+/, '')) : l.join(' ')]; }),
  safety: rows(f.safety), ...(f.help.trim() && { help: f.help.trim() }), ...(f.image.trim() && { image: f.image.trim() }), ...(f.checked && { checked: f.checked }), ...(f.nutrients?.length && { nutrients: f.nutrients }),
  src: rows(f.src).map(cut), next: f.next.split(/[,\n]/).map((t) => t.trim()).filter(Boolean),
});

export class NotOwner extends Error {}
export async function loadManage<T>(id = '1'): Promise<T> {
  const r = await fetch(`/api/usage?manage=${encodeURIComponent(id)}`, { headers: await aiHeaders() }), d = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (r.status === 404) throw new NotOwner(d.error ?? 'Not found.');
  if (!r.ok) throw new Error(d.error ?? 'That didn’t load. Try again.');
  return d;
}
/** Sends one change. Gives back what still has to be fixed, or nothing when it's done. */
export async function changeGuide(what: 'save' | 'publish' | 'unpublish' | 'republish' | 'discard', o: { id?: string; guide?: FullGuide }): Promise<{ error: string; problems?: string[] } | null> {
  const r = await fetch('/api/usage', { method: 'POST', headers: { ...(await aiHeaders()), 'content-type': 'application/json' }, body: JSON.stringify({ do: what, ...o }) }).catch(() => null);
  const d = (await r?.json().catch(() => null)) as { ok?: true; error?: string; problems?: string[] } | null;
  if (!r?.ok || !d?.ok) return { error: d?.error ?? 'That didn’t save. Try again.', problems: d?.problems };
  if (what !== 'save') { forgetGuides(); await refreshLibrary(true); }
  return null;
}
