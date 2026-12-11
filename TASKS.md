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
- [ ] Design direction (frontend-design skill), tokens, self-hosted fonts
- [ ] Light/dark mode (follows system, toggle)
- [ ] UI components (shadcn style), status pills, empty/loading/error states
- [ ] Public layout and app shell (sidebar, bottom tabs on phones, bell, avatar menu)
- [ ] Dev-only UI kit page at `/dev/ui`

## Phase 4: public pages
- [ ] Home (search hero, live stats, specialties, how it works, featured doctors, reviews, FAQ)
- [ ] Doctors directory with filters, sort, pagination kept in the URL
- [ ] Doctor profile + booking panel (bottom sheet on phones)
- [ ] Specialties list and detail
- [ ] For doctors, About, Contact, FAQ, Privacy, Terms
- [ ] Login (Google + demo buttons), welcome/onboarding, 404 and error pages

## Phase 5: patient app
- [ ] Dashboard (next visit, 24 h reminder, quick book, recent doctors, notices)
- [ ] Appointments tabs: cancel, reschedule, join video, add to calendar, review
- [ ] Appointment detail with visit notes and prescription
- [ ] Favorites, notifications, profile & settings (photo, delete account)
- [ ] Become a doctor: application form + status

## Phase 6: doctor app
- [ ] Dashboard (today's timeline, stats)
- [ ] Appointment actions (accept, decline, complete, no-show, notes + prescription)
- [ ] Week calendar, availability editor, my patients, public profile editor, reviews

## Phase 7: admin app
- [ ] Overview with KPI cards and charts
- [ ] Users, doctors, applications, appointments tables
- [ ] Specialties, reviews, messages, audit log

## Phase 8: P1 + symptom picker (each with a test)
- [ ] Video visit links (Jitsi, join opens 10 min before)
- [ ] Visit notes + prescription PDF
- [ ] Add to calendar (.ics + Google Calendar)
- [ ] Favorites
- [ ] 24 h reminder banner
- [ ] Doctor week calendar
- [ ] Mock payment status
- [ ] "Which doctor do I need?" symptom picker (no AI)

## Phase 9: tests and polish
- [ ] Component tests
- [ ] Playwright E2E: patient, doctor, admin
- [ ] Responsive pass at 375 / 768 / 1280, light and dark
- [ ] Accessibility pass (labels, keyboard, contrast, axe)
- [ ] SEO: per-page titles, meta, OG image, favicon
- [ ] README with screenshots in `docs/screenshots/`
- [ ] Lint, typecheck, tests all green; final commit

## Needs Avinash (not done by the build session)
Google OAuth client, MongoDB Atlas M0, Cloudinary, Vercel project and env vars, push/PR/deploy. Steps are in the README.

## Version notes
