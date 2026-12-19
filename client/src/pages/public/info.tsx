import { CalendarClock, ClipboardList, FileText, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Seo } from '@/components/common';
import { FaqList } from '@/components/faq-list';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/display';
import { FAQS } from '@/lib/faq';
import { useAuth } from '@/lib/hooks';

const BENEFITS = [
  [
    CalendarClock,
    'Your hours, your rules',
    'Set weekly hours, slot length, breaks and days off. Patients only see times you can keep.',
  ],
  [ClipboardList, 'One place for requests', 'Accept or decline in a tap, and see your week on a calendar.'],
  [
    FileText,
    'Notes and prescriptions',
    'Write them after the visit. Your patient can read them and download a PDF.',
  ],
  [Star, 'Reviews from real visits', 'Only patients with a completed visit can rate you.'],
] as const;

export function ForDoctorsPage() {
  const { user } = useAuth();
  const target = user?.role === 'patient' ? '/app/apply' : user ? '/app' : '/login?next=/app/apply';
  return (
    <div className="container-page py-10">
      <Seo
        title="For doctors"
        description="List your practice, set your hours and manage appointments on HealthBooker."
      />
      <div className="max-w-2xl">
        <h1 className="text-3xl font-extrabold text-balance sm:text-4xl">
          Fill your calendar without answering the phone
        </h1>
        <p className="mt-3 text-lg text-muted">
          Create your profile, choose when you’re available, and let patients book those times themselves.
        </p>
        <Button asChild variant="accent" size="lg" className="mt-6">
          <Link to={target}>{user?.role === 'doctor' ? 'Open your dashboard' : 'Apply to join'}</Link>
        </Button>
      </div>
      <ul className="mt-12 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2">
        {BENEFITS.map(([Icon, title, text]) => (
          <li key={title} className="flex gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-card bg-soft text-soft-ink">
              <Icon className="size-6" aria-hidden />
            </span>
            <div>
              <h2 className="text-lg font-bold">{title}</h2>
              <p className="mt-1 text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ul>
      <section className="mt-14 rounded-3xl bg-sunken p-6 sm:p-10">
        <h2 className="text-2xl font-extrabold">How joining works</h2>
        <ol className="mt-5 max-w-xl list-decimal space-y-3 pl-5 marker:font-bold marker:text-brand">
          <li>
            Sign in with Google and fill in the application with your specialty, experience and registration
            number.
          </li>
          <li>An admin reviews it. You can check the status at any time.</li>
          <li>Once approved, set your hours and your profile goes live.</li>
        </ol>
      </section>
    </div>
  );
}

function Prose({ title, children, updated }: { title: string; children: ReactNode; updated?: string }) {
  return (
    <article className="container-page py-10">
      <div className="max-w-2xl leading-relaxed [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_li]:mb-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        {updated && <p className="text-sm text-muted">Last updated {updated}</p>}
        {children}
      </div>
    </article>
  );
}

export function AboutPage() {
  return (
    <Prose title="About HealthBooker">
      <Seo
        title="About"
        description="What HealthBooker is, what is real and what is made up in this demo, and how it is built."
      />
      <p>
        HealthBooker is a doctor appointment app where patients find a doctor and book a real open time,
        doctors run their schedule, and an admin keeps the platform in order.
      </p>
      <p>
        It is a portfolio project by Avinash Dunna. The first version was built in 2023; this one was rebuilt
        from the ground up with a new design, a typed API and proper security.
      </p>
      <h2>What’s real and what isn’t</h2>
      <ul>
        <li>The software works: sign-in, booking, notifications, reviews and the admin tools.</li>
        <li>
          The doctors, patients, clinics and reviews are made up. Avatars are illustrations, not photos of
          real people.
        </li>
        <li>No payments happen and no medical advice is given.</li>
      </ul>
      <h2>Built with</h2>
      <p>React, TypeScript, Tailwind CSS, Express, MongoDB and Google sign-in.</p>
      <p>
        <a
          className="font-semibold text-brand underline underline-offset-4"
          href="https://github.com/Avinash905/HealthBooker"
          target="_blank"
          rel="noreferrer"
        >
          Read the source code on GitHub
        </a>
      </p>
    </Prose>
  );
}

export function FaqPage() {
  return (
    <div className="container-page py-10">
      <Seo
        title="Questions and answers"
        description="Answers about booking, cancelling, video visits, demo accounts and joining as a doctor."
      />
      <div className="max-w-2xl">
        <h1 className="mb-6 text-3xl font-extrabold">Questions and answers</h1>
        <FaqList level={2} items={FAQS} />
        <p className="mt-6 text-muted">
          Still stuck?{' '}
          <Link to="/contact" className="font-semibold text-brand underline underline-offset-4">
            Send us a message
          </Link>
        </p>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <Prose title="Privacy" updated="11 December 2026">
      <Seo
        title="Privacy"
        description="What HealthBooker stores, who can see it, and how to delete your account and data."
      />
      <p>HealthBooker is a demo. Please don’t enter real medical information.</p>
      <h2>What we store</h2>
      <ul>
        <li>From Google when you sign in: your name, email address and profile photo.</li>
        <li>What you add: phone number, city, date of birth, gender and a photo.</li>
        <li>What you do here: appointments, visit reasons, reviews, favorites and messages.</li>
      </ul>
      <h2>Who can see it</h2>
      <ul>
        <li>Public pages show doctor profiles and reviews. Reviews show a first name and last initial.</li>
        <li>A doctor sees the details of patients who book with them.</li>
        <li>The site admin can see accounts and appointments, but not visit notes or prescriptions.</li>
        <li>
          The shared demo accounts only see made-up and demo records. They can’t see real people’s bookings,
          messages or contact details.
        </li>
      </ul>
      <h2>Cookies</h2>
      <p>
        One cookie keeps you signed in. Your light or dark mode choice is saved in your browser. There is no
        tracking or advertising.
      </p>
      <h2>Other services</h2>
      <p>
        Google handles sign-in. Uploaded photos are stored with Cloudinary. Video visits open on Jitsi Meet, a
        separate service with its own privacy policy.
      </p>
      <h2>Deleting your data</h2>
      <p>
        Go to Settings and choose Delete account. Your profile, appointments, reviews, contact messages and
        notifications are removed immediately, and your name is taken out of the admin’s records.
      </p>
    </Prose>
  );
}

export function TermsPage() {
  return (
    <Prose title="Terms of use" updated="11 December 2026">
      <Seo
        title="Terms of use"
        description="The rules for using this demonstration healthcare booking app."
      />
      <p>By using HealthBooker you agree to these terms.</p>
      <h2>This is a demonstration</h2>
      <p>
        No appointment made here is real, and nothing on this site is medical advice. In an emergency, call
        112 or go to a hospital.
      </p>
      <h2>Fair use</h2>
      <ul>
        <li>Don’t enter other people’s personal information.</li>
        <li>Don’t post abusive or misleading content.</li>
        <li>Don’t try to break or overload the service.</li>
      </ul>
      <h2>Your account</h2>
      <p>Accounts that break these rules can be suspended or removed. Demo data is reset regularly.</p>
      <h2>No warranty</h2>
      <p>
        The service is provided as it is, free of charge, with no guarantee that it will be available or error
        free.
      </p>
    </Prose>
  );
}

export function NotFoundPage() {
  return (
    <div className="container-page py-16">
      <Seo title="Page not found" noindex />
      <h1 className="sr-only">Page not found</h1>
      <EmptyState
        art="search"
        title="We can’t find that page"
        action={
          <Button asChild>
            <Link to="/">Go to the home page</Link>
          </Button>
        }
      >
        The link may be old, or the address has a typo.
      </EmptyState>
    </div>
  );
}
