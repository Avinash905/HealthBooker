# HealthBooker revamp: tasks

Spec: `HealthBooker-revamp-plan.md` (v2). Branch: `revamp`. Old app is tagged `v1-legacy`.

## Phase 1: foundation
- [x] Tag `v1-legacy`, create branch `revamp`
- [x] Remove the legacy app (CRA client, old Express code, committed build)
- [x] npm workspaces: `shared`, `server`, `client`
- [x] TypeScript 6 strict config, ESLint, Prettier
- [x] `.env.example` for server and client
- [x] GitHub Actions CI (lint, typecheck, test, build, e2e)
- [x] Vercel config (`vercel.json`, `api/index.js`)

## Phase 2: API
- [x] Shared constants, zod schemas, response types, IST time helpers
- [x] Mongoose models with indexes (partial unique slot index)
- [x] App: helmet, CORS allow-list, rate limits, cookies, logging, error handler, JSON 404, `/api/health`
- [x] Google sign-in + demo login, session cookie (7 days, renewed on use), onboarding
- [x] Role middleware on every private route
- [x] Specialties, doctors (search/filter/sort/page), slots, reviews, public stats, contact
- [x] Appointments: book, list, cancel, reschedule, confirm, decline, complete, no-show, notes, payment, .ics
- [x] Notifications (list, unread count, read, read all, clear)
- [x] Profile, signed avatar upload, favorites, account deletion with cleanup
- [x] Doctor applications, doctor area endpoints (profile, availability, stats, patients, reviews)
- [x] Admin endpoints + audit log + demo reset (button and cron)
- [x] Seed script (idempotent, fixed seed)
- [x] Local zero-config: in-memory MongoDB + auto seed when `MONGO_URI` is unset
- [x] API tests pass (auth with Google mocked, roles, booking rules, double booking, cleanup)

## Phase 3: design system
- [x] Design direction (frontend-design skill), tokens, self-hosted fonts
- [x] Light/dark mode (follows system, toggle)
- [x] UI components (shadcn style), status pills, empty/loading/error states
- [x] Public layout and app shell (sidebar, bottom tabs on phones, bell, avatar menu)
- [x] Dev-only UI kit page at `/dev/ui`

## Phase 4: public pages
- [x] Home (search hero, live stats, specialties, how it works, featured doctors, reviews, FAQ)
- [x] Doctors directory with filters, sort, pagination kept in the URL
- [x] Doctor profile + booking panel (bottom sheet on phones)
- [x] Specialties list and detail
- [x] For doctors, About, Contact, FAQ, Privacy, Terms
- [x] Login (Google + demo buttons), welcome/onboarding, 404 and error pages

## Phase 5: patient app
- [x] Dashboard (next visit, 24 h reminder, quick book, recent doctors, notices)
- [x] Appointments tabs: cancel, reschedule, join video, add to calendar, review
- [x] Appointment detail with visit notes and prescription
- [x] Favorites, notifications, profile & settings (photo, delete account)
- [x] Become a doctor: application form + status

