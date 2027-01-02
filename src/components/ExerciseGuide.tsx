import { addDays, formatDay, todayKey } from '@/lib/dates';
import { avoidedExercises, restExercise, restedUntil } from '@/lib/avoidExercises';
import { haptic, toast } from './fx';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { ExercisePhoto } from './ExercisePhotos';
import { EQUIP_NAMES, LEVEL_NAMES, alternativesFor, findExercise, type Equip, type LibExercise, type Level } from '@/data/exerciseLibrary';
import { Sheet, cx } from './ui';
import { HowToPanel, useExerciseByName } from './HowTo';
import { howTo } from '@/lib/exerciseHowTo';

function DbHowTo({ name, custom }: { name: string; custom: boolean }) {
  const ex = useExerciseByName(name);
  if (ex) return <div className="text-ink"><HowToPanel h={howTo(ex)} /></div>;
  return <p>{custom ? 'Record it the way you do it.' : 'This exercise isn’t in our library, so there’s no written guide for it.'} If you’re not sure how to do it safely, pick a similar exercise from the library instead.</p>;
}


/** Everything about one exercise. `onUse` (in a workout) swaps it for an alternative. */
export function GuideSheet({ name, onClose, onUse }: { name: string | null; onClose: () => void; onUse?: (alt: LibExercise) => void }) {
  const [shown, setShown] = useState<string | null>(null);
  const current = shown ?? name;
  const ex = findExercise(current);
  const custom = useStore((s) => s.customExercises.find((c) => c.name.toLowerCase() === (current ?? '').toLowerCase()));
  const prefs = usePrefs();
  const settings = useStore((s) => s.settings), avoid = avoidedExercises(settings, todayKey());
  const close = () => { setShown(null); onClose(); };
  return (
    <Sheet open={!!name} onClose={close} title={ex?.name ?? current ?? ''}>
      {ex ? <GuideBody ex={ex} alts={alternativesFor(ex, { ...prefs, avoid })} onAlt={(a) => setShown(a.name)} onUse={onUse && ((a) => { setShown(null); onUse(a); })} isAlt={!!shown && shown !== name} onBack={() => setShown(null)} />
        : (
          <div className="space-y-3 text-[15px] text-silver">
            {custom && <p>{`Your own exercise · ${custom.muscle || 'muscles not set'}${custom.equipment ? ` · ${custom.equipment}` : ''}.`}</p>}
            <DbHowTo name={current ?? ''} custom={!!custom} />
          </div>
        )}
    </Sheet>
  );
}

