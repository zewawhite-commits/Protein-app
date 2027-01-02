import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { BackButton } from '@/components/BackHeader';
import { OwnerFoods } from '@/components/OwnerFoods';
import { OwnerReports } from '@/components/OwnerReports';
import { OwnerStats } from '@/components/OwnerStats';
import { AiCosts } from '@/components/AiCosts';
import { PhotoReview } from '@/components/PhotoReview';
import { ScanTest } from '@/components/ScanTest';
import { DishCoverage } from '@/components/DishCoverage';
import { fetchUsage } from '@/lib/premium';

/** The owner's dashboard: sign-ups, retention, AI costs, revenue and margin. Only for emails in ADMIN_EMAILS (checked on the server). */
export default function Owner() {
  const [admin, setAdmin] = useState<boolean | null>(null);
  useEffect(() => { void fetchUsage().then((u) => setAdmin(!!u?.admin)).catch(() => setAdmin(false)); }, []);
  return (
    <div className="mx-auto max-w-lg px-5 pb-16">
      <header className="pt-safe flex items-center gap-3 pb-4">
        <BackButton to="/settings" />
        <h1 className="page-title">Owner dashboard</h1>
      </header>
      {admin === false && <p className="card p-5 text-sm leading-relaxed text-silver">This page is only for the app owner. Sign in with the email you put in <b className="text-ink">ADMIN_EMAILS</b> in Vercel (Settings → Environment Variables), then open it again.</p>}
      {admin && <><ScanTest /><Link to="/library/manage" className="mb-5 mt-4 flex h-14 items-center justify-between border-b border-line text-[16px] font-semibold" data-testid="edit-library">Edit the Wellness Library<ChevronRight size={18} className="text-dim" /></Link><OwnerReports /><OwnerFoods /><OwnerStats /><AiCosts /><DishCoverage /><PhotoReview /></>}
      {admin === null && <p className="text-sm text-silver">Loading…</p>}
    </div>
  );
}
