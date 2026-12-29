import { useEffect, useRef, useState } from 'react';
import { NotebookPen } from 'lucide-react';
import { useStore } from '@/store/useStore';

/**
 * A note about a day or one meal, kept apart from the food so it never changes any numbers.
 * Saved when the person leaves the box (and when the screen closes), then synced like the diary.
 */
export function DayNote({ noteKey, label, placeholder }: { noteKey: string; label: string; placeholder: string }) {
  const saved = useStore((s) => s.dayNotes?.[noteKey]?.text ?? '');
  const setDayNote = useStore((s) => s.setDayNote);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(saved);
  const live = useRef({ key: noteKey, text: saved, dirty: false });
  useEffect(() => { setText(saved); live.current = { key: noteKey, text: saved, dirty: false }; }, [noteKey, saved]);
  useEffect(() => setOpen(false), [noteKey]);
  // Leaving the screen (or closing the app) with the box still open keeps what was typed.
  useEffect(() => {
    const keep = () => { const n = live.current; if (n.dirty) { n.dirty = false; setDayNote(n.key, n.text); } };
    window.addEventListener('pagehide', keep);
    return () => { window.removeEventListener('pagehide', keep); keep(); };
  }, [noteKey, setDayNote]);
  const save = () => { live.current.dirty = false; setDayNote(noteKey, text); setOpen(false); };
  if (!open) {
    return saved ? (
      <button onClick={() => setOpen(true)} className="flex w-full items-start gap-2 rounded-2xl bg-raised px-3 py-2.5 text-left text-[14px]" aria-label={`Change ${label.toLowerCase()}`} data-testid={`note-${noteKey}`}>
        <NotebookPen size={15} className="mt-0.5 shrink-0 text-accent" /><span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{saved}</span>
      </button>
    ) : (
      <button onClick={() => setOpen(true)} className="flex min-h-10 items-center gap-1.5 px-1 text-[13px] font-semibold text-silver" data-testid={`note-${noteKey}`}><NotebookPen size={14} /> {label}</button>
    );
  }
  return (
    <div className="rounded-2xl bg-raised p-3" data-testid={`note-edit-${noteKey}`}>
      <textarea autoFocus rows={3} maxLength={1000} value={text} aria-label={label} placeholder={placeholder} onBlur={save}
        onChange={(e) => { setText(e.target.value); live.current = { key: noteKey, text: e.target.value, dirty: true }; }}
        className="w-full resize-none bg-transparent text-[17px] outline-none placeholder:text-dim" />
      <div className="mt-1 flex items-center justify-between"><span className="text-[13px] text-dim">Saves by itself. Clear it to remove the note.</span><button onClick={save} className="chip chip-on !h-9 !px-4 text-[13px]">Done</button></div>
    </div>
  );
}
