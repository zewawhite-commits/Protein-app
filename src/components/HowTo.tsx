import { useEffect, useState } from 'react';
import { loadExercises, type Exercise } from '@/lib/exerciseDb';
import { getJson } from '@/lib/getJson';
import { howTo, inSteps, sentences, type HowTo } from '@/lib/exerciseHowTo';

/** Set-up, then numbered steps, from the plain written instructions. */
export function StepsOnly({ raw }: { raw: string[] }) {
  const s = inSteps(raw);
  return (
    <div className="text-[14px] leading-relaxed" data-testid="how-to">
      <p className="mt-2 font-bold">Starting position</p><GetReady text={s.start} />
      <p className="mt-2.5 font-bold">Step by step</p>
      <ol className="mt-1.5 space-y-2">{s.steps.map((x, i) => <li key={i} className="flex gap-2.5"><span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface text-[13px] font-bold">{i + 1}</span><span>{x}</span></li>)}</ol>
    </div>
  );
}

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

/** A long set-up is easier to follow one line at a time. */
function GetReady({ text }: { text: string }) {
  const lines = sentences([text]);
  return lines.length < 3 ? <p className="mt-1">{text}</p> : <ul className="mt-1 list-disc space-y-1 pl-5">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>;
}

/** The written how-to: starting position, steps, breathing, how much, common mistakes and beginner tips. */
export function HowToPanel({ h, compact = false }: { h: HowTo; compact?: boolean }) {
  const H = ({ children }: { children: React.ReactNode }) => <h3 className={compact ? 'mt-2.5 text-[14px] font-bold' : 'mt-5 text-[17px] font-bold'}>{children}</h3>;
  const text = compact ? 'text-[14px] leading-relaxed' : 'text-[15px] leading-relaxed';
  return (
    <div className={text} data-testid="how-to">
      <H>Starting position</H>
      <GetReady text={h.start} />
      <H>Step by step</H>
      <ol className="mt-1.5 space-y-2">{h.steps.map((s, i) => <li key={i} className="flex gap-2.5"><span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface text-[13px] font-bold">{i + 1}</span><span>{s}</span></li>)}</ol>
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
export function HowToByName({ name, id, compact }: { name: string; /** Its number in the big workout library, for names the app doesn't carry. */ id?: number; compact?: boolean }) {
  const ex = useExerciseByName(name);
  const [far, setFar] = useState<string[] | null>(null);
  useEffect(() => {
    if (ex || id == null) { setFar(null); return; }
    let live = true;
    getJson<{ instructions?: string[] }>(`/api/workouts?exercise=${id}`).then((x) => { if (live && x.instructions?.length) setFar(x.instructions); }, () => undefined);
    return () => { live = false; };
  }, [ex, id]);
  if (ex) return <HowToPanel h={howTo(ex)} compact={compact} />;
  return far ? <StepsOnly raw={far} /> : <p className="mt-2 text-[14px] text-silver">No written steps for this one. Open “Alternatives and safety” for a similar exercise that has them.</p>;
}
