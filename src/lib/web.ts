/** The website the server lives on. The phone apps talk to it; links people share always open there. */
export const SITE = 'https://nutiviliai.vercel.app';
/** True in the App Store / Google Play app, false on the website. Set when the app is built. */
export const NATIVE: boolean = typeof __NATIVE__ !== 'undefined' && __NATIVE__;
/** What links start with. Inside the phone app the page's own address only works on that phone. */
export const webOrigin = () => (NATIVE ? SITE : window.location.origin);
/** The address the phone app listens on when a browser hands someone back to it. */
export const APP_SCHEME = 'com.nutivili.app';
/** Where Google and Apple send people after signing in from the phone app: a tiny page that opens the app again. */
export const APP_RETURN = `${SITE}/app-signin.html`;

type Opener = (url: string) => Promise<void>;
let opener: Opener = async (u) => { window.open(u, '_blank', 'noopener'); };
/** The phone app supplies the phone's own secure browser window. */
export const setOpener = (o: Opener) => { opener = o; };
export const openPage: Opener = (u) => opener(u);

/** In the phone app, ask the server by its full address; everything else is left alone. */
export function serverAddress(input: string, pageOrigin: string): string {
  if (input.startsWith('/api/')) return SITE + input;
  if (input.startsWith(`${pageOrigin}/api/`)) return SITE + input.slice(pageOrigin.length);
  return input;
}
/** An address the phone was asked to open → the screen inside the app, or null when it isn't one of ours. */
export function screenFor(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol === `${APP_SCHEME}:`) { // only the phone's own "go" address, and only to a screen inside the app
      const to = u.hostname === 'go' || url.startsWith(`${APP_SCHEME}://go?`) ? u.searchParams.get('to') : null;
      return to && /^\/(?![/\\])/.test(to) ? to : null;
    }
    if (u.origin !== SITE || /^\/(api|assets|data|icons)\//.test(u.pathname) || u.pathname === '/app-signin.html') return null;
    return u.pathname + u.search + u.hash;
  } catch { return null; }
}
/** The one-time code in the address Google or Apple's sign-in came back with. */
export function signInReturn(url: string): { code?: string; error?: string } | null {
  if (!url.startsWith(`${APP_SCHEME}://signin`)) return null;
  const u = new URL(url), hash = new URLSearchParams(u.hash.replace(/^#/, ''));
  const get = (k: string) => u.searchParams.get(k) ?? hash.get(k) ?? undefined;
  const code = get('code');
  return code ? { code } : { error: url };
}