## Phase 6: doctor app
- [x] Dashboard (today's timeline, stats)
- [x] Appointment actions (accept, decline, complete, no-show, notes + prescription)
- [x] Week calendar, availability editor, my patients, public profile editor, reviews

## Phase 7: admin app
- [x] Overview with KPI cards and charts
- [x] Users, doctors, applications, appointments tables
- [x] Specialties, reviews, messages, audit log

## Phase 8: P1 + symptom picker (each with a test)
- [x] Video visit links (Jitsi, join opens 10 min before)
- [x] Visit notes + prescription PDF
- [x] Add to calendar (.ics + Google Calendar)
- [x] Favorites
- [x] 24 h reminder banner
- [x] Doctor week calendar
- [x] Mock payment status
- [x] "Which doctor do I need?" symptom picker (no AI)

## Phase 9: tests and polish
- [x] Component tests
- [x] Playwright E2E: patient, doctor, admin
- [x] Responsive pass at 375 / 768 / 1280, light and dark
- [x] Accessibility pass (labels, keyboard, contrast, axe)
- [x] SEO: per-page titles, meta, OG image, favicon
- [x] README with screenshots in `docs/screenshots/`
- [x] Lint, typecheck, tests all green; final commit

## Fix round 2: independent QA (12 Dec 2026)
- [x] Demo accounts only reach demo and seeded records; real bookings with made-up doctors confirm themselves
- [x] Booking form fits laptop screens; overlapping bookings refused atomically; stale requests expire
- [x] The remaining admin, app, public, visual, accessibility and deploy items from the QA report
- [x] Signed-in axe checks in both themes, booking-panel and PDF checks in Playwright

## Fix round 3: QA re-test (12 Dec 2026)
- [x] A failed sign-in check shows public pages as signed out, and offers a retry elsewhere
- [x] The first open time is in sight without an inner scroll; past times are not listed
- [x] Real patients' visits to made-up doctors complete themselves; expired requests notify and refund
- [x] Deletion, demo counts, demo reset, print sheet, focus, phone search and proxy trust

## Fix round 4: final QA items
- [x] Long names get their own row on phones, beside no status chip
- [x] A failed sign-in check retries a few times by itself, and the signed-in view returns

## Fix round 5: whole words on doctor cards
- [x] Doctor cards size themselves by their own width, so ordinary words never split
- [x] Long unbroken names wrap on the doctor page, dashboard greetings and admin cards

## Needs Avinash (not done by the build session)
Google OAuth client, MongoDB Atlas M0, Cloudinary, Vercel project and env vars, push/PR/deploy. Steps are in the README.

## Version notes
- TypeScript 6.0.3 (not 7), as the plan says. Every other version is the one pinned in plan section 8.
- UI components are hand-written in the shadcn style on top of the unified `radix-ui` package (no shadcn CLI, so no generated files to review).
- `lucide-react` 1.x has no tooth, GitHub or LinkedIn icons, so those three are small custom SVGs in `client/src/components/brand.tsx`.
- Playwright uses the installed Edge locally (`channel: 'msedge'`, no browser download) and Chromium on CI.
- The first server test run downloads a MongoDB binary (about 150 MB, cached afterwards) for `mongodb-memory-server`.

## Deviations from the plan
- Admin appointment status changes go through the shared appointment action endpoints instead of a separate admin route.
- A doctor application is the doctor profile itself with `approvalStatus`, so approving it needs no copy step.
- A unique index also stops one patient holding two overlapping appointments.
- Avatars are illustrated, not photos. Fix rounds 1 and 1b replaced the hot-linked stock portraits (real people) with DiceBear's **Lorelei** style, which is **CC0 1.0** (design by Lisa Wischofsky; checked in `node_modules/@dicebear/lorelei/LICENSE`; `notionists` and `open-peeps` are CC0 too, `micah` is CC BY so it was not used). Lorelei won because its skin colour is a free option, so a range of South Asian tones is set directly. `@dicebear/core` and `@dicebear/collection` are 9.4.3, the newest matching pair. Nothing is random: `server/src/services/avatar.ts` passes allow-lists for hair (separate for men and women), eyes, eyebrows, mouths and glasses, all picked by looking at each variant (no sunglasses, no winks, no frowns, no heavy beards), plus fixed skin, hair and background palettes. The URL carries the gender (`/api/v1/avatars/f-doctor-3.svg`; unknown or missing gender gets a neutral mix). Avatars are drawn from the seed by `GET /api/v1/avatars/:seed.svg` (one-year immutable cache) and stored as relative paths, so no third-party image host is used. A contact sheet of all 36 doctors and the demo users was checked by eye. The initials avatar stays as the fallback.
- Demo-safety: demo accounts cannot be deleted, suspended, promoted or upload photos; demo accounts only see demo and seeded records; demo reset keeps real accounts; `ADMIN_EMAILS` bootstraps real admins.
- Not measured: Lighthouse scores (no Chrome headless run of Lighthouse was done). Main bundle is about 258 kB gzip; recharts (admin only) and the prescription PDF library load lazily.

## Verification at hand-over
`npm run lint`, `npm run typecheck`, `npm test` (130 API + 8 component tests) and `npm run test:e2e` (57 tests, with axe on the public pages and on the signed-in patient, doctor and admin pages in light and dark) all pass. Screenshots at 320, 375, 768, 1024, 1280 and 1440 px, light and dark, showed no sideways overflow and no console errors.