function GuideBody({ ex, alts, onAlt, onUse, isAlt, onBack }: { ex: LibExercise; alts: LibExercise[]; onAlt: (a: LibExercise) => void; onUse?: (a: LibExercise) => void; isAlt: boolean; onBack: () => void }) {
  const restText = ex.rx.rest ? `${ex.rx.rest >= 60 ? `${ex.rx.rest / 60} min` : `${ex.rx.rest} s`} rest` : '';
  return (
    <div className="space-y-4 pb-2 text-[15px] leading-relaxed">
      {isAlt && <button onClick={onBack} className="text-sm font-semibold text-accent">← Back</button>}
      <ExercisePhoto name={ex.name} />
      <p className="text-silver">{ex.description}</p>
      <div className="grid grid-cols-2 gap-2 text-[13px]">
        <Fact label="Targets" value={ex.primary.join(', ')} sub={ex.secondary.length ? `Also: ${ex.secondary.join(', ')}` : undefined} />
        <Fact label="Equipment" value={ex.equipment.map((e) => EQUIP_NAMES[e]).join(', ')} />
        <Fact label="Level" value={LEVEL_NAMES[ex.level]} />
        <Fact label={ex.kind === 'strength' ? 'Sets × reps' : 'Suggested'} value={`${ex.rx.sets > 1 ? `${ex.rx.sets} × ` : ''}${ex.rx.reps}`} sub={restText || undefined} />
      </div>
      <Section title="Starting position"><p>{ex.start}</p></Section>
      <Section title="Step by step"><ol className="list-decimal space-y-1.5 pl-5">{ex.steps.map((s) => <li key={s}>{s}</li>)}</ol></Section>
      <Section title="Breathing"><p>{ex.breathing}</p></Section>
      {ex.mistakes.length > 0 && <Section title="Common mistakes"><ul className="list-disc space-y-1 pl-5">{ex.mistakes.map((s) => <li key={s}>{s}</li>)}</ul></Section>}
      <Section title="Safety"><ul className="list-disc space-y-1 pl-5">{ex.safety.map((s) => <li key={s}>{s}</li>)}</ul></Section>
      {(ex.easier || ex.harder) && (
        <Section title="Make it easier or harder">
          {ex.easier && <p><span className="font-semibold">Easier:</span> {ex.easier}</p>}
          {ex.harder && <p className="mt-1"><span className="font-semibold">Harder:</span> {ex.harder}</p>}
        </Section>
      )}
      {alts.length > 0 && (
        <Section title="Alternatives (same muscles)">
          <div className="space-y-1.5">
            {alts.map((a) => (
              <div key={a.id} className="flex items-center gap-2 rounded-2xl bg-raised px-3 py-2">
                <button onClick={() => onAlt(a)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-semibold">{a.name}</span>
                  <span className="block truncate text-xs text-silver">{a.equipment.map((e) => EQUIP_NAMES[e]).join(', ')} · {LEVEL_NAMES[a.level]}</span>
                </button>
                {onUse && <button onClick={() => onUse(a)} className="chip !h-8 shrink-0 !px-3 text-[13px]">Use instead</button>}
              </div>
            ))}
          </div>
        </Section>
      )}
      <AvoidToggle name={ex.name} />
      <p className="rounded-2xl bg-raised px-4 py-3 text-xs leading-snug text-silver">General fitness guidance, not medical advice — we can’t see your technique. If something hurts, stop that exercise and get it checked by a doctor or physiotherapist.</p>
    </div>
  );
}

/** Leave an exercise out of new plans and swaps, or let it back in. */
function AvoidToggle({ name }: { name: string }) {
  const settings = useStore((s) => s.settings), list = settings.avoidExercises ?? [], updateSettings = useStore((s) => s.updateSettings), on = list.includes(name);
  const today = todayKey(), until = restedUntil(settings, name, today);
  const rest = (day: string | null) => { haptic(); updateSettings({ restExercises: restExercise(settings, name, day, today) }); toast(day ? `${name} is resting for 2 weeks` : `${name} can be suggested again`); };
  return <div className="flex flex-wrap gap-2"><button role="switch" aria-checked={on} onClick={() => { haptic(); updateSettings({ avoidExercises: on ? list.filter((x) => x !== name) : [...list, name] }); toast(on ? `${name} can be suggested again` : `${name} won’t be suggested`); }} className={cx('chip !h-11', on && 'chip-on')} data-testid="avoid-exercise">{on ? 'Not suggested · tap to allow' : 'Don’t suggest this exercise'}</button>
    {!on && <button role="switch" aria-checked={!!until} onClick={() => rest(until ? null : addDays(today, 14))} className={cx('chip !h-11', until && 'chip-on')} data-testid="rest-exercise">{until ? `Resting until ${formatDay(until, { day: 'numeric', month: 'short' })}` : 'Rest it for 2 weeks'}</button>}
  </div>;
}

const Fact = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <div className="rounded-2xl bg-raised px-3 py-2"><p className="text-[12px] font-bold uppercase tracking-wide text-dim">{label}</p><p className="font-semibold">{value}</p>{sub && <p className="text-xs text-silver">{sub}</p>}</div>
);
const Section = ({ title, children }: { title: string; children: React.ReactNode }) => <section><h3 className="mb-1 text-[15px] font-bold">{title}</h3>{children}</section>;

/** The person's saved workout preferences (equipment and level), for suggesting alternatives. */
export function usePrefs(): { equipment?: Equip[]; maxLevel?: Level } {
  try {
    const p = JSON.parse(localStorage.getItem('nutivili-workout-prefs') ?? 'null') as { equipment?: Equip[]; level?: string } | null;
    return { equipment: p?.equipment?.length ? p.equipment : undefined, maxLevel: p?.level === 'beginner' ? 2 : undefined };
  } catch { return {}; }
}
