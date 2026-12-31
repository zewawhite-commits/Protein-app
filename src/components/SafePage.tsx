import { Component, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { report } from '@/lib/errors';

/** The code of a page couldn't be downloaded: usually a new version went live while the app was open. */
export const isMissingPage = (e: unknown) => /dynamically imported module|importing a module script failed|error loading dynamically|unable to preload/i.test(String((e as Error | undefined)?.message ?? e));
const RELOADED = 'nutivili-reloaded-at';
/** Unsaved drafts that could make the same fault happen again. Never the diary or anything saved. */
const DRAFTS = ['nutivili-ai-grocery'];

class Guard extends Component<{ at: string; children: ReactNode }, { error: unknown; at: string; tries: number }> {
  state = { error: null as unknown, at: this.props.at, tries: 0 };
  static getDerivedStateFromError(error: unknown) { return { error: error ?? new Error('Unknown') }; }
  // Going to another page always starts clean.
  static getDerivedStateFromProps(p: { at: string }, s: { at: string }) { return p.at === s.at ? null : { at: p.at, error: null, tries: 0 }; }
  componentDidCatch(error: unknown) {
    if (isMissingPage(error) && navigator.onLine) {
      try {
        if (Date.now() - Number(sessionStorage.getItem(RELOADED) ?? 0) > 60_000) { sessionStorage.setItem(RELOADED, String(Date.now())); location.reload(); return; }
      } catch { /* storage blocked: the buttons below still work */ }
    }
    report(error instanceof Error ? error.message : String(error), error instanceof Error ? error.stack : undefined);
  }
  again = () => {
    if (isMissingPage(this.state.error)) { location.reload(); return; }
    if (this.state.tries) try { DRAFTS.forEach((k) => sessionStorage.removeItem(k)); } catch { /* storage blocked */ }
    this.setState((s) => ({ error: null, tries: s.tries + 1 }));
  };
  render() {
    if (!this.state.error) return this.props.children;
    const offline = isMissingPage(this.state.error) && !navigator.onLine;
    return (
      <div role="alert" className="mx-auto flex min-h-[70vh] max-w-sm flex-col items-center justify-center px-6 text-center" data-testid="safe-page">
        <h1 className="text-[22px] font-bold">{offline ? 'You’re offline' : 'This page didn’t open'}</h1>
        <p className="mt-2 text-[15px] text-silver">{offline ? 'Connect to the internet and try again.' : 'Your diary and everything you saved are safe.'}</p>
        <button type="button" onClick={this.again} className="btn-primary mt-6 w-full">Try again</button>
        <a href={import.meta.env.BASE_URL} className="btn-ghost mt-2 w-full">Go to Home</a>
      </div>
    );
  }
}

/** One faulty part never leaves an empty screen: it says so, offers another try, and other pages keep working. */
export function SafePage({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Guard at={pathname}>{children}</Guard>;
}
