import type { NotificationDto, Paginated, Role, SessionUser } from '@healthbooker/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  Clock,
  Ellipsis,
  Heart,
  History,
  LayoutDashboard,
  LogOut,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Star,
  Stethoscope,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, useRef, type RefObject } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { Logo } from '@/components/brand';
import { ThemeToggle } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Photo } from '@/components/ui/display';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Modal } from '@/components/ui/overlay';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useAuth } from '@/lib/hooks';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** Shown in the bottom bar on phones, with this shorter label. */
  tab?: string;
}

const NAV: Record<Role, NavItem[]> = {
  patient: [
    { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true, tab: 'Home' },
    { to: '/app/appointments', label: 'Appointments', icon: CalendarDays, tab: 'Visits' },
    { to: '/doctors', label: 'Find doctors', icon: Search, tab: 'Find' },
    { to: '/app/favorites', label: 'Favorites', icon: Heart, tab: 'Saved' },
    { to: '/app/notifications', label: 'Notifications', icon: Bell },
    { to: '/app/apply', label: 'Become a doctor', icon: Stethoscope },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ],
  doctor: [
    { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true, tab: 'Today' },
    { to: '/app/appointments', label: 'Appointments', icon: ClipboardList, tab: 'Visits' },
    { to: '/app/calendar', label: 'Calendar', icon: CalendarDays, tab: 'Calendar' },
    { to: '/app/availability', label: 'Availability', icon: Clock, tab: 'Hours' },
    { to: '/app/patients', label: 'My patients', icon: Users },
    { to: '/app/profile', label: 'Public profile', icon: UserRound },
    { to: '/app/reviews', label: 'Reviews', icon: Star },
    { to: '/app/notifications', label: 'Notifications', icon: Bell },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ],
  admin: [
    { to: '/admin', label: 'Overview', icon: ChartColumn, end: true, tab: 'Overview' },
    { to: '/admin/users', label: 'Users', icon: Users, tab: 'Users' },
    { to: '/admin/doctors', label: 'Doctors', icon: Stethoscope },
    { to: '/admin/applications', label: 'Applications', icon: ClipboardList, tab: 'Applications' },
    { to: '/admin/appointments', label: 'Appointments', icon: CalendarClock, tab: 'Visits' },
    { to: '/admin/specialties', label: 'Specialties', icon: Heart },
    { to: '/admin/reviews', label: 'Reviews', icon: Star },
    { to: '/admin/messages', label: 'Messages', icon: Mail },
    { to: '/admin/audit-log', label: 'Audit log', icon: History },
    { to: '/admin/notifications', label: 'Notifications', icon: Bell },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ],
};

const areaFor = (role: Role) => (role === 'admin' ? '/admin' : '/app');
const COLLAPSE_KEY = 'hb-sidebar-collapsed';

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

function Sidebar({ items, home }: { items: NavItem[]; home: string }) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggle = () => {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '0' : '1');
    } catch {
      /* storage can be blocked */
    }
  };
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-surface md:flex',
        collapsed ? 'w-[4.5rem]' : 'w-60',
      )}
    >
      <div className={cn('flex h-16 items-center', collapsed ? 'justify-center' : 'px-5')}>
        <Logo to={home} compact={collapsed} />
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Dashboard">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                'flex h-10 items-center gap-3 rounded-field px-3 text-sm font-semibold transition-colors',
                collapsed && 'justify-center px-0',
                isActive ? 'bg-soft text-soft-ink' : 'text-muted hover:bg-sunken hover:text-ink',
              )
            }
          >
            <item.icon className="size-[1.15rem] shrink-0" aria-hidden />
            <span className={cn(collapsed && 'sr-only')}>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="border-t p-3">
        <Button
          variant="ghost"
          size="sm"
          className={cn('w-full text-muted', collapsed ? 'justify-center px-0' : 'justify-start')}
          onClick={toggle}
          aria-expanded={!collapsed}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          <span className={cn(collapsed && 'sr-only')}>{collapsed ? 'Expand menu' : 'Collapse menu'}</span>
        </Button>
      </div>
    </aside>
  );
}

function BottomBar({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const tabs = items.filter((i) => i.tab);
  const rest = items.filter((i) => !i.tab);
  const tabClass = 'flex flex-1 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-semibold';
  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] border-t bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Dashboard"
      >
        {tabs.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => cn(tabClass, isActive ? 'text-brand' : 'text-muted')}
          >
            <item.icon className="size-5" aria-hidden />
            {item.tab}
          </NavLink>
        ))}
        <button type="button" className={cn(tabClass, 'text-muted')} onClick={() => setOpen(true)}>
          <Ellipsis className="size-5" aria-hidden />
          More
        </button>
      </nav>
      <Modal open={open} onOpenChange={setOpen} title="More">
        <nav className="grid gap-1" aria-label="More pages">
          {rest.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-field px-3 py-3 font-semibold hover:bg-sunken"
            >
              <item.icon className="size-5 text-muted" aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </Modal>
    </>
  );
}

