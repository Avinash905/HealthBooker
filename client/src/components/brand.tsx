import type { SpecialtyIcon as IconName } from '@healthbooker/shared';
import {
  Activity,
  Baby,
  Bone,
  Brain,
  Ear,
  Eye,
  Heart,
  Smile,
  Sparkles,
  Stethoscope,
  Syringe,
  Venus,
} from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';

export function Logo({
  to = '/',
  compact,
  className,
}: {
  to?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cn('inline-flex items-center gap-2 rounded-lg', className)}
      aria-label="HealthBooker home"
    >
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="9" className="fill-brand" />
        <path d="M12.5 7.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z" className="fill-brand-ink" />
        <circle cx="23.5" cy="9" r="3.5" className="fill-coral" />
      </svg>
      {!compact && <span className="font-display text-lg font-extrabold tracking-tight">HealthBooker</span>}
    </Link>
  );
}

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const stroke = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

// Lucide has no tooth or stomach, so these are drawn to match it.
const Tooth: Icon = (props) => (
  <svg {...stroke} {...props}>
    <path d="M12 5.5C10.5 4 9 3.5 7.5 3.5 5 3.5 3.5 5.5 3.5 8c0 2 .8 3.3 1.4 5 .7 2.2.8 7.5 2.9 7.5 2 0 1.7-5.5 4.2-5.5s2.2 5.5 4.2 5.5c2.100 0 2.200-5.300 2.900-7.500.6-1.7 1.400-3 1.400-5 0-2.500-1.500-4.500-4-4.500-1.500 0-3 .5-4.500 2z" />
  </svg>
);

const Stomach: Icon = (props) => (
  <svg {...stroke} {...props}>
    <path d="M9 2v5c0 2 1 3 3 3 .5-2 2-3.5 4-3.500 2.500 0 4 2.500 4 5.500 0 5-4 9-9 9-3 0-5-1.500-5-3.500 0-1.500 1-2.500 2.500-2.500H11" />
  </svg>
);

const SPECIALTY: Record<IconName, Icon> = {
  stethoscope: Stethoscope,
  heart: Heart,
  sparkles: Sparkles,
  baby: Baby,
  bone: Bone,
  venus: Venus,
  ear: Ear,
  eye: Eye,
  brain: Brain,
  smile: Smile,
  tooth: Tooth,
  stomach: Stomach,
  activity: Activity,
  syringe: Syringe,
};

export function SpecialtyIcon({ name, className }: { name: IconName; className?: string }) {
  const Component = SPECIALTY[name] ?? Stethoscope;
  return <Component className={className} aria-hidden />;
}

export const GitHubIcon: Icon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
    <path d="M12 2C6.48 2 2 6.58 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49v-1.72c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.64-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9v2.82c0 .27.18.59.69.49A10.12 10.12 0 0 0 22 12.25C22 6.58 17.52 2 12 2z" />
  </svg>
);

export const LinkedInIcon: Icon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
    <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.13 1.45-2.13 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.55V9h3.57v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.22.79 24 1.77 24h20.45c.98 0 1.78-.78 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
  </svg>
);
