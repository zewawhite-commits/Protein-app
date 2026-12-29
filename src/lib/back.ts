import type { NavigateFunction } from 'react-router-dom';

/** React Router numbers the pages opened inside the app; 0 means this one was opened directly (a link, a notification, a refresh in a new tab). */
export const openedDirectly = () => !((window.history.state as { idx?: number } | null)?.idx);

/** Back to the screen the person came from, or to a sensible one when there is none (the button never does nothing). */
export function goBack(nav: NavigateFunction, fallback = '/') {
  if (openedDirectly()) nav(fallback, { replace: true });
  else nav(-1);
}
