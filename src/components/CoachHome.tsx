import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, ArchiveRestore, BarChart3, Refrigerator, Repeat, Wallet, CalendarDays, ChefHat, Copy, Dumbbell, FolderOpen, Footprints, GraduationCap, HelpCircle, MoreHorizontal, Pencil, RefreshCw, Search, Shuffle, Sparkles, Trash2, Utensils, UtensilsCrossed, Wand2, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useDay } from '@/lib/hooks';
import { todayKey } from '@/lib/dates';
import { dailyTargets } from '@/lib/energy';
import { adjustTargets } from '@/lib/dayTargets';
import { Sheet, cx, fmt } from '@/components/ui';
import { haptic, toast } from '@/components/fx';

/** Today in one line, from what's really logged — nothing is filled in when it isn't known. */
export function CoachSnapshot() {
  const date = todayKey();
  const profile = useStore((s) => s.profile);
  const settings = useStore((s) => s.settings);
  const burned = useStore((s) => s.exercises.filter((e) => e.date === date).reduce((a, e) => a + e.kcal, 0));
  const steps = useStore((s) => s.steps[date]?.steps);
  const { totals, goal } = useDay(date);
  const targets = useMemo(() => adjustTargets(profile ? dailyTargets(profile, goal) : null, settings, date, burned), [profile, goal, settings, date, burned]);
  const left = targets ? targets.kcal - totals.kcal : null;
  const cells: { label: string; value: string; sub?: string }[] = [
    { label: 'Eaten', value: `${fmt(totals.kcal)}`, sub: 'kcal' },
    { label: left != null && left < 0 ? 'Over' : 'Left', value: left == null ? '—' : fmt(Math.abs(left)), sub: left == null ? 'set a goal' : 'kcal' },
    { label: 'Protein', value: `${fmt(totals.protein)}`, sub: goal ? `of ${fmt(goal)} g` : 'g' },
    { label: 'Steps', value: steps != null ? fmt(steps) : '—', sub: steps != null ? (settings.stepGoal ? `of ${fmt(settings.stepGoal)}` : 'today') : 'not added' },
  ];
  return (
    <section className="card grid grid-cols-4 divide-x divide-line p-3" data-testid="coach-snapshot" aria-label="Today so far">
      {cells.map((c) => (
        <div key={c.label} className="min-w-0 px-1.5 text-center">
          <p className="text-[12px] text-silver">{c.label}</p>
          <p className="num truncate text-[17px] font-bold leading-tight">{c.value}</p>
          {c.sub && <p className="truncate text-[11.5px] text-dim">{c.sub}</p>}
        </div>
      ))}
    </section>
  );
}

type Help = 'meal' | 'workout' | 'day' | 'progress' | 'eat';
const HELP: { id: Help; title: string; note: string; icon: typeof Utensils }[] = [
  { id: 'meal', title: 'Create a meal plan', note: 'Days of meals built around your goal', icon: CalendarDays },
  { id: 'workout', title: 'Create a workout plan', note: 'Training that fits your week', icon: Dumbbell },
  { id: 'day', title: 'Plan my day', note: 'What to eat for the rest of today', icon: Wand2 },
  { id: 'progress', title: 'Review my progress', note: 'How the last weeks went', icon: BarChart3 },
  { id: 'eat', title: 'What can I eat?', note: 'Ideas that fit what’s left today', icon: Utensils },
];

const GOALS = ['Lose body fat', 'Build muscle', 'Maintain my weight', 'Eat healthier', 'Improve my nutrition'] as const;
const STYLES = ['High protein', 'Balanced meals', 'Budget-friendly', 'African & Nigerian dishes', 'Quick & easy meals'] as const;
const LENGTHS = [1, 3, 7, 14, 30] as const;

