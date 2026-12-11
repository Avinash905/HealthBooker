import { Menu as MenuIcon } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { GitHubIcon, LinkedInIcon, Logo } from '@/components/brand';
import { ThemeToggle } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Badge, Photo } from '@/components/ui/display';
import { homeFor, useAuth } from '@/lib/hooks';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/doctors', label: 'Find doctors' },
  { to: '/specialties', label: 'Specialties' },
  { to: '/symptoms', label: 'Symptom guide' },
  { to: '/for-doctors', label: 'For doctors' },
];

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn('rounded-lg px-3 py-2 text-sm font-semibold hover:text-brand', isActive ? 'text-brand' : 'text-ink');

function AccountButtons({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  if (user) {
    return (
      <Button asChild variant="outline">
        <Link to={homeFor(user.role)} onClick={onNavigate}>
          <Photo src={user.avatarUrl} name={user.name} className="-ml-1.5 size-7 rounded-full" />
          Dashboard
        </Link>
      </Button>
    );
  }
  return (
    <>
      <Button asChild variant="ghost">
        <Link to="/login" onClick={onNavigate}>
          Log in
        </Link>
      </Button>
      <Button asChild>
        <Link to="/login" onClick={onNavigate}>
          Get started
        </Link>
      </Button>
    </>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <header className="sticky top-0 z-40 border-b bg-canvas/85 backdrop-blur-md">
      <div className="container-page flex h-16 items-center gap-6">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className={navClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
          <div className="hidden items-center gap-1.5 sm:flex">
            <AccountButtons />
          </div>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <MenuIcon />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-fade-in" />
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-pop data-[state=open]:animate-sheet-up"
              >
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <nav className="flex flex-col" aria-label="Main">
                  {NAV.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={close}
                      className={cn('rounded-lg px-3 py-3 font-semibold hover:bg-sunken')}
                    >
                      {item.label}
                    </NavLink>
                  ))}
                </nav>
                <div className="mt-3 grid gap-2 border-t pt-3">
                  <AccountButtons onNavigate={close} />
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}

const FOOTER = [
  {
    title: 'For patients',
    links: [
      ['/doctors', 'Find doctors'],
      ['/specialties', 'Specialties'],
      ['/symptoms', 'Symptom guide'],
      ['/faq', 'Questions and answers'],
    ],
  },
  {
    title: 'HealthBooker',
    links: [
      ['/about', 'About'],
      ['/for-doctors', 'For doctors'],
      ['/contact', 'Contact'],
    ],
  },
  {
    title: 'Legal',
    links: [
      ['/privacy', 'Privacy'],
      ['/terms', 'Terms'],
    ],
  },
] as const;

export function Footer() {
  return (
    <footer className="border-t bg-surface">
      <div className="container-page grid grid-cols-1 gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted">
            A portfolio demo of a doctor booking service. The doctors are fictional and this is not a medical
            service. In an emergency, call 112.
          </p>
          <Badge tone="warn">Demo data</Badge>
        </div>
        {FOOTER.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="mb-2 text-sm font-bold">{column.title}</h2>
            <ul className="space-y-1">
              {column.links.map(([to, label]) => (
                <li key={to}>
                  <Link to={to} className="inline-block rounded py-1 text-sm text-muted hover:text-brand">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="container-page flex flex-wrap items-center justify-between gap-3 border-t py-5 text-sm text-muted">
        <p>Built by Avinash Dunna</p>
        <div className="flex gap-1">
          <a
            href="https://github.com/Avinash905/HealthBooker"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg p-2 hover:text-brand"
            aria-label="Source code on GitHub"
          >
            <GitHubIcon className="size-5" />
          </a>
          <a
            href="https://www.linkedin.com/in/dunna-avinash"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg p-2 hover:text-brand"
            aria-label="Avinash on LinkedIn"
          >
            <LinkedInIcon className="size-5" />
          </a>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
