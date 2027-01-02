import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck } from 'lucide-react';
import { BackHeader } from '@/components/BackHeader';
import { Empty, cx } from '@/components/ui';
import { goBack } from '@/lib/back';
import { fetchFixes, myReports, stateOf } from '@/lib/foodFixes';

const SAY = { waiting: 'Waiting to be checked', corrected: 'Corrected for everyone', checked: 'Checked: the numbers match its source' };

/** The foods this person has reported, and what came of each. */
export default function FoodReports() {
  const nav = useNavigate();
  const [list, setList] = useState(myReports);
  useEffect(() => { void fetchFixes(Date.now(), true).then(() => setList(myReports())); }, []);
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16" data-testid="food-reports">
      <BackHeader title="Food corrections" onBack={() => goBack(nav, '/settings')} />
      <p className="text-[15px] text-silver">Open any food and tap “Report it” when its numbers look wrong. Every report is checked before anything changes, and food already in your diary keeps its numbers.</p>
      {list.length === 0 ? <div className="mt-8"><Empty icon={<ClipboardCheck size={24} />} title="Nothing reported yet" /></div> : (
        <ul className="mt-5 divide-y divide-line">{list.map((r) => { const s = stateOf(r); return (
          <li key={r.id} className="py-3.5"><p className="font-semibold">{r.name}</p><p className={cx('text-[14px]', s === 'waiting' ? 'text-silver' : 'font-semibold text-accent')}>{SAY[s]}</p></li>); })}</ul>
      )}
    </div>
  );
}
