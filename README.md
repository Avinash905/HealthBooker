# HealthBooker

**Live demo: [healthbookerapp.vercel.app](https://healthbookerapp.vercel.app)**

A doctor-appointment app for patients, doctors and admins. Patients find a doctor, see real open times and book one. Doctors run their schedule and write visit notes. Admins keep the platform tidy.

This is a portfolio project. Every doctor, patient and review is made up, and the app is not a medical service. In an emergency, call your local emergency number.

![Home page](docs/screenshots/home.jpg)

## Try it

Open the [login page](https://healthbookerapp.vercel.app/login) and press one of the **Continue as** buttons on the login page. No sign-up, no password.

| Demo account | What you can do |
| --- | --- |
| Patient | Book, reschedule and cancel visits, review a finished visit, save favorites, read visit notes |
| Doctor | Accept or decline requests, week calendar, set hours and days off, write notes and prescriptions |
| Admin | KPI overview, users, doctors, applications, appointments, specialties, reviews, messages, audit log |

Real people sign in with Google. The demo data resets itself every day and from the admin overview.

## Features

- **Booking that cannot double-book.** A database index stops two people taking the same time, and a patient cannot hold two overlapping visits. Taken times show as struck out, and a stale pick explains itself instead of failing.
- **Search and filters** by name, specialty, city, fee, experience, rating, visit type and "available today". Filters, sort and page live in the address, so links can be shared.
- **Clinic and video visits.** Video visits get a Jitsi link that opens 10 minutes before the start.
- **Reschedule, cancel with a reason, accept, decline, complete, no-show**, each with a notification to the other side.
- **Add to calendar** as an `.ics` file or a Google Calendar link.
- **Visit notes and prescription**, with a PDF download made in the browser.
- **Favorites**, a 24-hour reminder banner and a mock payment status.
- **Which doctor do I need?** A symptom picker that suggests specialties from a fixed table. No AI, and it warns about emergencies.
- **Become a doctor.** Patients apply, admins approve or reject with a reason.
- **Admin tools** with an audit log, a bookings-per-day chart, and a demo reset.
- **Light and dark mode**, self-hosted fonts, keyboard friendly, checked with axe.
- **Responsive.** Sidebar on desktop, bottom tab bar on phones, tables become card lists on small screens.

| | |
| --- | --- |
| ![Doctor profile](docs/screenshots/doctor-profile.jpg) | ![Patient dashboard](docs/screenshots/patient-dashboard.jpg) |
| ![Symptom guide](docs/screenshots/symptom-guide.jpg) | ![Doctor calendar](docs/screenshots/doctor-calendar.jpg) |
| ![Admin overview in dark mode](docs/screenshots/admin-overview-dark.jpg) | ![Mobile, dark](docs/screenshots/home-mobile-dark.jpg) |

## Tech

- **Client:** React 19, Vite 8, TypeScript 6, Tailwind CSS 4, React Router 8, TanStack Query, React Hook Form with zod, Radix primitives, Recharts, motion, `@react-pdf/renderer`
- **Avatars:** illustrated (DiceBear Lorelei, CC0), drawn by the server from a seed. No stock photos of real people.
- **Server:** Node, Express 5, Mongoose 9, zod 4, helmet, rate limiting, signed session cookie (`jose`), `google-auth-library`, Cloudinary for photos
- **Shared:** one package of zod schemas, types and IST time helpers used by both sides
- **Tests:** Vitest and Supertest (API, with Google verification mocked), Testing Library (components), Playwright with axe (end to end)
- **Hosting:** built for Vercel (static client and the Express app as a Vercel Function, daily cron for the demo reset) with MongoDB Atlas free tier

## Run it locally

You need Node 26 or newer. No accounts, keys or database are needed.

```powershell
git clone https://github.com/Avinash905/HealthBooker.git
cd HealthBooker
npm install
npm run dev
```

Open http://localhost:5173. With `MONGO_URI` unset, an in-memory MongoDB starts and fills with demo data (36 doctors, about 100 users, 370 appointments). Without `VITE_GOOGLE_CLIENT_ID` the Google button is hidden and the demo logins still work. Without Cloudinary keys, photo upload keeps your current avatar and says why.

The first time it runs, `mongodb-memory-server` downloads a MongoDB binary (about 150 MB). It is cached after that.

### Other commands

| Command | What it does |
| --- | --- |
| `npm run check` | Lint, typecheck and unit tests |
| `npm run test:e2e` | Builds the app and runs the Playwright tests against a throwaway database |
| `npm run build` / `npm start` | Production build, then serve it on one port |
| `npm run seed` | Fill the database named in `MONGO_URI` with demo data |
| `node scripts/shots.mjs <folder>` | Screenshot every page at several widths in light and dark |

## Deploy it (your accounts needed)

1. **Google sign-in.** In Google Cloud Console create an OAuth consent screen and an OAuth client of type *Web application*. Add your site URL and `http://localhost:5173` as authorized JavaScript origins. Copy the client ID.
2. **MongoDB Atlas.** Create a free M0 cluster, a database user, allow network access from anywhere (Vercel has no fixed IPs), and copy the connection string.
3. **Cloudinary (optional).** A free account gives you the three `CLOUDINARY_*` values for profile photos.
4. **Vercel.** Import the repository. The build settings come from `vercel.json`. Add these environment variables:

   | Variable | Value |
   | --- | --- |
   | `MONGO_URI` | Atlas connection string |
   | `SESSION_SECRET` | 32 or more random characters. The server won't start without it once `MONGO_URI` is set |
   | `TRUST_PROXY` | Only when self-hosting behind your own proxy: how many proxies are in front (usually `1`). Vercel and Render are detected. Leave it unset with no proxy, or a faked `X-Forwarded-For` header gets round the rate limits |
   | `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` | the same client ID |
   | `ADMIN_EMAILS` | your Google email, so you become a real admin |
   | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | optional |
   | `CRON_SECRET` | any random string; Vercel Cron sends it for the daily reset |
   | `VITE_SITE_URL` | the deployed URL, for link previews |

5. Run `npm run seed` once with `MONGO_URI` pointing at Atlas to load the demo data.

`/api/health` reports the database status, which is handy for an uptime check.

### Demo accounts and real people

The one-click demo accounts are open to anyone, so the server only lets them list, search, open, count or change demo and seeded records. A real person who books a made-up doctor is confirmed automatically, because no demo doctor can see the request. The daily reset rebuilds the demo data and leaves real accounts and their bookings in place.

### Known limits

- Rate limits are counted in memory. On Vercel each function instance keeps its own count, so the limits are looser under load. A shared store would be needed to make them strict.
- The daily reset writes in bulk to stay well inside the 60 second function limit. It has only been timed against the local in-memory database, not Atlas M0.
- The prescription PDF embeds fonts for Latin, Greek, Devanagari and Telugu text. For other scripts the app opens the browser's print window instead, where you can save a PDF.

## Project layout

```
client/   React app (pages, components, layouts, lib)
server/   Express app (routes, models, seed, tests); src/index.ts listens, src/app.ts is exported for Vercel
shared/   zod schemas, types and constants used by both
e2e/      Playwright tests
api/      Vercel Function entry
scripts/  dev runner, screenshots, icon generator
```

The previous version of this project is kept under the `v1-legacy` tag.

## Licence

MIT. See [LICENSE](LICENSE).
