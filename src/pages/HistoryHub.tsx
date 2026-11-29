import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { EverythingElse } from './History';

/** History, its own page (opened from the top of Progress): food diary, saved meals, workouts, meal plans, recipes, coach chats, reports. */
export default function HistoryHub() {
  const nav = useNavigate();
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-28">
      <header className="pt-safe flex items-center gap-3 pb-2">
        <button onClick={() => (history.length > 1 ? nav(-1) : nav('/insights'))} className="grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="text-[26px] font-extrabold tracking-tight">History</h1>
      </header>
      <EverythingElse title="" onProgress />
    </div>
  );
}
