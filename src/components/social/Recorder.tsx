import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { MAX_VOICE_S, audioFrom, canRecord, startRecording } from '@/lib/media';
import { clock } from '@/lib/postKinds';
import type { NewMedia } from '@/lib/social';
import { cx } from '../ui';
import { haptic } from '../fx';

/** Record a voice note, or choose an audio file. Used for posts and messages. */
export function Recorder({ onDone }: { onDone: (m: NewMedia) => void }) {
  const rec = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null), file = useRef<HTMLInputElement>(null), gone = useRef(false), done = useRef(onDone); done.current = onDone;
  const [on, setOn] = useState(false), [s, setS] = useState(0), [note, setNote] = useState('');
  useEffect(() => { gone.current = false; return () => { gone.current = true; rec.current?.cancel(); }; }, []);
  const stop = async () => { const r = rec.current; rec.current = null; setOn(false); if (r) try { done.current(await r.stop()); } catch (e) { setNote((e as Error).message); } };
  useEffect(() => {
    if (!on) return;
    const t0 = Date.now(), t = setInterval(() => { const n = (Date.now() - t0) / 1000; setS(n); if (n >= MAX_VOICE_S) void stop(); }, 250);
    return () => clearInterval(t);
  }, [on]);
  const start = async () => {
    setNote('');
    try { const r = await startRecording(); if (gone.current) return r.cancel(); rec.current = r; setS(0); setOn(true); haptic(); } catch (e) { setNote((e as Error).message); }
  };
  return (
    <div className="pb-2 text-center" data-testid="recorder">
      <p className="num text-[34px] font-bold" role="timer">{clock(s) || '0:00'}</p>
      <p className="text-[14px] text-silver">{on ? 'Recording. Tap to finish.' : `Up to ${MAX_VOICE_S / 60} minutes`}</p>
      {canRecord() && <button onClick={() => void (on ? stop() : start())} className={cx('mx-auto mt-5 grid h-20 w-20 place-items-center rounded-full text-white transition active:scale-95', on ? 'bg-danger' : 'bg-primary !text-on-primary')} aria-label={on ? 'Finish recording' : 'Start recording'}>{on ? <Square size={26} fill="currentColor" /> : <Mic size={30} />}</button>}
      {note && <p className="mt-4 text-[14px] text-danger" role="alert">{note}</p>}
      {!on && <button onClick={() => file.current?.click()} className="mt-5 h-11 text-[15px] font-semibold text-accent">Choose an audio file</button>}
      <input ref={file} type="file" accept="audio/*" hidden data-testid="file-audio" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) audioFrom(f).then(onDone, (x: Error) => setNote(x.message)); }} />
    </div>
  );
}
