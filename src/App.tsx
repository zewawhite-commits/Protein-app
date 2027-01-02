import { AiPermission } from '@/components/AiPermission';
import { useKeyboard } from '@/lib/keyboard';
import { backupToday } from './lib/backups';
import { lazy, Suspense, useEffect } from 'react';
import { refreshPremium } from './lib/premium';
import { captureInvite, usePerksSync } from './lib/perks';
import { useAdaptiveTarget } from './components/ProgressTop';

captureInvite();
import { useCloudSync } from './lib/account';
import { getAuthDraft, pendingEmail } from './lib/gate';
import { Confetti, Toaster, toast } from './components/fx';
import { UpdateBanner } from './components/UpdateBanner';
import { useMealReminders } from './components/Notifications';
import { useRepeatLists } from './lib/repeatLists';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useStore } from './store/useStore';
import { useThemeSync } from './lib/hooks';
import { Layout } from './components/Layout';
import { VerifyGate } from './components/VerifyGate';
import { NetStatus } from './components/NetStatus';
import { watchTwice } from './lib/twice';
import { loadFixes } from './lib/foodFixes';
import { ResumeRoute } from './lib/resume';
import { useActivitySync } from './lib/activitySync';
import Today from './pages/Today';
import AddFood from './pages/AddFood';
// The screens people open next: fetched as soon as Home is up, so tapping one never waits.
const next = { History: () => import('./pages/History'), Goals: () => import('./pages/Goals'), Profile: () => import('./pages/Profile') };
const History = lazy(next.History), Goals = lazy(next.Goals), Profile = lazy(next.Profile);
const Settings = lazy(() => import('./pages/Settings'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const Cycle = lazy(() => import('./pages/Cycle'));
const Grocery = lazy(() => import('./pages/Grocery'));
const SearchPage = lazy(() => import('./pages/Search'));

const Insights = lazy(() => import('./pages/Insights'));
const NutrientsPage = lazy(() => import('./pages/NutrientsPage'));
const Library = lazy(() => import('./pages/Library'));
const LibraryManage = lazy(() => import('./pages/LibraryManage'));
const LibraryEdit = lazy(() => import('./pages/LibraryManage').then((m) => ({ default: m.LibraryEdit })));
const GuidePage = lazy(() => import('./pages/Library').then((m) => ({ default: m.GuidePage })));
const AllNutrients = lazy(() => import('./pages/AllNutrients'));
const ReportsPage = lazy(() => import('./pages/Reports'));
const Plants = lazy(() => import('./pages/Plants'));
const Streak = lazy(() => import('./pages/Streak'));
const Notifications = lazy(() => import('./pages/Notifications'));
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
const RecipeBuilder = lazy(() => import('./pages/RecipeBuilder'));
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })));
const Refunds = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Refunds })));
const Credits = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Credits })));
const Help = lazy(() => import('./pages/Help'));
const Routines = lazy(() => import('./pages/Routines'));
const Messages = lazy(() => import('./pages/Messages'));
const FoodReports = lazy(() => import('./pages/FoodReports'));
const PrivacySettings = lazy(() => import('./pages/PrivacySettings'));
const LiveWorkout = lazy(() => import('./pages/LiveWorkout'));
const Train = lazy(() => import('./pages/Train'));
const SharedRecipePage = lazy(() => import('./pages/SharedRecipePage'));
const Feed = lazy(() => import('./pages/Feed'));
const MyPlans = lazy(() => import('./pages/MyPlans'));
const CreatePost = lazy(() => import('./pages/CreatePost')), PostPage = lazy(() => import('./pages/PostPage'));
const People = lazy(() => import('./pages/People')), Person = lazy(() => import('./pages/Person'));

/** While a screen's code loads: quiet shapes, never an empty page (index.html shows the logo before this). */
function Booting() {
  return (
    <div data-booting aria-busy="true" aria-label="Loading" className="mx-auto max-w-lg px-5 pt-[calc(env(safe-area-inset-top)+20px)]">
      <div className="h-8 w-40 rounded-full bg-raised" /><div className="mt-6 h-12 rounded-2xl bg-raised" />
      <div className="mt-4 h-28 rounded-[20px] bg-raised" /><div className="mt-4 h-28 rounded-[20px] bg-raised" />
    </div>
  );
}