function NotificationBell({ role }: { role: Role }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const allLink = `${areaFor(role)}/notifications`;

  const unread = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api.get<{ count: number }>('/notifications/unread-count'),
    refetchInterval: 30_000,
  });
  const latest = useQuery({
    queryKey: ['notifications', 'list', 1],
    queryFn: () => api.get<Paginated<NotificationDto>>('/notifications?page=1'),
    enabled: open,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['notifications'] });
  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: refresh,
  });
  const markAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: refresh });
  const count = unread.data?.count ?? 0;

  return (
    <Menu open={open} onOpenChange={setOpen}>
      <MenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative rounded-full"
          aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
        >
          <Bell />
          {count > 0 && (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[0.625rem] font-bold text-coral-ink">
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </MenuTrigger>
      <MenuContent className="w-[min(22rem,calc(100vw-1rem))] p-0">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <p className="font-display font-bold">Notifications</p>
          {count > 0 && (
            <Button variant="link" size="inline" onClick={() => markAll.mutate()}>
              Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto p-1.5">
          {latest.isPending && <p className="px-3 py-6 text-center text-sm text-muted">Loading…</p>}
          {latest.data?.items.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-muted">Nothing new yet.</p>
          )}
          {latest.data?.items.slice(0, 6).map((n) => (
            <MenuItem
              key={n.id}
              className="items-start"
              onSelect={() => {
                if (!n.read) markRead.mutate(n.id);
                void navigate(n.link || allLink);
              }}
            >
              <span
                className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-coral')}
              />
              <span className="min-w-0">
                <span className={cn('block', !n.read && 'font-semibold')}>
                  {n.title}
                  {!n.read && <span className="sr-only"> (unread)</span>}
                </span>
                <span className="line-clamp-2 block text-muted">{n.body}</span>
                <span className="mt-0.5 block text-xs text-muted">{timeAgo(n.createdAt)}</span>
              </span>
            </MenuItem>
          ))}
        </div>
        <div className="border-t p-1.5">
          <MenuItem asChild className="justify-center font-semibold text-brand">
            <Link to={allLink}>See all notifications</Link>
          </MenuItem>
        </div>
      </MenuContent>
    </Menu>
  );
}

async function signOut() {
  await api.post('/auth/logout').catch(() => undefined);
  // A full reload drops every cached response that belonged to this account.
  window.location.assign('/');
}

function UserMenu({ user }: { user: SessionUser }) {
  const area = areaFor(user.role);
  return (
    <Menu>
      <MenuTrigger className="rounded-full" aria-label="Account menu">
        <Photo src={user.avatarUrl} name={user.name} className="size-9 rounded-full" eager />
      </MenuTrigger>
      <MenuContent>
        <div className="px-3 py-2">
          <p className="font-semibold">{user.name}</p>
          <p className="text-sm text-muted capitalize">
            {user.isDemo ? `Demo ${user.role} account` : user.role}
          </p>
        </div>
        <MenuSeparator />
        <MenuItem asChild>
          <Link to={`${area}/settings`}>
            <Settings /> Settings
          </Link>
        </MenuItem>
        {user.doctorSlug && (
          <MenuItem asChild>
            <Link to={`/doctors/${user.doctorSlug}`}>
              <UserRound /> View public profile
            </Link>
          </MenuItem>
        )}
        <MenuItem asChild>
          <Link to="/">
            <Search /> Public site
          </Link>
        </MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={() => void signOut()}>
          <LogOut /> Log out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function TopSearch({ role }: { role: Role }) {
  const navigate = useNavigate();
  const admin = role === 'admin';
  const label = admin ? 'Search users' : 'Search doctors';
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    void navigate(`${admin ? '/admin/users' : '/doctors'}${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  };
  const [open, setOpen] = useState(false);
  const inDialog = useRef<HTMLInputElement>(null);
  const form = (className: string, ref?: RefObject<HTMLInputElement | null>) => (
    <form
      role="search"
      onSubmit={(e) => {
        setOpen(false);
        submit(e);
      }}
      className={cn('relative', className)}
    >
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <input
        ref={ref}
        name="q"
        type="search"
        aria-label={label}
        placeholder={label}
        className="h-10 w-full rounded-full border border-field/50 bg-surface pr-4 pl-9 text-base placeholder:text-muted sm:text-sm"
      />
    </form>
  );
  return (
    <>
      {form('hidden max-w-sm flex-1 sm:block')}
      {/* Patients have a Find tab on phones; everyone else opens the search from here. */}
      {role !== 'patient' && (
        <>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full sm:hidden"
            aria-label={label}
            onClick={() => setOpen(true)}
          >
            <Search />
          </Button>
          <Modal open={open} onOpenChange={setOpen} title={label} initialFocus={inDialog}>
            {form('block', inDialog)}
            <p className="mt-2 text-sm text-muted">Type a name, then press Enter.</p>
          </Modal>
        </>
      )}
    </>
  );
}

export function AppShell() {
  const { user } = useAuth();
  if (!user) return null;
  const items = NAV[user.role];
  const home = areaFor(user.role);
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Sidebar items={items} home={home} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-canvas/85 px-4 backdrop-blur-md sm:px-6">
          <Logo to={home} compact className="md:hidden" />
          <TopSearch role={user.role} />
          <div className="ml-auto flex items-center gap-1.5">
            {user.isDemo && (
              <span className="hidden rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-semibold text-warn lg:inline">
                Demo account
              </span>
            )}
            <ThemeToggle />
            <NotificationBell role={user.role} />
            <UserMenu user={user} />
          </div>
        </header>
        <main id="main" className="in-app mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:px-6 md:pb-10">
          <Outlet />
        </main>
      </div>
      <BottomBar items={items} />
    </div>
  );
}