/** "What would you like help with?" + "Let's personalise it" (the Coach prototype). */
export function CoachHelp({ onAsk }: { onAsk: (q: string) => void }) {
  const nav = useNavigate();
  const [goals, setGoals] = useState<string[]>([]);
  const [styles, setStyles] = useState<string[]>([]);
  const [days, setDays] = useState<number>(7);
  const [custom, setCustom] = useState('');
  const [what, setWhat] = useState<Help>('meal');

  function pick(id: Help) {
    haptic();
    if (id === 'meal') { setWhat('meal'); document.getElementById('coach-personalise')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (id === 'workout') { nav('/coach?view=workouts'); return; }
    if (id === 'day') return onAsk('Plan the rest of my day: what should I eat for my next meals so I hit my targets?');
    if (id === 'progress') return onAsk('Review my progress over the last few weeks — what’s going well and what should I change?');
    onAsk('What can I eat right now that fits what I have left today?');
  }

  function go() {
    haptic();
    const n = days === -1 ? Math.max(1, Math.min(14, Math.round(Number(custom) || 0))) : Math.min(days, 14);
    if (days === -1 && !Number(custom)) { toast('Type how many days (1–14)'); return; }
    const parts = [goals.length && `Goals: ${goals.join(', ').toLowerCase()}`, styles.length && `Meals: ${styles.join(', ').toLowerCase()}`].filter(Boolean).join('. ');
    const q = new URLSearchParams({ view: 'plan', sub: 'ai', ask: parts, days: String(n === 1 ? 1 : n <= 3 ? 3 : n <= 7 ? 7 : 14), go: '1' });
    if (days === 30) toast('Plans are made 14 days at a time — make the next 14 when these are done.');
    nav(`/coach?${q}`);
  }

  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-2 text-[17px] font-bold">What would you like help with?</h2>
        <div className="grid grid-cols-2 gap-2.5" data-testid="coach-help">
          {HELP.map((h, i) => (
            <button key={h.id} onClick={() => pick(h.id)} data-testid={`help-${h.id}`}
              className={cx('card flex items-start gap-3 p-3.5 text-left active:scale-[0.98]', i === HELP.length - 1 && 'col-span-2', h.id === what && h.id === 'meal' && 'ring-1 ring-accent/50')}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><h.icon size={17} /></span>
              <span className="min-w-0"><span className="block text-[14.5px] font-semibold leading-snug">{h.title}</span><span className="block text-[12.5px] leading-snug text-silver">{h.note}</span></span>
            </button>
          ))}
        </div>
      </section>

      <section id="coach-personalise" className="card p-4" data-testid="coach-personalise">
        <h2 className="text-[17px] font-bold">Let’s personalise it</h2>
        <p className="text-[13px] text-silver">For your meal plan. Every number comes from the food database.</p>
        <p className="mt-3 text-[13px] font-semibold text-silver">Your goals <span className="font-normal">(pick any)</span></p>
        <div className="mt-1.5 flex flex-wrap gap-2">{GOALS.map((g) => <button key={g} onClick={() => setGoals(goals.includes(g) ? goals.filter((x) => x !== g) : [...goals, g])} aria-pressed={goals.includes(g)} className={cx('chip !h-9 text-[14px]', goals.includes(g) && 'chip-on')}>{g}</button>)}</div>
        <p className="mt-3 text-[13px] font-semibold text-silver">Meal type</p>
        <div className="mt-1.5 flex flex-wrap gap-2">{STYLES.map((g) => { const on = styles.includes(g); return <button key={g} onClick={() => setStyles(on ? styles.filter((x) => x !== g) : [...styles, g])} aria-pressed={on} className={cx('chip !h-9 text-[14px]', on && 'chip-on')}>{g}</button>; })}</div>
        <p className="mt-3 text-[13px] font-semibold text-silver">Plan length</p>
        <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Plan length">
          {LENGTHS.map((n) => <button key={n} role="radio" aria-checked={days === n} onClick={() => setDays(n)} className={cx('chip !h-9 text-[14px]', days === n && 'chip-on')} data-testid={`len-${n}`}>{n} day{n > 1 ? 's' : ''}</button>)}
          <button role="radio" aria-checked={days === -1} onClick={() => setDays(-1)} className={cx('chip !h-9 text-[14px]', days === -1 && 'chip-on')}>Custom</button>
          {days === -1 && <input value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" placeholder="Days" aria-label="Number of days" className="input !h-9 !w-20 text-[14px]" />}
        </div>
        <button onClick={go} className="btn-primary mt-4 w-full" data-testid="personalise-go">Continue</button>
      </section>
    </div>
  );
}

const MORE: { title: string; note: string; icon: typeof Utensils; ask: string }[] = [
  { title: 'Meal swap', note: 'Swap a meal for something similar', icon: Shuffle, ask: 'Swap a meal for me: ' },
  { title: 'Meal rescue', note: 'Fix a day that went off track', icon: RefreshCw, ask: 'Today went off track — help me rescue the rest of the day.' },
  { title: 'Eating out', note: 'Best picks at a restaurant', icon: UtensilsCrossed, ask: 'I’m eating out at ' },
  { title: 'Recipe remixer', note: 'Make a recipe fit your goal', icon: ChefHat, ask: 'Remix this recipe to fit my goal: ' },
  { title: 'Weekly review', note: 'What went well this week', icon: CalendarDays, ask: 'Give me my weekly review: what went well, what to change next week.' },
  { title: 'Workout adjuster', note: 'Change training for today', icon: Dumbbell, ask: 'Adjust my workout today because ' },
  { title: 'Explain my progress', note: 'Why the numbers moved', icon: HelpCircle, ask: 'Explain my progress — why has my weight and intake changed?' },
  { title: 'Food learning', note: 'Learn about a food or nutrient', icon: GraduationCap, ask: 'Teach me about ' },
  { title: 'What’s missing?', note: 'Nutrients you’re low on, and foods for them', icon: Search, ask: 'What’s missing from what I’ve eaten lately? Which nutrients am I low on, and which foods would fix it?' },
  { title: 'Budget meal ideas', note: 'Cheap meals that still fit your goal', icon: Wallet, ask: 'Give me budget meal ideas that fit my goal. My budget is ' },
  { title: 'Leftover assistant', note: 'Turn what you have into a meal', icon: Refrigerator, ask: 'I have these leftovers: ' },
  { title: 'Habit builder', note: 'One small habit to start this week', icon: Repeat, ask: 'Help me build one small habit this week that fits my goal and how I’ve been eating.' },
];

/** "Other things you can ask Coach": tiles that send the question, or start it for you to finish. */
export function CoachMore({ onAsk, onStart }: { onAsk: (q: string) => void; onStart: (q: string) => void }) {
  return (
    <section>
      <h2 className="mb-2 text-[17px] font-bold">Other things you can ask Coach</h2>
      <div className="grid grid-cols-2 gap-2.5" data-testid="coach-more">
        {MORE.map((m) => (
          <button key={m.title} onClick={() => { haptic(); (m.ask.endsWith(' ') ? onStart : onAsk)(m.ask); }} className="card flex items-start gap-2.5 p-3 text-left active:scale-[0.98]">
            <m.icon size={17} className="mt-0.5 shrink-0 text-accent" />
            <span className="min-w-0"><span className="block text-[14px] font-semibold leading-snug">{m.title}</span><span className="block text-[12.5px] leading-snug text-silver">{m.note}</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Personalised Meal Plans / Personalised Workouts with "Explore" links. */
export function CoachExplore() {
  const nav = useNavigate();
  const cards = [
    { title: 'Personalised Meal Plans', note: 'Week Plan, AI plans and your grocery list', icon: CalendarDays, to: '/coach?view=plan&sub=week', id: 'explore-plans' },
    { title: 'Personalised Workouts', note: 'A training plan made for you', icon: Dumbbell, to: '/coach?view=workouts', id: 'explore-workouts' },
  ];
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {cards.map((c) => (
        <button key={c.id} onClick={() => { haptic(); nav(c.to); }} className="card p-3.5 text-left" data-testid={c.id}>
          <c.icon size={18} className="text-accent" />
          <p className="mt-2 text-[14.5px] font-semibold leading-snug">{c.title}</p>
          <p className="text-[12.5px] leading-snug text-silver">{c.note}</p>
          <p className="mt-2 text-[13px] font-semibold text-accent">Explore →</p>
        </button>
      ))}
    </div>
  );
}

type Kind = 'plan' | 'workout' | 'recipe' | 'rec';
interface Creation { id: string; kind: Kind; title: string; date: number; open: string; archived: boolean }
const KIND_LABEL: Record<Kind, string> = { plan: 'Meal plan', workout: 'Workout', recipe: 'Recipe', rec: 'Recommendation' };
const FILTERS: { value: 'all' | Kind; label: string }[] = [{ value: 'all', label: 'All' }, { value: 'plan', label: 'Meal Plans' }, { value: 'workout', label: 'Workouts' }, { value: 'recipe', label: 'Recipes' }, { value: 'rec', label: 'Recommendations' }];

/** Everything Coach made for you, in one list. Opening an item takes you to where it already lives — nothing is copied. */
export function MyCreations({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const plans = useStore((s) => s.savedPlans);
  const workout = useStore((s) => s.workoutPlan);
  const recipes = useStore((s) => s.savedRecipes);
  const saved = useStore((s) => s.settings.coachSaved);
  const meta = useStore((s) => s.settings.coachCreations);
  const [filter, setFilter] = useState<'all' | Kind>('all');
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [menu, setMenu] = useState<Creation | null>(null);
  const [reading, setReading] = useState<{ title: string; text: string } | null>(null);

  const items = useMemo<Creation[]>(() => {
    const m = meta ?? {};
    const name = (id: string, t: string) => m[id]?.name || t;
    const list: Creation[] = [
      ...plans.map((p) => ({ id: p.id, kind: 'plan' as const, title: name(p.id, p.title || p.plan.title || 'Meal plan'), date: p.updatedAt ?? p.createdAt, open: `/coach?view=plan&sub=ai&open=${p.id}`, archived: !!m[p.id]?.archived })),
      ...(workout ? [{ id: 'workout-plan', kind: 'workout' as const, title: name('workout-plan', workout.plan.title || 'Workout plan'), date: workout.createdAt, open: '/coach?view=workouts', archived: !!m['workout-plan']?.archived }] : []),
      ...recipes.map((r) => ({ id: r.id, kind: 'recipe' as const, title: name(r.id, r.recipe.title), date: r.createdAt, open: `/recipes?tab=ai&open=${r.id}`, archived: !!m[r.id]?.archived })),
      ...(saved ?? []).map((r) => ({ id: r.id, kind: 'rec' as const, title: name(r.id, r.title), date: r.createdAt, open: '', archived: !!m[r.id]?.archived })),
    ];
    return list.sort((a, b) => b.date - a.date);
  }, [plans, workout, recipes, saved, meta]);

  const shown = items.filter((i) => (filter === 'all' || i.kind === filter) && i.archived === showArchived && (!q.trim() || i.title.toLowerCase().includes(q.trim().toLowerCase())));
  const archivedCount = items.filter((i) => i.archived).length;

  const setMeta = (id: string, patch: { name?: string; archived?: boolean }) => {
    const s = useStore.getState();
    const all = { ...(s.settings.coachCreations ?? {}) };
    all[id] = { ...all[id], ...patch };
    s.updateSettings({ coachCreations: all });
  };
  function openItem(i: Creation) {
    haptic();
    if (i.kind === 'rec') { const r = (saved ?? []).find((x) => x.id === i.id); if (r) setReading({ title: i.title, text: r.text }); return; }
    onClose();
    nav(i.open);
  }
  function rename(i: Creation) {
    const t = window.prompt('New name', i.title)?.trim();
    if (t) { setMeta(i.id, { name: t }); toast('Renamed'); }
  }
  function duplicate(i: Creation) {
    const s = useStore.getState();
    if (i.kind === 'plan') { const p = s.savedPlans.find((x) => x.id === i.id); if (p) s.savePlan({ title: `${i.title} (copy)`, plan: { ...p.plan, title: `${i.title} (copy)` } }); }
    else if (i.kind === 'recipe') { const r = s.savedRecipes.find((x) => x.id === i.id); if (r) s.saveRecipe({ ...r.recipe, title: `${i.title} (copy)` }); }
    else if (i.kind === 'rec') { const r = (s.settings.coachSaved ?? []).find((x) => x.id === i.id); if (r) s.updateSettings({ coachSaved: [{ ...r, id: crypto.randomUUID(), title: `${i.title} (copy)`, createdAt: Date.now() }, ...(s.settings.coachSaved ?? [])] }); }
    toast('Copy made');
  }
  function remove(i: Creation) {
    if (!window.confirm(`Delete “${i.title}”? This can’t be undone.`)) return;
    const s = useStore.getState();
    if (i.kind === 'plan') s.removeSavedPlan(i.id);
    else if (i.kind === 'recipe') s.removeRecipe(i.id);
    else if (i.kind === 'workout') s.setWorkoutPlan(null);
    else s.updateSettings({ coachSaved: (s.settings.coachSaved ?? []).filter((x) => x.id !== i.id) });
    toast('Deleted');
  }

  return (
    <Sheet open={open} onClose={onClose} title="My Creations">
      <div data-testid="my-creations">
        <p className="-mt-1 mb-3 text-[13px] text-silver">Plans, workouts, recipes and replies you saved from Coach. Chats are kept under Chat history.</p>
        <div className="flex items-center gap-2 rounded-full bg-raised px-3.5"><Search size={16} className="text-silver" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your creations" aria-label="Search your creations" className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none" data-testid="creations-search" />{q && <button onClick={() => setQ('')} aria-label="Clear"><X size={15} /></button>}</div>
        <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1">
          {FILTERS.map((f) => <button key={f.value} onClick={() => setFilter(f.value)} className={cx('chip !h-9 shrink-0 text-[14px]', filter === f.value && 'chip-on')} data-testid={`creations-filter-${f.value}`}>{f.label}</button>)}
        </div>
        <div className="mt-3 space-y-2">
          {shown.length === 0 && (
            <div className="rounded-2xl bg-raised p-4 text-center text-[14px] text-silver" data-testid="creations-empty">
              <FolderOpen size={22} className="mx-auto mb-1.5 text-dim" />
              {q ? 'Nothing matches that search.' : showArchived ? 'Nothing archived.' : 'Nothing here yet. Meal plans, workouts and recipes Coach makes for you show up here, and you can save any Coach reply.'}
            </div>
          )}
          {shown.map((i) => (
            <div key={i.kind + i.id} className="flex items-center gap-3 rounded-2xl bg-raised p-3" data-testid="creation-row">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">{i.kind === 'plan' ? <CalendarDays size={18} /> : i.kind === 'workout' ? <Footprints size={18} /> : i.kind === 'recipe' ? <ChefHat size={18} /> : <Sparkles size={18} />}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{i.title}</p>
                <p className="text-[12.5px] text-silver">{KIND_LABEL[i.kind]} · {new Date(i.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</p>
              </div>
              <button onClick={() => openItem(i)} className="chip !h-8 !px-3 text-[13px]" data-testid="creation-open">Open</button>
              <button onClick={() => setMenu(i)} className="grid h-8 w-8 place-items-center rounded-full text-silver" aria-label={`More for ${i.title}`} data-testid="creation-more"><MoreHorizontal size={18} /></button>
            </div>
          ))}
        </div>
        {(archivedCount > 0 || showArchived) && <button onClick={() => setShowArchived(!showArchived)} className="mt-3 text-[13px] font-semibold text-accent" data-testid="creations-archived">{showArchived ? '← Back to my creations' : `Archived (${archivedCount})`}</button>}
      </div>

      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title}>
        {menu && (
          <div className="space-y-1" data-testid="creation-menu">
            <button onClick={() => { const i = menu; setMenu(null); rename(i); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-[15px]"><Pencil size={17} /> Rename</button>
            {menu.kind !== 'workout' && <button onClick={() => { const i = menu; setMenu(null); duplicate(i); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-[15px]"><Copy size={17} /> Duplicate</button>}
            <button onClick={() => { const i = menu; setMenu(null); setMeta(i.id, { archived: !i.archived }); toast(i.archived ? 'Moved back' : 'Archived'); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-[15px]">{menu.archived ? <><ArchiveRestore size={17} /> Unarchive</> : <><Archive size={17} /> Archive</>}</button>
            <button onClick={() => { const i = menu; setMenu(null); remove(i); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-[15px] text-danger" data-testid="creation-delete"><Trash2 size={17} /> Delete</button>
          </div>
        )}
      </Sheet>
      <Sheet open={!!reading} onClose={() => setReading(null)} title={reading?.title}>
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed" data-testid="creation-text">{reading?.text}</p>
      </Sheet>
    </Sheet>
  );
}

/** Keep a Coach reply under My Creations → Recommendations. */
export function saveRecommendation(text: string) {
  const s = useStore.getState();
  const first = text.split('\n').map((l) => l.trim()).find(Boolean) ?? 'Coach reply';
  const title = first.replace(/[*#_]/g, '').slice(0, 60) + (first.length > 60 ? '…' : '');
  s.updateSettings({ coachSaved: [{ id: crypto.randomUUID(), title, text, createdAt: Date.now() }, ...(s.settings.coachSaved ?? [])].slice(0, 300) });
  toast('Saved to My Creations');
}
