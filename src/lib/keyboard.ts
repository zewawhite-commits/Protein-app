import { useEffect } from 'react';

const typing = (e: Element | null) => !!e && (e.tagName === 'TEXTAREA' || (e as HTMLElement).isContentEditable || (e.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|file|color)$/.test((e as HTMLInputElement).type)));

/**
 * Marks the page while an Android keyboard is open (the page gets shorter there), so the bottom bar steps aside and
 * typing boxes sit right on the keyboard. iPhones slide the page up by themselves and keep their height: nothing changes.
 */
export function useKeyboard() {
  useEffect(() => {
    let full = window.innerHeight, wide = window.innerWidth;
    const on = () => {
      if (window.innerWidth !== wide) { wide = window.innerWidth; full = window.innerHeight; }
      full = Math.max(full, window.innerHeight);
      const open = typing(document.activeElement) && full - window.innerHeight > 150;
      if (open === document.documentElement.hasAttribute('data-keyboard')) return;
      document.documentElement.toggleAttribute('data-keyboard', open);
      if (open) requestAnimationFrame(() => document.activeElement?.scrollIntoView({ block: 'nearest' }));
    };
    window.addEventListener('resize', on);
    document.addEventListener('focusin', on);
    document.addEventListener('focusout', on);
    return () => { window.removeEventListener('resize', on); document.removeEventListener('focusin', on); document.removeEventListener('focusout', on); document.documentElement.removeAttribute('data-keyboard'); };
  }, []);
}
