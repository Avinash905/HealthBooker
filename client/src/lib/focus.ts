import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/** Puts focus on the page's heading (or the page itself), so it never falls back to the top. */
export function focusPage() {
  const target =
    document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('main');
  if (!target) return;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

/** Moves focus to the new page after navigating. The first load is left alone. */
export function useFocusOnNavigate() {
  const { pathname } = useLocation();
  const shown = useRef(pathname);
  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    // Let the page render and any dialog that is closing finish first.
    const timer = setTimeout(focusPage, 50);
    return () => clearTimeout(timer);
  }, [pathname]);
}
