import { backupToday } from './lib/backups';
import { lazy, Suspense, useEffect } from 'react';
import { refreshPremium } from './lib/premium';
import { captureInvite, usePerksSync } from './lib/perks';
import { useAdaptiveTarget } from './components/ProgressTop';

captureInvite();
import { useCloudSync } from './lib/account';
import { getAuthDraft, pendingEmail } from './lib/gate';
import { Confetti, Toaster } from './components/fx';
import { UpdateBanner } from './components/UpdateBanner';
import { useMealReminders } from './components/Notifications';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useStore } from './store/useStore';
import { useThemeSync } from './lib/hooks';
import { Layout } from './components/Layout';
import { VerifyGate } from './components/VerifyGate';
import { NetStatus } from './components/NetStatus';
import { ResumeRoute } from './lib/resume';
import Today from './pages/Today';
import AddFood from './pages/AddFood';
import History from './pages/History';
import Goals from './pages/Goals';
const Cycle = lazy(() => import('./pages/Cycle'));
const Grocery = lazy(() => import('./pages/Grocery'));
const SearchPage = lazy(() => import('./pages/Search'));
import Profile from './pages/Profile';
import Onboarding from './pages/Onboarding';

const Insights = lazy(() => import('./pages/Insights'));
const NutrientsPage = lazy(() => import('./pages/NutrientsPage'));
const ReportsPage = lazy(() => import('./pages/Reports'));
const Plants = lazy(() => import('./pages/Plants'));
const Streak = lazy(() => import('./pages/Streak'));
const Recipes = lazy(() => import('./pages/Recipes'));
const MyItem = lazy(() => import('./pages/MyItem'));
const MealBuilder = lazy(() => import('./pages/MealBuilder'));
const Admin = lazy(() => import('./pages/Admin'));
const Owner = lazy(() => import('./pages/Owner'));
const Landing = lazy(() => import('./pages/Landing'));
const Snap = lazy(() => import('./pages/Snap'));
const Premium = lazy(() => import('./pages/Premium'));
const Coach = lazy(() => import('./pages/Coach'));
const Barcode = lazy(() => import('./pages/Barcode'));
const Groups = lazy(() => import('./pages/Groups'));
const RecipeBuilder = lazy(() => import('./pages/RecipeBuilder'));
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })));
const Refunds = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Refunds })));
const Credits = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Credits })));
const Help = lazy(() => import('./pages/Help'));
const Routines = lazy(() => import('./pages/Routines'));
const Messages = lazy(() => import('./pages/Messages'));
const PrivacySettings = lazy(() => import('./pages/PrivacySettings'));
const LiveWorkout = lazy(() => import('./pages/LiveWorkout'));
const Train = lazy(() => import('./pages/Train'));
const SharedRecipePage = lazy(() => import('./pages/SharedRecipePage'));
const PhoneFrame = lazy(() => import('./components/PhoneFrame'));
const Feed = lazy(() => import('./pages/Groups').then((m) => ({ default: m.CommunityFeedPage })));

/** True inside the phone frame shown on computers (the app runs in an iframe there). */
const IN_FRAME = (() => { try { return window.self !== window.top; } catch { return true; } })();
/** A computer with a mouse and a big enough window: show the app inside a life-size iPhone. */
const DESKTOP_FRAME = (() => {
  try {
    if (IN_FRAME || new URLSearchParams(location.search).has('noframe')) return false;
    return window.matchMedia('(min-width: 900px) and (min-height: 520px) and (hover: hover) and (pointer: fine)').matches && !window.matchMedia('(display-mode: standalone)').matches;
  } catch { return false; }
})();

export default function App() {
  return DESKTOP_FRAME ? <DesktopShell /> : <AppInner />;
}

/** On a computer: the website stays a normal wide website; the app itself opens inside the phone frame. */
function DesktopShell() {
  const path = useLocation().pathname;
  const profile = useStore((s) => s.profile);
  const website = path === '/' && (profile ? websiteFirst() : showWebsite(null));
  useEffect(() => { document.documentElement.dataset.accent = 'green'; document.documentElement.dataset.text = 'md'; }, []);
  if (website) return <Suspense fallback={null}><Landing signedIn={!!profile} /></Suspense>;
  // Pages made for reading on any screen stay full width.
  if (path === '/r' || (!profile && (path === '/privacy' || path === '/terms' || path === '/refunds'))) return <AppInner />;
  return <Suspense fallback={null}><PhoneFrame /></Suspense>;
}

