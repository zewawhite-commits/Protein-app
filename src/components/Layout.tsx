import { UpgradePrompt } from './UpgradePrompt';
import { Logo } from './Logo';
import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogMenu } from './LogMenu';
import { BarChart3, Camera, House, MessageCircle, Plus, UserRound, Users, Utensils } from 'lucide-react';
import { cx } from './ui';
import { BrandName } from './fx';

/** Bottom bar: Home, Feed, Coach, Progress, Profile, with the + raised in an arch above Coach. Home's header keeps only the streak and notifications. */
const tabs = [
  { to: '/', label: 'Home', icon: House },
  { to: '/feed', label: 'Feed', icon: Users },
  { to: '/coach', label: 'Coach', icon: MessageCircle },
  { to: '/insights', label: 'Progress', icon: BarChart3 },
  { to: '/profile', label: 'Profile', icon: UserRound },
] as const;
const sideTabs = [tabs[0], { to: '/search?db=1', label: 'Food', icon: Utensils }, ...tabs.slice(1)] as const;

/**
 * Phones: content column + floating bottom bar. Tablets: wider column.
 * Laptops/desktops (lg+): fixed side menu and a wide content area.
 */
export function Layout({ loading }: { loading?: React.ReactNode }) {
  const nav = useNavigate();
  const loc = useLocation();
  const day = new URLSearchParams(loc.search).get('date');
  const q = day ? `?date=${day}` : '';
  const [menu, setMenu] = useState(false);
  // The + tucks away while you scroll down, so it isn't in the way, and comes back when you stop or scroll up.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    setTucked(false);
    let last = window.scrollY;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const on = () => {
      const y = window.scrollY;
      clearTimeout(idle);
      idle = setTimeout(() => setTucked(false), 700);
      if (y < 24) { setTucked(false); last = y; } else if (Math.abs(y - last) > 10) { setTucked(y > last); last = y; }
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => { clearTimeout(idle); window.removeEventListener('scroll', on); };
  }, [loc.pathname]);
  // A new screen starts at the top (going back still restores where you were, via the browser).
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <div className="relative min-h-dvh">
      {/* Side menu (large screens) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line/60 bg-surface px-4 py-6">
        <div className="flex items-center gap-2.5 px-3">
          <Logo size={30} />
          <BrandName className="text-xl" />
        </div>
        <button onClick={() => nav(`/add${q}`)} className="btn-primary mt-8 w-full !h-12"><Plus size={18} /> Add food</button>
        <button onClick={() => nav(`/snap${q}`)} className="btn-ghost mt-2 w-full !h-12"><Camera size={18} /> Scan food</button>
        <nav className="mt-8 flex flex-col gap-1" aria-label="Main">
          {sideTabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.to === '/'}
              className={({ isActive }) => cx('flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-medium transition', isActive ? 'bg-raised text-ink' : 'text-silver hover:bg-raised/60')}
            >
              <t.icon size={20} />
              {t.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="relative mx-auto max-w-lg px-5 pb-nav">
        <Suspense fallback={loading}><Outlet /></Suspense>
      </main>
      <UpgradePrompt />

      {/* Bottom bar (phones and tablets) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-40 bg-gradient-to-t from-bg via-bg/80 to-transparent" />
      <nav
        className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-lg items-center gap-3 px-3 min-[380px]:px-5"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}
        aria-label="Main"
      >
        <div className="card relative flex h-[68px] flex-1 items-center justify-around !rounded-full px-1">
          {/* Raised arch in the bar's own colour, holding the + above Coach. */}
          <svg aria-hidden width="140" height="68" viewBox="0 0 140 68" className={cx('nav-arch pointer-events-none absolute left-1/2 -translate-x-1/2 transition duration-200', tucked && 'translate-y-6 opacity-0')} style={{ bottom: 'calc(100% - 1px)' }}>
            <path d="M0 68 L24.8 68 A12 12 0 0 0 35.9 51.35 A37 37 0 1 1 104.1 51.35 A12 12 0 0 0 115.2 68 L140 68 Z" fill="rgb(var(--surface))" />
            <path d="M24.8 68 A12 12 0 0 0 35.9 51.35 A37 37 0 1 1 104.1 51.35 A12 12 0 0 0 115.2 68" fill="none" className="nav-arch-edge" strokeWidth="1" />
          </svg>
          <button
            onClick={() => setMenu(true)}
            onFocus={() => setTucked(false)}
            className={cx('absolute left-1/2 grid h-[58px] w-[58px] -translate-x-1/2 place-items-center rounded-full bg-primary text-on-primary transition duration-200 active:scale-95', tucked && 'pointer-events-none translate-y-10 scale-50 opacity-0')}
            style={{ bottom: 'calc(100% + 2px)', boxShadow: '0 10px 26px -8px rgb(var(--primary) / 0.55)' }}
            aria-label="Log food"
            data-testid="nav-plus"
          >
            <Plus size={28} strokeWidth={2.6} />
          </button>
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.to === '/'}
              data-testid={`nav-${t.label.toLowerCase()}`}
              // Coach sits under the raised +: nudged lower so it has room to breathe.
              className={({ isActive }) => cx('flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[12px] font-semibold transition min-[380px]:text-[13px]', t.to === '/coach' && 'translate-y-[6px]', isActive ? 'text-ink' : 'text-dim')}
            >
              {({ isActive }) => (
                <>
                  <t.icon size={22} strokeWidth={isActive ? 2.5 : 2} fill={isActive && t.to === '/' ? 'currentColor' : 'none'} fillOpacity={0.12} />
                  <span>{t.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
      <LogMenu open={menu} onClose={() => setMenu(false)} date={day ?? undefined} />
    </div>
  );
}
