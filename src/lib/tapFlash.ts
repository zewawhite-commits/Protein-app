/**
 * Visible tap feedback across the app: whatever button, link or choice is pressed gets a short
 * accent glow (see .tap-flash in index.css). One listener for the whole document, so every new
 * screen gets it without extra code.
 */
const TARGET = 'button, a[href], [role="button"], [role="radio"], [role="tab"], [role="switch"], [role="checkbox"], summary';

export function installTapFlash() {
  if (typeof document === 'undefined') return;
  document.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element | null)?.closest?.(TARGET) as HTMLElement | null;
    if (!el || el.closest('[data-no-flash]') || (el as HTMLButtonElement).disabled) return;
    el.classList.remove('tap-flash');
    void el.offsetWidth; // restart the animation on quick repeated taps
    el.classList.add('tap-flash');
    const done = () => el.classList.remove('tap-flash');
    el.addEventListener('animationend', done, { once: true });
    setTimeout(done, 600);
  }, { passive: true, capture: true });
  // iOS Safari only applies :active styles when a touch listener exists.
  document.addEventListener('touchstart', () => undefined, { passive: true });
}
