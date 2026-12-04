import { useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { defaultMealName, freeSlots, sectionsFor, type MealSetup } from '@/lib/meals';
import type { Meal } from '@/lib/types';
import { haptic, toast } from './fx';
import { Sheet, cx } from './ui';

const IDEAS = ['Morning snack', 'Pre-workout', 'Post-workout', 'Afternoon snack', 'Evening snack', 'Supper'];

/**
 * Your own Diary: rename, reorder, add or remove meal sections and set their usual times.
 * Food already logged in a removed section is never deleted; that section still shows on those days.
 */
export function MealSectionsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const setup: MealSetup = settings.mealSetup ?? { order: sectionsFor(undefined, settings.mealsPerDay ?? 4) };
  const [editing, setEditing] = useState<Meal | null>(null);
  const [draft, setDraft] = useState('');
  const [name, setName] = useState('');
  const save = (next: MealSetup) => update({ mealSetup: next });
  const label = (m: Meal) => setup.names?.[m]?.trim() || defaultMealName(m);
  const move = (i: number, d: -1 | 1) => { const o = [...setup.order]; const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; haptic(); save({ ...setup, order: o }); };
  const entries = useStore((s) => s.entries);
  const updateEntry = useStore((s) => s.updateEntry);
  // Removing a section that has food in it asks where that food goes; nothing is ever deleted.
  const [removing, setRemoving] = useState<Meal | null>(null);
  const inSection = (m: Meal) => entries.filter((e) => e.meal === m);
  const drop = (m: Meal) => { save({ ...setup, order: setup.order.filter((x) => x !== m) }); setRemoving(null); toast(`${label(m)} removed`); };
  const remove = (m: Meal) => {
    if (setup.order.length <= 1) { toast('Keep at least one section'); return; }
    if (inSection(m).length) { setRemoving(m); return; }
    if (confirm(`Remove ${label(m)}?`)) drop(m);
  };
  const moveAll = (from: Meal, to: Meal) => {
    const list = inSection(from);
    for (const e of list) updateEntry(e.id, { meal: to });
    haptic();
    toast(`Moved ${list.length} food${list.length === 1 ? '' : 's'} to ${label(to)}`);
    drop(from);
  };
  const free = freeSlots(setup.order);
  const add = (n: string) => {
    const t = n.trim();
    if (!t) return;
    const slot = free[0];
    if (!slot) { toast('You can have up to 8 sections'); return; }
    // Put it where it belongs in the day when the name says so; otherwise at the end.
    const order = [...setup.order];
    const after = /morning|brunch/i.test(t) ? order.indexOf('breakfast') : /afternoon|pre-?workout|post-?workout/i.test(t) ? order.indexOf('lunch') : /evening|supper|late/i.test(t) ? order.indexOf('dinner') : -1;
    if (after >= 0) order.splice(after + 1, 0, slot); else order.push(slot);
    haptic();
    save({ ...setup, order, names: { ...setup.names, [slot]: t.slice(0, 30) } });
    toast(`Added ${t}`);
    setName('');
  };
  return (
    <Sheet open={open} onClose={onClose} title="Your meal sections">
      <p className="text-[14px] text-silver">Name, order and time your own sections. Breakfast, lunch and dinner can stay or go — it’s your Diary.</p>
      <ul className="mt-3 space-y-2" data-testid="sections-list">
        {setup.order.map((m, i) => (
          <li key={m} className="rounded-2xl bg-raised px-3 py-2.5" data-testid={`section-${m}`}>
            <div className="flex items-center gap-1">
              {editing === m ? (
                <input autoFocus className="field !h-10 flex-1" value={draft} maxLength={30} onChange={(e) => setDraft(e.target.value)} aria-label="Section name"
                  onBlur={() => { save({ ...setup, names: { ...setup.names, [m]: draft.trim() || defaultMealName(m) } }); setEditing(null); }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
              ) : <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{label(m)}</span>}
              <button onClick={() => { setEditing(m); setDraft(label(m)); }} className="grid h-9 w-9 place-items-center rounded-full text-silver" aria-label={`Rename ${label(m)}`}><Pencil size={16} /></button>
              <button disabled={i === 0} onClick={() => move(i, -1)} className="grid h-9 w-9 place-items-center rounded-full text-silver disabled:opacity-30" aria-label={`Move ${label(m)} up`}><ChevronUp size={18} /></button>
              <button disabled={i === setup.order.length - 1} onClick={() => move(i, 1)} className="grid h-9 w-9 place-items-center rounded-full text-silver disabled:opacity-30" aria-label={`Move ${label(m)} down`}><ChevronDown size={18} /></button>
              <button onClick={() => remove(m)} className="grid h-9 w-9 place-items-center rounded-full text-silver" aria-label={`Remove ${label(m)}`}><Trash2 size={16} /></button>
            </div>
            <label className="mt-1 flex items-center justify-between text-[13px] text-silver">Usual time <span className="text-dim">(optional)</span>
              <input type="time" value={setup.times?.[m] ?? ''} onChange={(e) => save({ ...setup, times: { ...setup.times, [m]: e.target.value } })} className="field !h-9 !w-28 !px-2 text-[14px]" aria-label={`${label(m)} usual time`} />
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <p className="text-[15px] font-bold">Add another meal section</p>
        <div className="mt-2 flex gap-2">
          <input className="field flex-1" placeholder="e.g. Morning snack, Pre-workout…" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add(name)} aria-label="New section name" />
          <button disabled={!name.trim() || !free.length} onClick={() => add(name)} className="btn-primary !h-12 !px-4" data-testid="section-add"><Plus size={18} /> Add</button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {IDEAS.filter((x) => !setup.order.some((m) => label(m).toLowerCase() === x.toLowerCase())).map((x) => <button key={x} disabled={!free.length} onClick={() => add(x)} className={cx('chip !h-8 !px-3 text-[13px]')}>+ {x}</button>)}
        </div>
        {!free.length && <p className="mt-2 text-[13px] text-silver">That’s the most sections (8). Remove one to add another.</p>}
      </div>
      <Sheet open={!!removing} onClose={() => setRemoving(null)} title={removing ? `Remove ${label(removing)}?` : ''}>
        {removing && (
          <div className="space-y-3 pb-2" data-testid="section-remove">
            <p className="text-[14px] text-silver">{inSection(removing).length} food{inSection(removing).length === 1 ? ' is' : 's are'} logged in {label(removing)}. Where should {inSection(removing).length === 1 ? 'it' : 'they'} go?</p>
            <div className="flex flex-wrap gap-1.5">
              {setup.order.filter((x) => x !== removing).map((x) => <button key={x} onClick={() => moveAll(removing, x)} className="chip !h-10 text-[14px]">Move to {label(x)}</button>)}
            </div>
            <button onClick={() => drop(removing)} className="btn-ghost w-full">Keep them where they are</button>
            <p className="text-[12px] text-dim">If you keep them, the section still shows on the days that have food in it. Nothing is deleted.</p>
          </div>
        )}
      </Sheet>
      {settings.mealSetup && <button onClick={() => { if (confirm('Go back to the standard sections? Your logged food is kept.')) { update({ mealSetup: undefined }); onClose(); } }} className="mt-5 w-full text-[14px] font-semibold text-silver">Reset to standard sections</button>}
    </Sheet>
  );
}
