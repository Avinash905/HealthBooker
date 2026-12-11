import { Moon, Sun } from 'lucide-react';
import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/lib/theme';

function setMeta(selector: string, content: string) {
  document.querySelector(selector)?.setAttribute('content', content);
}

const DEFAULT_DESCRIPTION =
  'Find a doctor, see their open times and book a clinic or video visit in under a minute. A demo healthcare booking app.';

/** Per-page title, description and share-card text. */
export function Seo({ title, description = DEFAULT_DESCRIPTION }: { title: string; description?: string }) {
  const { pathname } = useLocation();
  useEffect(() => {
    const full = title.includes('HealthBooker') ? title : `${title} | HealthBooker`;
    document.title = full;
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', full);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[property="og:url"]', window.location.origin + pathname);
  }, [title, description, pathname]);
  return null;
}

export function ThemeToggle({ className }: { className?: string }) {
  const { isDark, setTheme } = useTheme();
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <Button
      variant="ghost"
      size="icon"
      className={`rounded-full ${className ?? ''}`}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={label}
      title={label}
    >
      {isDark ? <Sun /> : <Moon />}
    </Button>
  );
}

export function PageLoader() {
  return (
    <div className="container-page py-10" role="status" aria-label="Loading page">
      <div className="h-8 w-56 animate-pulse rounded-field bg-sunken" />
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-40 animate-pulse rounded-card bg-sunken" />
        ))}
      </div>
    </div>
  );
}
