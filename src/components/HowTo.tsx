import { useEffect, useState } from 'react';
import { loadExercises, type Exercise } from '@/lib/exerciseDb';
import { howTo, type HowTo } from '@/lib/exerciseHowTo';

/** The exercise (library or database) with this name, once the library has loaded. */
export function useExerciseByName(name: string | null | undefined): Exercise | null {
  const [ex, setEx] = useState<Exercise | null>(null);
  useEffect(() => {
    let live = true;
    if (!name) { setEx(null); return; }
    loadExercises().then((all) => { if (live) setEx(all.find((e) => e.name.toLowerCase() === name.toLowerCase()) ?? null); }, () => undefined);
    return () => { live = false; };
  }, [name]);
  return ex;
}

/** The written how-to: starting position, steps, breathing, how much, common mistakes and beginner tips. */
export function HowToPanel({ h, compact = false }: { h: HowTo; compact?: boolean }) {
  const H = ({ children }: { children: React.ReactNode }) => <h3 className={compact ? 'mt-2.5 text-[14px] font-bold' : 'mt-5 text-[17px] font-bold'}>{children}</h3>;
  const text = compact ? 'text-[14px] leading-relaxed' : 'text-[15px] leading-relaxed';
  return (
    <div className={text} data-testid="how-to">
      <H>Starting position</H>
      <p className="mt-1">{h.start}</p>
      <H>Step by step</H>
      <ol className="mt-1.5 space-y-2">{h.steps.map((s, i) => <li key={i} className="flex gap-2.5"><span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface text-[12px] font-bold">{i + 1}</span><span>{s}</span></li>)}</ol>
      <H>Breathing</H>
      <p className="mt-1">{h.breathing}</p>
      <H>How many</H>
      <p className="mt-1">{h.dose}</p>
      <H>Common mistakes</H>
      <ul className="mt-1 list-disc space-y-1 pl-5">{h.mistakes.map((m) => <li key={m}>{m}</li>)}</ul>
      <H>Beginner tips</H>
      <ul className="mt-1 list-disc space-y-1 pl-5">{h.tips.map((m) => <li key={m}>{m}</li>)}</ul>
    </div>
  );
}

/** How-to for an exercise known only by name (live workouts, routines). Nothing shown for unknown names. */
export function HowToByName({ name, compact }: { name: string; compact?: boolean }) {
  const ex = useExerciseByName(name);
  return ex ? <HowToPanel h={howTo(ex)} compact={compact} /> : null;
}