function AppInner() {
  useThemeSync();
  useEffect(() => { void refreshPremium(); }, []);
  // A daily copy of the data on this device, for restoring after a mistake.
  useEffect(() => { const t = setTimeout(() => void backupToday(), 4000); return () => clearTimeout(t); }, []);
  const session = useCloudSync();
  usePerksSync();
  useMealReminders();
  useAdaptiveTarget();
  const profile = useStore((s) => s.profile);
  // Legal pages open from the welcome screen too, before a profile exists.
  const path = useLocation().pathname;
  const website = !IN_FRAME && path === '/' && (profile ? websiteFirst() : showWebsite(session));
  // Inside the phone frame: keep the browser's address bar on the page shown, so a refresh stays there.
  const search = useLocation().search;
  useEffect(() => { if (IN_FRAME) try { window.top!.history.replaceState(null, '', path + search); } catch { /* not allowed */ } }, [path, search]);
  // Once this tab shows the app (or sign-up), Home stays the app — signing in never bounces to the website.
  useEffect(() => { if (!website) try { sessionStorage.setItem(IN_APP, '1'); } catch { /* storage blocked */ } }, [website]);
  // Pink is a choice inside the app only: the website and the sign-up screens are always green.
  const accent = useStore((s) => s.settings.accent ?? 'green');
  useEffect(() => { document.documentElement.dataset.accent = website || !profile ? 'green' : accent; }, [website, profile, accent]);
  // Bigger text, a choice inside the app (the website keeps its own size).
  const textSize = useStore((s) => s.settings.textSize ?? 'md');
  useEffect(() => { document.documentElement.dataset.text = website || !profile ? 'md' : textSize; }, [website, profile, textSize]);
  if (!profile && (path === '/privacy' || path === '/terms' || path === '/refunds')) return <Suspense fallback={null}>{path === '/privacy' ? <Privacy /> : path === '/terms' ? <Terms /> : <Refunds />}</Suspense>;
  // Prices are visible before sign-up, so nobody meets a surprise paywall.
  if (!profile && path === '/premium') return <Suspense fallback={null}><Toaster /><Premium /></Suspense>;
  if (path === '/r') return <Suspense fallback={null}><Toaster /><SharedRecipePage /></Suspense>;
  // The public website for visitors: not signed in, nothing started, opened in a browser (the installed app goes straight in).
  if (website) return <Suspense fallback={null}><Landing signedIn={!!profile} /></Suspense>;
  if (!profile) return <Onboarding />;
  return (
    <Suspense fallback={null}>
      <Toaster />
      <UpdateBanner />
      <Confetti />
      <VerifyGate />
      <NetStatus />
      <ResumeRoute />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Today />} />
          <Route path="history" element={<History />} />
          <Route path="food" element={<Navigate to="/add" replace />} />
          <Route path="insights" element={<Insights />} />
          <Route path="insights/history" element={<Navigate to="/insights?tab=history" replace />} />
          <Route path="planner" element={<Navigate to="/coach?view=plan&sub=week" replace />} />
          <Route path="coach" element={<Coach />} />
          <Route path="groups" element={<Groups />} />
          <Route path="feed" element={<Feed />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Profile mode="settings" />} />
          <Route path="admin" element={<Admin />} />
        </Route>
        <Route path="snap" element={<Snap />} />
        <Route path="barcode" element={<Barcode />} />
        <Route path="premium" element={<Premium />} />
        <Route path="recipe" element={<RecipeBuilder />} />
        <Route path="plants" element={<Plants />} />
        <Route path="streak" element={<Streak />} />
        <Route path="recipes" element={<Recipes />} />
        <Route path="my/:id" element={<MyItem />} />
        <Route path="meal" element={<MealBuilder />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route path="refunds" element={<Refunds />} />
        <Route path="credits" element={<Credits />} />
        <Route path="help" element={<Help />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="routines" element={<Routines />} />
        <Route path="workout" element={<LiveWorkout />} />
        <Route path="train" element={<Train />} />
        <Route path="goals" element={<Goals />} />
        <Route path="nutrients" element={<NutrientsPage />} />
        <Route path="wellness/cycle" element={<Cycle />} />
        <Route path="grocery" element={<Grocery />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="owner" element={<Owner />} />
        <Route path="messages" element={<Messages />} />
        <Route path="privacy-settings" element={<PrivacySettings />} />
        <Route path="add" element={<div className="mx-auto max-w-lg px-5 pb-16"><AddFood /></div>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

/** The app has been opened in this tab (any app screen, or "Open the app" on the website). */
export const IN_APP = 'nutivili-in-app';
const isInstalled = () => { try { return window.matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone; } catch { return false; } };
/**
 * nutivili.com in a browser shows the website first, even for people who already use the app
 * (they get an "Open the app" button). The installed app, and a tab already in the app, go straight in.
 */
function websiteFirst(): boolean {
  if (isInstalled()) return false;
  try { return sessionStorage.getItem(IN_APP) !== '1'; } catch { return false; }
}

function showWebsite(session: unknown): boolean {
  if (session) return false;
  try {
    if (window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone) return false;
    if (getAuthDraft() || pendingEmail() || localStorage.getItem('nutivili-onboarding')) return false;
  } catch { /* storage blocked: show the website */ }
  return true;
}
