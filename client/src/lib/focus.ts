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

/**
 * Acting on something often removes the button that was pressed (a cancelled visit has no Cancel
 * button). The browser would then drop focus to the top of the document; send it to the heading.
 */
export function useRescueFocus() {
  useEffect(() => {
    let last: Node | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const remember = (event: FocusEvent) => {
      last = event.target as Node;
    };
    const observer = new MutationObserver(() => {
      if (!last || last.isConnected) return;
      last = null;
      // A dialog or the new view may be about to take focus itself.
      timer = setTimeout(() => {
        if (document.activeElement === document.body) focusPage();
      }, 100);
    });
    document.addEventListener('focusin', remember);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('focusin', remember);
    };
  }, []);
}
