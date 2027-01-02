import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { onAsk } from '@/lib/aiOk';
import { haptic } from './fx';
import { Sheet } from './ui';

/** Asks once, before anything personal goes to the AI, saying exactly what is sent and to whom. */
export function AiPermission() {
  const answer = useRef<((ok: boolean) => void) | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const off = onAsk((a) => { answer.current = a; setOpen(true); });
    return () => { off(); answer.current?.(false); answer.current = null; };
  }, []);
  const say = (ok: boolean) => { haptic(); setOpen(false); answer.current?.(ok); answer.current = null; };
  return (
    <Sheet open={open} onClose={() => say(false)} title="Can Nutivili use AI?">
      <div data-testid="ai-permission">
        <p className="text-[16px]">Scans, Coach and plans are answered by Claude, an AI made by a company called <b>Anthropic</b>. To answer, we send them:</p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[16px]">
          <li>The photo, words or post you choose to send</li>
          <li>For Coach and plans: your first name, age, sex, weight, goals, allergies, and what you’ve logged lately</li>
        </ul>
        <p className="mt-3 text-[15px] text-silver">Your email is never sent. You can change this any time in Settings, under Privacy. <Link to="/privacy" onClick={() => say(false)} className="font-semibold text-accent">Privacy policy</Link></p>
        <button onClick={() => say(true)} className="btn-primary mt-5 w-full">Allow</button>
        <button onClick={() => say(false)} className="btn-ghost mt-2 w-full">Not now</button>
      </div>
    </Sheet>
  );
}
