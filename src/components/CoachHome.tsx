import { energyNum, energyUnit } from '@/lib/show';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BarChart3, CalendarDays, ChevronRight, Dumbbell, Utensils, Wand2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useDay } from '@/lib/hooks';
import { todayKey } from '@/lib/dates';
import { dailyTargets } from '@/lib/energy';
import { adjustTargets } from '@/lib/dayTargets';
import { Sheet, cx, fmt } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { ActionsSheet, ReviewSheet, WellnessForm } from '@/components/CoachActions';
import { SAVED_PLACE } from '@/components/PlanBar';
import { sayWhereSaved } from '@/lib/sayWhereSaved';
import type { ReviewKind } from '@/lib/review';
import type { WellnessKind } from '@/lib/planShelf';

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
    { label: 'Eaten', value: fmt(energyNum(totals.kcal)), sub: energyUnit() },
    { label: left != null && left < 0 ? 'Over' : 'Left', value: left == null ? '—' : fmt(energyNum(Math.abs(left))), sub: left == null ? 'set a goal' : energyUnit() },
    { label: 'Protein', value: `${fmt(totals.protein)}`, sub: goal ? `of ${fmt(goal)} g` : 'g' },
    { label: 'Steps', value: steps != null ? fmt(steps) : '—', sub: steps != null ? (settings.stepGoal ? `of ${fmt(settings.stepGoal)}` : 'today') : 'not added' },
  ];
  return (
    <section className="card grid grid-cols-4 divide-x divide-line p-3" data-testid="coach-snapshot" aria-label="Today so far">
      {cells.map((c) => (
        <div key={c.label} className="min-w-0 px-1.5 text-center">
          <p className="text-[13px] text-silver">{c.label}</p>
          <p className="num truncate text-[17px] font-bold leading-tight">{c.value}</p>
          {c.sub && <p className="truncate text-[12px] text-dim">{c.sub}</p>}
        </div>
      ))}
    </section>
  );
}

type Help = 'meal' | 'workout' | 'day' | 'progress' | 'eat';
const HELP: { id: Help; title: string; icon: typeof Utensils }[] = [
  { id: 'meal', title: 'Create a meal plan', icon: CalendarDays },
  { id: 'workout', title: 'Create a workout plan', icon: Dumbbell },
  { id: 'day', title: 'Plan my day', icon: Wand2 },
  { id: 'progress', title: 'Review my progress', icon: BarChart3 },
  { id: 'eat', title: 'What can I eat?', icon: Utensils },
];

const GOALS = ['Lose body fat', 'Build muscle', 'Maintain my weight', 'Eat healthier', 'Improve my nutrition'] as const;
const STYLES = ['High protein', 'Balanced meals', 'Budget-friendly', 'Dishes from around the world', 'Quick & easy meals'] as const;
const LENGTHS = [1, 3, 7, 14, 30] as const;

/** Coach's Actions: the five people use most, and the full list one tap away. A meal plan asks its three questions in a panel. */
export function CoachHelp({ locked, onAsk, onStart, onPhoto }: { locked: boolean; onAsk: (q: string) => void; onStart: (q: string) => void; onPhoto: () => void }) {
  const [params, setParams] = useSearchParams();
  const [all, setAll] = useState(params.get('do') === 'actions');
  const [review, setReview] = useState<ReviewKind | null>(params.get('review') === 'week' ? 'week' : null), [make, setMake] = useState<WellnessKind | null>(null);
  const tidy = () => { if (params.get('do') || params.get('review')) setParams({}, { replace: true }); };
  const nav = useNavigate();
  const [goals, setGoals] = useState<string[]>([]);
  const [styles, setStyles] = useState<string[]>([]);
  const [days, setDays] = useState<number>(7);
  const [custom, setCustom] = useState('');
  const [planning, setPlanning] = useState(false);

  function pick(id: Help) {
    haptic();
    if (id === 'meal') { setPlanning(true); return; }
    if (id === 'workout') { nav('/coach?view=workouts&new=1'); return; }
    if (id === 'day') return onAsk('Plan the rest of my day: what should I eat for my next meals so I hit my targets?');
    if (id === 'progress') { setReview('week'); return; }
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
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="section-title">Actions</h2>
          <button onClick={() => { haptic(); setAll(true); }} className="hit flex shrink-0 items-center gap-0.5 text-[15px] font-semibold text-accent" data-testid="actions-open">See all <ChevronRight size={17} /></button>
        </div>
        <div className="grid grid-cols-2 gap-2.5" data-testid="coach-help">
          {HELP.map((h, i) => (
            <button key={h.id} onClick={() => pick(h.id)} data-testid={`help-${h.id}`}
              className={cx('tile card flex items-center gap-3 p-3.5 text-left active:scale-[0.98]', i === HELP.length - 1 && 'col-span-2')}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><h.icon size={17} /></span>
              <span className="min-w-0"><span className="block text-[15px] font-semibold leading-snug">{h.title}</span></span>
            </button>
          ))}
        </div>
      </section>

      <ActionsSheet open={all} onClose={() => { setAll(false); tidy(); }} locked={locked} onAsk={onAsk} onStart={onStart} onPhoto={onPhoto} onPlan={() => setPlanning(true)} onReview={setReview} onMake={setMake} />
      <ReviewSheet kind={review} onClose={() => { setReview(null); tidy(); }} onAsk={onAsk} />
      <WellnessForm kind={make} onClose={() => setMake(null)} />
      <Sheet open={planning} onClose={() => setPlanning(false)} title="Your meal plan">
      <section data-testid="coach-personalise">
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
      </Sheet>
    </div>
  );
}

/** Keep a Coach reply with the rest of what they've saved. */
export function saveRecommendation(text: string, open: (to: string) => void) {
  const s = useStore.getState(), all = s.settings.coachSaved ?? [], had = all.find((x) => x.text === text);
  if (had) { toast('Already saved', { action: { label: 'Open', run: () => open(`/my-plans?open=${had.id}`) } }); return; }
  const first = text.split('\n').map((l) => l.trim()).find(Boolean) ?? 'Coach reply', now = Date.now(), id = crypto.randomUUID();
  const title = first.replace(/[*#_]/g, '').slice(0, 60) + (first.length > 60 ? '…' : '');
  s.updateSettings({ coachSaved: [{ id, title, text, createdAt: now, updatedAt: now }, ...all].slice(0, 300) });
  void sayWhereSaved('Advice', SAVED_PLACE, () => open(`/my-plans?open=${id}`));
}
