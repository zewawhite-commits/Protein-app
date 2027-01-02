import { useState } from 'react';
import { Check, Folder, Pencil, Plus, Trash2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import type { Food, FoodGroup } from '@/lib/types';
import { Sheet, cx } from './ui';
import { haptic, toast } from './fx';

const count = (n: number) => `${n} food${n === 1 ? '' : 's'}`;

/** Makes a category, or renames one. */
export function GroupName({ group, onDone }: { group?: FoodGroup; onDone: (name: string) => void }) {
  const list = useStore((s) => s.foodGroups);
  const [name, setName] = useState(group?.name ?? '');
  const word = name.trim(), taken = list.some((g) => g.id !== group?.id && g.name.toLowerCase() === word.toLowerCase());
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (word && !taken) { haptic(); onDone(word); setName(''); } }}>
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="New category, like “Work snacks”" aria-label="Category name" className="field !h-12 min-w-0 flex-1" data-testid="food-group-name" />
        <button disabled={!word || taken} className="btn-primary !h-12 !px-4" data-testid="food-group-save">{group ? 'Save' : <><Plus size={17} /> Create</>}</button>
      </div>
      {taken && word && <p className="mt-1.5 px-1 text-[13px] text-warn" role="alert">You already have a category with that name.</p>}
    </form>
  );
}

/** On a food's page: tick the person's own categories it belongs in, or make a new one. */
export function AddToGroup({ food }: { food: Food }) {
  const list = useStore((s) => s.foodGroups), save = useStore((s) => s.saveFoodGroup), remember = useStore((s) => s.rememberFood);
  const [open, setOpen] = useState(false);
  const inNow = list.filter((g) => g.foodIds.includes(food.id));
  return (
    <>
      <button onClick={() => { haptic(); setOpen(true); }} className="chip h-12 w-full justify-center !bg-surface !text-ink" data-testid="add-to-group"><Folder size={17} className="shrink-0" /> <span className="truncate">{inNow.length ? `In ${inNow.map((g) => g.name).join(', ')}` : 'Add to a category'}</span></button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Add to a category">
        {list.length > 0 && (
          <ul className="card mb-3 divide-y divide-line px-4">
            {list.map((g) => {
              const on = g.foodIds.includes(food.id);
              return (
                <li key={g.id}>
                  <button role="checkbox" aria-checked={on} onClick={() => { haptic(); remember(food); save({ ...g, foodIds: on ? g.foodIds.filter((x) => x !== food.id) : [food.id, ...g.foodIds] }); }} className="flex min-h-14 w-full items-center gap-3 text-left" data-testid="food-group-pick">
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{g.name}</span><span className="text-[13px] text-silver">{count(g.foodIds.length)}</span></span>
                    <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', on ? 'border-accent bg-accent text-on-primary' : 'border-line')}>{on && <Check size={15} strokeWidth={3} />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <GroupName onDone={(name) => { remember(food); save({ name, foodIds: [food.id] }); toast(`Added to ${name}`); }} />
      </Sheet>
    </>
  );
}

/** Above an opened category's foods: rename it or delete it. The foods themselves are never touched. */
export function GroupBar({ group, onGone }: { group: FoodGroup; onGone: () => void }) {
  const save = useStore((s) => s.saveFoodGroup), remove = useStore((s) => s.removeFoodGroup);
  const [edit, setEdit] = useState(false);
  return (
    <div className="mb-3 flex items-center justify-between gap-2 px-1" data-testid="food-group-bar">
      <p className="min-w-0 truncate text-[14px] text-silver">{group.foodIds.length ? count(group.foodIds.length) : 'Empty. Open a food and tap “Add to a category”.'}</p>
      <div className="flex shrink-0 gap-1">
        <button onClick={() => setEdit(true)} aria-label={`Rename ${group.name}`} className="grid h-11 w-11 place-items-center rounded-full text-silver" data-testid="food-group-rename"><Pencil size={17} /></button>
        <button onClick={() => { const { id: _id, ...old } = group; remove(group.id); onGone(); toast(`${group.name} deleted. Your foods are still here.`, { action: { label: 'Undo', run: () => { save(old); } } }); }} aria-label={`Delete ${group.name}`} className="grid h-11 w-11 place-items-center rounded-full text-warn" data-testid="food-group-delete"><Trash2 size={17} /></button>
      </div>
      <Sheet open={edit} onClose={() => setEdit(false)} title="Rename category">
        <GroupName key={group.name} group={group} onDone={(name) => { save({ ...group, name }); setEdit(false); toast('Renamed'); }} />
      </Sheet>
    </div>
  );
}
