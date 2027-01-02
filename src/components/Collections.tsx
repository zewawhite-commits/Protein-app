import { energy } from '@/lib/show';
import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, Folder, FolderPlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import type { CookSave, RecipeCollection } from '@/lib/schedule';
import { DishPhoto } from './FoodIcon';
import { Sheet, cx, fmt } from './ui';
import { haptic, toast } from './fx';

type Card = Omit<CookSave, 'createdAt'>;
const count = (n: number) => `${n} recipe${n === 1 ? '' : 's'}`;

/** Put a recipe in, or take it out of, a collection. */
function setIn(c: RecipeCollection, card: Card, on: boolean) {
  const cards = (c.cards ?? []).filter((x) => x.id !== card.id);
  useStore.getState().saveRecipeCollection({ ...c, recipeIds: on ? [card.id, ...c.recipeIds] : c.recipeIds.filter((x) => x !== card.id), cards: on ? [{ ...card, createdAt: Date.now() }, ...cards] : cards });
}

function NewCollection({ onMake, busyNames }: { onMake: (name: string) => void; busyNames: string[] }) {
  const [name, setName] = useState('');
  const taken = busyNames.some((n) => n.toLowerCase() === name.trim().toLowerCase());
  const make = () => { if (!name.trim() || taken) return; haptic(); onMake(name.trim()); setName(''); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); make(); }}>
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="New collection name" aria-label="New collection name" className="field !h-12 min-w-0 flex-1" data-testid="collection-new" />
        <button disabled={!name.trim() || taken} className="btn-primary !h-12 !px-4" data-testid="collection-make"><Plus size={17} /> Create</button>
      </div>
      {taken && name.trim() && <p className="mt-1.5 px-1 text-[13px] text-warn" role="alert">You already have a collection with that name.</p>}
    </form>
  );
}