export default function App() {
  useThemeSync();
  useKeyboard();
  useEffect(() => { void refreshPremium(); }, []);
  // A daily copy of the data on this device, for restoring after a mistake.
  useEffect(() => { const t = setTimeout(() => void backupToday(), 4000); return () => clearTimeout(t); }, []);
  useEffect(() => { const t = setTimeout(() => { for (const f of Object.values(next)) void f().catch(() => undefined); }, 1200); return () => clearTimeout(t); }, []);
  const session = useCloudSync();
  usePerksSync();
  useMealReminders();
  useRepeatLists();
  useActivitySync();
  useAdaptiveTarget();
  const profile = useStore((s) => s.profile);
  // Legal pages open from the welcome screen too, before a profile exists.
  const path = useLocation().pathname;
  const website = path === '/' && (profile ? websiteFirst() : showWebsite(session));
  // Once this tab shows the app (or sign-up), Home stays the app — signing in never bounces to the website.
  // Approved food corrections, once the first screen is settled.
  useEffect(() => { const t = setTimeout(() => void loadFixes(), 3000); return () => clearTimeout(t); }, []);
  useEffect(() => watchTwice((text, run) => toast(text, { action: { label: 'Undo', run } })), []);
  useEffect(() => { if (!website) try { sessionStorage.setItem(IN_APP, '1'); } catch { /* storage blocked */ } }, [website]);
  // Green is the main colour. The website and sign-up are always green; inside the app people can choose pink.
  const chosen = useStore((s) => s.settings.accent ?? 'green');
  const accent = website || !profile ? 'green' : chosen;
  useEffect(() => { document.documentElement.dataset.accent = accent; }, [accent]);
  // Bigger text, a choice inside the app (the website keeps its own size).
  const textSize = useStore((s) => s.settings.textSize ?? 'md');
  useEffect(() => { document.documentElement.dataset.text = website || !profile ? 'md' : textSize; }, [website, profile, textSize]);
  if (!profile && (path === '/privacy' || path === '/terms' || path === '/refunds')) return <Suspense fallback={<Booting />}>{path === '/privacy' ? <Privacy /> : path === '/terms' ? <Terms /> : <Refunds />}</Suspense>;
  // Prices are visible before sign-up, so nobody meets a surprise paywall.
  if (!profile && path === '/premium') return <Suspense fallback={<Booting />}><Toaster /><Premium /></Suspense>;
  if (path === '/r') return <Suspense fallback={<Booting />}><Toaster /><SharedRecipePage /></Suspense>;
  // The public website for visitors: not signed in, nothing started, opened in a browser (the installed app goes straight in).
  if (website) return <Suspense fallback={<Booting />}><Landing signedIn={!!profile} /></Suspense>;
  if (!profile) return <Suspense fallback={<Booting />}><Onboarding /></Suspense>;
  return (
    <Suspense fallback={<Booting />}>
      <Toaster />
      <UpdateBanner />
      <Confetti />
      <AiPermission />
      <VerifyGate />
      <NetStatus />
      <ResumeRoute />
      <Routes>
        <Route element={<Layout loading={<Booting />} />}>
          <Route index element={<Today />} />
          <Route path="history" element={<History />} />
          <Route path="food" element={<Navigate to="/add" replace />} />
          <Route path="insights" element={<Insights />} />
          <Route path="insights/history" element={<Navigate to="/insights?tab=history" replace />} />
          <Route path="planner" element={<Navigate to="/coach?view=plan&sub=week" replace />} />
          <Route path="coach" element={<Coach />} />
          <Route path="groups" element={<Navigate to="/feed" replace />} />
          <Route path="feed" element={<Feed />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="admin" element={<Admin />} />
        </Route>
        <Route path="snap" element={<Snap />} />
        <Route path="barcode" element={<Barcode />} />
        <Route path="premium" element={<Premium />} />
        <Route path="recipe" element={<RecipeBuilder />} />
        <Route path="plants" element={<Plants />} />
        <Route path="streak" element={<Streak />} />
        <Route path="notifications" element={<Notifications />} />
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
        <Route path="my-plans" element={<MyPlans />} />
        <Route path="workout" element={<LiveWorkout />} />
        <Route path="train" element={<Train />} />
        <Route path="goals" element={<Goals />} />
        <Route path="nutrients" element={<NutrientsPage />} />
        <Route path="all-nutrients" element={<AllNutrients />} />
        <Route path="library" element={<Library />} />
        <Route path="library/manage" element={<LibraryManage />} />
        <Route path="library/manage/:id" element={<LibraryEdit />} />
        <Route path="library/:id" element={<GuidePage />} />
        <Route path="wellness/cycle" element={<Cycle />} />
        <Route path="grocery" element={<Grocery />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="owner" element={<Owner />} />
        <Route path="messages" element={<Messages />} />
        <Route path="post/new" element={<CreatePost />} />
        <Route path="post/:id" element={<PostPage />} />
        <Route path="post/:id/edit" element={<CreatePost />} />
        <Route path="people" element={<People />} />
        <Route path="u/:who" element={<Person />} />
        <Route path="food-reports" element={<FoodReports />} />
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
