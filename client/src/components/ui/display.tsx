import { STATUS_LABELS, type AppointmentStatus, type ApprovalStatus } from '@healthbooker/shared';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { Tabs as TabsPrimitive } from 'radix-ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { cn, initials } from '@/lib/utils';
import { Button } from './button';

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('card', className)} {...props} />;
}

const tones = {
  brand: 'bg-soft text-soft-ink',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  idle: 'bg-idle-soft text-idle',
};
export type Tone = keyof typeof tones;

export function Badge({ tone = 'idle', className, ...props }: ComponentProps<'span'> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3',
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

const STATUS_TONES: Record<AppointmentStatus, Tone> = {
  pending: 'warn',
  confirmed: 'brand',
  completed: 'ok',
  cancelled: 'idle',
  declined: 'idle',
  no_show: 'bad',
  expired: 'idle',
};

export function StatusPill({ status }: { status: AppointmentStatus }) {
  return (
    <Badge tone={STATUS_TONES[status]}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {STATUS_LABELS[status]}
    </Badge>
  );
}

export function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  const map: Record<ApprovalStatus, [Tone, string]> = {
    pending: ['warn', 'Under review'],
    approved: ['ok', 'Approved'],
    rejected: ['bad', 'Not approved'],
    suspended: ['idle', 'Suspended'],
  };
  const [tone, label] = map[status];
  return <Badge tone={tone}>{label}</Badge>;
}

const PHOTO_COLORS = [
  'bg-soft text-soft-ink',
  'bg-warn-soft text-warn',
  'bg-bad-soft text-bad',
  'bg-ok-soft text-ok',
  'bg-idle-soft text-idle',
];

/** A person's photo, falling back to their initials when there is none or it fails to load. */
export function Photo({
  src,
  name,
  className,
  eager,
}: {
  src: string;
  name: string;
  className?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    const color = PHOTO_COLORS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % PHOTO_COLORS.length];
    return (
      <span
        role="img"
        aria-label={name}
        className={cn(
          '@container inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-card font-display font-bold',
          color,
          className,
        )}
      >
        <span className="text-[38cqw]" aria-hidden>
          {initials(name)}
        </span>
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      loading={eager ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className={cn('size-10 shrink-0 rounded-card bg-sunken object-cover', className)}
    />
  );
}

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('inline-flex gap-0.5', className)} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn('size-4', n <= Math.round(value) ? 'fill-star text-star' : 'fill-none text-field')}
          aria-hidden
        />
      ))}
    </span>
  );
}

export function Rating({ value, count, className }: { value: number; count: number; className?: string }) {
  if (!count) return <span className={cn('text-sm text-muted', className)}>No reviews yet</span>;
  return (
    <span className={cn('inline-flex items-center gap-1 text-sm', className)}>
      <Star className="size-4 fill-star text-star" aria-hidden />
      <span className="font-semibold">{value.toFixed(1)}</span>
      <span className="text-muted">
        ({count}
        <span className="sr-only"> reviews</span>)
      </span>
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-field bg-sunken', className)} aria-hidden />;
}

/** Placeholder rows shown while a list loads. */
export function ListSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="card flex items-center gap-4 p-4">
          <Skeleton className="size-12 shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

const illustrations = {
  calendar: (
    <>
      <rect
        x="22"
        y="22"
        width="76"
        height="66"
        rx="10"
        className="fill-surface stroke-brand"
        strokeWidth="3"
      />
      <path d="M22 40h76" className="stroke-brand" strokeWidth="3" />
      <path d="M40 15v14M80 15v14" className="stroke-brand" strokeWidth="5" strokeLinecap="round" />
      <rect x="34" y="50" width="14" height="10" rx="3" className="fill-soft" />
      <rect x="53" y="50" width="14" height="10" rx="3" className="fill-soft" />
      <rect x="72" y="50" width="14" height="10" rx="3" className="fill-coral" />
      <rect x="34" y="67" width="14" height="10" rx="3" className="fill-soft" />
      <rect x="53" y="67" width="14" height="10" rx="3" className="fill-soft" />
    </>
  ),
  search: (
    <>
      <circle cx="54" cy="48" r="28" className="fill-soft stroke-brand" strokeWidth="3" />
      <path d="M75 69l20 20" className="stroke-brand" strokeWidth="7" strokeLinecap="round" />
      <path d="M50 36h8v8h8v8h-8v8h-8v-8h-8v-8h8z" className="fill-coral" />
    </>
  ),
  inbox: (
    <>
      <path
        d="M24 54l12-28h48l12 28v28a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6z"
        className="fill-surface stroke-brand"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M24 54h22a14 14 0 0 0 28 0h22"
        className="fill-soft stroke-brand"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="94" cy="24" r="8" className="fill-coral" />
    </>
  ),
  heart: (
    <>
      <path
        d="M60 86S24 66 24 42c0-11 8-19 18-19 8 0 14 4 18 11 4-7 10-11 18-11 10 0 18 8 18 19 0 24-36 44-36 44z"
        className="fill-soft stroke-brand"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M36 52h14l6-11 8 22 6-11h14"
        fill="none"
        className="stroke-coral"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
};

interface EmptyStateProps {
  art?: keyof typeof illustrations;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ art = 'calendar', title, children, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-card border border-dashed px-6 py-10 text-center',
        className,
      )}
    >
      <svg viewBox="0 0 120 105" className="h-24 w-28" aria-hidden>
        {illustrations[art]}
      </svg>
      <h2 className="mt-3 text-base font-bold">{title}</h2>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div className="rounded-card border border-bad/30 bg-bad-soft px-6 py-8 text-center" role="alert">
      <h2 className="text-base font-bold">This didn't load</h2>
      <p className="mt-1 text-sm">{error.message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 wrap-break-word">
        <h1 className="text-2xl font-extrabold sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-6 flex items-center justify-center gap-2 sm:gap-3" aria-label="Pages">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft /> Previous
      </Button>
      <span className="text-sm whitespace-nowrap text-muted tabular-nums" aria-current="page">
        Page {page} of {pages}
      </span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next <ChevronRight />
      </Button>
    </nav>
  );
}

export const Tabs = TabsPrimitive.Root;
export const TabsContent = TabsPrimitive.Content;

export function TabsList({ label, tabs }: { label: string; tabs: { value: string; label: ReactNode }[] }) {
  return (
    <TabsPrimitive.List
      aria-label={label}
      className="mb-5 flex max-w-full flex-wrap gap-1 rounded-3xl bg-sunken p-1 sm:inline-flex sm:rounded-full"
    >
      {tabs.map((tab) => (
        <TabsPrimitive.Trigger
          key={tab.value}
          value={tab.value}
          className="flex-auto rounded-full px-2.5 py-1.5 text-[0.8125rem] font-semibold sm:px-4 sm:text-sm whitespace-nowrap text-muted transition-colors hover:text-ink data-[state=active]:bg-surface data-[state=active]:text-ink data-[state=active]:shadow-card sm:flex-none"
        >
          {tab.label}
        </TabsPrimitive.Trigger>
      ))}
    </TabsPrimitive.List>
  );
}