/** "Add to a collection" on a recipe's page: tick the ones it belongs in, or make a new one. */
export function AddToCollection({ card, className }: { card: Card; className?: string }) {
  const list = useStore((s) => s.recipeCollections);
  const save = useStore((s) => s.saveRecipeCollection);
  const [open, setOpen] = useState(false);
  const inNow = list.filter((c) => c.recipeIds.includes(card.id));
  return (
    <>
      <button onClick={() => { haptic(); setOpen(true); }} className={cx('btn-ghost mt-2 w-full !h-12 text-[15px]', className)} data-testid="add-to-collection"><Folder size={17} className="shrink-0" /> <span className="truncate">{inNow.length ? `In ${inNow.map((c) => c.name).join(', ')}` : 'Add to a collection'}</span></button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Add to a collection">
        {list.length > 0 && (
          <ul className="card mb-3 divide-y divide-line px-4">
            {list.map((c) => {
              const on = c.recipeIds.includes(card.id);
              return (
                <li key={c.id}>
                  <button role="checkbox" aria-checked={on} onClick={() => { haptic(); setIn(c, card, !on); }} className="flex min-h-14 w-full items-center gap-3 text-left" data-testid="collection-pick">
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="text-[13px] text-silver">{count(c.recipeIds.length)}</span></span>
                    <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', on ? 'border-accent bg-accent text-on-primary' : 'border-line')}>{on && <Check size={15} strokeWidth={3} />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <NewCollection busyNames={list.map((c) => c.name)} onMake={(name) => { save({ name, recipeIds: [card.id], cards: [{ ...card, createdAt: Date.now() }] }); toast(`Added to ${name}`); }} />
        <button onClick={() => setOpen(false)} className="btn-ghost mt-4 w-full">Done</button>
      </Sheet>
    </>
  );
}

/** Saved tab: the person's collections, each opening its recipes. */
export function CollectionList({ onOpen, resolve }: { onOpen: (c: CookSave) => void; /** The recipe as it is now, if this phone has it. */ resolve?: (id: string) => Card | undefined }) {
  const list = useStore((s) => s.recipeCollections);
  const save = useStore((s) => s.saveRecipeCollection);
  const remove = useStore((s) => s.removeRecipeCollection);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const cur = list.find((c) => c.id === openId);
  useEffect(() => setEdit(null), [openId]);
  const cards = useMemo(() => (cur?.recipeIds ?? []).map((id) => { const now = resolve?.(id), kept = cur?.cards?.find((x) => x.id === id); return now ? { createdAt: 0, ...kept, ...now } : kept ?? null; }).filter((x): x is CookSave => !!x), [cur, resolve]);
  const rename = () => { if (!cur || !edit?.trim()) return; save({ ...cur, name: edit }); setEdit(null); toast('Renamed'); };
  return (
    <section className="mt-4" data-testid="collections">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[17px] font-bold">Collections</h2>
        <button onClick={() => { haptic(); setAdding(true); }} className="hit flex items-center gap-1 text-[15px] font-semibold text-accent" data-testid="collection-add"><FolderPlus size={17} /> New</button>
      </div>
      {list.length === 0 ? <p className="mt-1 px-1 text-[14px] text-silver">Group recipes your way, like “Quick lunches” or “Sunday dinners”.</p> : (
        <ul className="card mt-2 divide-y divide-line px-4">
          {list.map((c) => (
            <li key={c.id}>
              <button onClick={() => { haptic(); setOpenId(c.id); }} className="flex min-h-16 w-full items-center gap-3 text-left" data-testid="collection-row">
                <Folder size={20} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="text-[13px] text-silver">{count(c.recipeIds.length)}</span></span>
                <ChevronRight size={18} className="shrink-0 text-dim" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={adding} onClose={() => setAdding(false)} title="New collection">
        <NewCollection busyNames={list.map((c) => c.name)} onMake={(name) => { save({ name, recipeIds: [], cards: [] }); setAdding(false); toast(`${name} created. Open any recipe to add it.`); }} />
      </Sheet>
      <Sheet open={!!cur} onClose={() => setOpenId(null)} title={cur?.name}>
        {cur && (
          <div data-testid="collection-sheet">
            {edit != null ? (
              <form onSubmit={(e) => { e.preventDefault(); rename(); }} className="mb-3 flex gap-2">
                <input autoFocus value={edit} onChange={(e) => setEdit(e.target.value)} maxLength={40} aria-label="Collection name" className="field !h-12 min-w-0 flex-1" data-testid="collection-name" />
                <button disabled={!edit.trim()} className="btn-primary !h-12 !px-4">Save</button>
              </form>
            ) : (
              <div className="mb-3 grid grid-cols-2 gap-2">
                <button onClick={() => setEdit(cur.name)} className="btn-ghost !h-11 text-[14px]" data-testid="collection-rename"><Pencil size={15} /> Rename</button>
                <button onClick={() => { const { id: _id, ...old } = cur; remove(cur.id); setOpenId(null); toast(`${cur.name} deleted. The recipes are still in the app.`, { action: { label: 'Undo', run: () => { save(old); } } }); }} className="btn-ghost !h-11 text-[14px] !text-warn" data-testid="collection-delete"><Trash2 size={15} /> Delete</button>
              </div>
            )}
            {cards.length === 0 ? <p className="py-6 text-center text-[15px] text-silver">Empty for now. Open a recipe and tap “Add to a collection”.</p> : (
              <ul className="divide-y divide-line">
                {cards.map((r) => (
                  <li key={r.id} className="flex items-center gap-2">
                    <button onClick={() => { haptic(); setOpenId(null); onOpen(r); }} className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 text-left" data-testid="collection-recipe">
                      {r.image ? <img src={r.image} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-2xl object-cover" /> : <DishPhoto name={r.name} className="h-14 w-14 shrink-0 rounded-2xl" width={112} />}
                      <span className="min-w-0"><span className="line-clamp-2 font-semibold leading-snug">{r.name}</span>{r.kcal != null && <span className="num text-[13px] text-silver">{energy(r.kcal)}{r.protein != null ? ` · ${fmt(r.protein)} g protein` : ''}</span>}</span>
                    </button>
                    <button onClick={() => { haptic(); setIn(cur, r, false); toast('Taken out of the collection', { action: { label: 'Undo', run: () => { const c = useStore.getState().recipeCollections.find((x) => x.id === cur.id); if (c) setIn(c, r, true); } } }); }} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-silver" aria-label={`Take ${r.name} out of ${cur.name}`}><X size={18} /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Sheet>
    </section>
  );
}
