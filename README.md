# Novahill College: secondary school website

A full-stack website for a Nigerian secondary school (JSS 1 to SSS 3). It has three parts:

- **Public website.** Home, about, academics, admissions with live fees, student life, news, calendar, contact and privacy pages.
- **Online admissions.** Parents apply in about ten minutes and track progress with a reference number. Staff review applications, schedule the entrance assessment, make offers and enrol the child as a student in one step.
- **Student portal and staff back office.** Students sign in to read published report cards and class notices. Staff manage admissions, messages, students, score sheets, result publication, classes and subjects, news, the calendar, portal notices, fees, staff accounts, roles, the audit log and school settings.

> **All content is sample content.** "Novahill College", the people, figures, fees and stories are illustrative. Change the school profile under **School settings**, and replace the copy in `src/content/site.ts`. The photographs are freely licensed Wikimedia Commons pictures of other Nigerian schools (see [Photos and slideshows](#photos-and-slideshows)); replace them with the school's own before launch.

## Stack

Built to the rules in `CLAUDE.md` (Design Year 2036).

| Layer | Choice                                                                                                                    |
| ----- | ------------------------------------------------------------------------------------------------------------------------- |
| App   | Next.js 16.4.5 (App Router, Server Components, Turbopack), React 19.3.1, TypeScript 5.9.3 strict                          |
| UI    | Tailwind CSS 4.3.4 with OKLCH tokens in `src/app/globals.css`, Radix UI primitives, Lucide icons, Sonner toasts, Recharts |
| Forms | React Hook Form with Zod schemas shared by client and server (`src/lib/validation/*`)                                     |
| Data  | Prisma 7.10.1 with `@prisma/adapter-pg`, PostgreSQL 17                                                                    |
| Auth  | Opaque DB-backed sessions, bcrypt (cost 12), jose JWTs for password-reset links only (30 minutes)                         |
| Mail  | nodemailer (`MAIL_TRANSPORT=log` prints mail to the console in development)                                               |
| Tests | Vitest (unit, component, integration), Playwright (end to end)                                                            |

Small helpers outside that list: `clsx` and `tailwind-merge` (class merging), `server-only`, `pg`, `tsx` and `dotenv`.

## Run it locally

You need Node 20.11 or newer, pnpm 9 and Docker Desktop.

```bash
docker compose up -d          # PostgreSQL 17 on port 5437 (plus a novahill_test database)
pnpm install
cp .env.example .env          # then set AUTH_SECRET to a long random value
pnpm prisma migrate dev       # create the tables
pnpm db:seed                  # sample school, safe to run again
pnpm dev                      # http://localhost:3000
```

Generate an `AUTH_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### Seeded sign-ins (development only)

| Who                     | Sign in at      | Username                      | Password           |
| ----------------------- | --------------- | ----------------------------- | ------------------ |
| Super Admin             | `/staff/login`  | `admin@novahill.example`      | `Novahill!Dev2026` |
| Principal               | `/staff/login`  | `principal@novahill.example`  | `Novahill!Dev2026` |
| Exams & Records Officer | `/staff/login`  | `exams@novahill.example`      | `Novahill!Dev2026` |
| Admissions Officer      | `/staff/login`  | `admissions@novahill.example` | `Novahill!Dev2026` |
| Communications Officer  | `/staff/login`  | `comms@novahill.example`      | `Novahill!Dev2026` |
| Teacher (Mathematics)   | `/staff/login`  | `k.adeyemi@novahill.example`  | `Novahill!Dev2026` |
| Student, JSS 1 Gold     | `/portal/login` | `NHC/2026/0001`               | `Student!2026`     |

The first student of each class has the student password. The seed refuses to run in production unless `SEED_STAFF_PASSWORD` and `SEED_STUDENT_PASSWORD` are set.

The seed is a target-state seed. A second run writes nothing, and the fingerprint line it prints stays identical.

## Commands

| Command                        | What it does                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| `pnpm dev`                     | Development server                                                                          |
| `pnpm build` / `pnpm start`    | Production build and server                                                                 |
| `pnpm lint` / `pnpm typecheck` | Must pass before a commit                                                                   |
| `pnpm test`                    | All Vitest projects (unit, component, integration)                                          |
| `pnpm test:db:setup`           | Migrate the `novahill_test` database for integration tests                                  |
| `pnpm test:e2e`                | Playwright on port 3100 (`E2E_PORT` to change, `PW_CHANNEL=chrome` to use installed Chrome) |
| `pnpm db:seed`                 | Seed or top up the sample school                                                            |
| `node scripts/smoke.mjs [url]` | Signs in as admin, teacher and student and checks 83 routes; prints a VERDICT line          |
| `pnpm check:bundle [url]`      | Gzipped first-load JavaScript per route on a production server (170 KB budget)              |
| `pnpm check:perf [url]`        | Mobile LCP and layout shift (4x CPU, 4G) per page; `ROUTES=a,b` limits the run              |
| `pnpm check:load [url]`        | Read-only load test: requests per second and latency percentiles per route                  |
| `pnpm backup:restore <file>`   | Restore a records backup (see Backups)                                                      |

## How it is organised

```
prisma/                schema, migrations, seed
src/app/(site)         public website
src/app/(auth)         staff and student sign-in, password reset
src/app/(portal)       student portal
src/app/(admin)        staff back office
src/app/api            route handlers: public/, auth/, admin/
src/server             services: every permission check and audit entry happens here
src/lib                env, db, CSRF, sessions, rate limits, RBAC, audit, validation, grading
src/components         ui/ primitives, site/ shell, admin/ shell, forms/
src/proxy.ts           CSP nonce, CSRF cookie and sign-in redirects (Next 16 "proxy")
src/instrumentation.ts validates the environment at server start
tests/                 unit, components, integration, e2e
```

Routes stay thin. Each one reads the body, calls a service and returns the result. The services check permissions again and write the audit trail inside the same transaction as the change.

## Security

- **Sessions.** Random opaque tokens; only their SHA-256 hash is stored. Staff, students and parents use separate cookies (`HttpOnly`, `Secure` in production, `SameSite=Lax`), with sliding and absolute expiry. The proxy only sends people without a cookie to sign in; whether a cookie's session is still good is decided by the server, so an expired or ended session lands on the sign-in page.
- **CSRF.** Every non-GET request needs a same-origin `Origin` (or `Referer`) and the double-submit cookie `ecom_csrf` echoed in `x-csrf-token`. The cookie name comes from `CLAUDE.md`.
- **Lockout.** Five failed sign-ins lock the account for 15 minutes. The message is the same for real and unknown accounts, so it cannot reveal who has an account.
- **Rate limits.** DB-backed counters protect sign-in, password reset, admissions, the status checker, the contact form and all staff and student writes. IP buckets apply when the platform supplies `x-forwarded-for` (Vercel does). Per-email and per-reference buckets always apply.
- **RBAC.** Permissions (listed in `src/lib/rbac/permissions.ts`) across the built-in roles with authority levels. Nobody can grant a role or permission that outranks them, and the last Super Admin cannot be demoted. A teacher with `result.enter` may only edit the class and subject pairs they are assigned to.
- **Audit log.** Append-only. It records actor, action, entity, a before/after field diff, IP and request id for every mutation, sign-in and export.
- **Other protections.** Zod validation on every input, a nonce-based Content-Security-Policy, CSV exports neutralise spreadsheet formulas, and password-reset links are single-use JWTs that expire in 30 minutes.
- **Startup checks.** The server refuses to start with an invalid environment, for example an `http://` APP_URL in production or a bcrypt cost below 12.

## Online payments

- **Providers.** Paystack and Flutterwave, through their hosted checkout pages. Parents pay fees from the parent portal; applicants pay the application and acceptance fees from their application page. With both providers switched on, the payer chooses.
- **Setting up.** Sign in as the Super Admin and open **Online payments**. Paste each provider's keys (test keys first), switch it on, press **Test connection**, and copy the webhook URL shown into the provider's dashboard. Flutterwave also needs a webhook secret hash: make one up, and enter the same value in both places. Saving asks for your password.
- **How keys are kept.** Secret keys and the hash are encrypted in the database with a key derived from `AUTH_SECRET`, never sent back to the browser (only the last four characters are shown), left out of the audit log, and every change emails the security contact. Rotating `AUTH_SECRET` makes saved keys unreadable, so enter them again afterwards.
- **How money is confirmed.** Never on the browser's word: the return page and the webhooks both ask the provider to verify the transaction, and the amount and currency must match exactly. Each payment remembers its provider, so switching one off never strands a payment in progress.
- **Development.** With no provider switched on, a built-in test checkout stands in (never in production). Environment variables (`PAYSTACK_SECRET_KEY`, `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_SECRET_HASH`) still work as a fallback, and `PAYMENTS_PROVIDER=off` switches online payment off entirely.

## WhatsApp chatbot

Families write to the school's number and the bot answers at once, day or night. Code: `src/server/whatsapp` (bot, chats, family, AI, Meta) and `src/lib/whatsapp` (pure parts); staff pages: **People → WhatsApp**.

- **Anyone can ask** for the admission steps, school fees, entrance dates, the calendar, the school bus, news, the address and a visit, check an application, or ask for a person. Every answer comes from the same settings, pages and tables as the website. People can tap, type the number or use their own words; greetings in Yoruba, Hausa, Igbo and Pidgin work too.
- **Parents can ask about their own child**: fees and balance, report cards with scores, attendance, homework and timetable. Two proofs are needed. WhatsApp says which number wrote, and it must be the one on a parent account linked to the child; and a six-digit code is emailed to that account or shown in the parent portal (**My account → Get a WhatsApp code**). The code never travels over WhatsApp, works once, lasts 15 minutes, and five wrong tries lock the number out for 15 minutes. A connection lasts 30 days and is checked again before every answer, so a changed number, an archived account or an unlinked child ends it at once. Unreleased results stay hidden and result PINs apply. Health notes, addresses and dates of birth are never sent.
- **What is kept.** Replies about a child, one-time codes and email addresses typed as proof are not stored: staff see a label instead. Chats are deleted by the nightly clean-up after the message retention period, and staff with `message.delete` can erase one at any time.
- **Staff** (`whatsapp.reply`: Super Admin, Principal, Admissions, Communications) see chats with the people waiting first, reply, take over from the bot and hand back. WhatsApp delivers typed replies only within 24 hours of the person's last message. **Try the bot** runs the real bot without WhatsApp; on the live site a practice chat has no phone number, so it can reach no family's details.
- **Connecting it** (`whatsapp.configure`: Super Admin only). **WhatsApp → Settings** has the steps, the callback URL and the verify token to paste at Meta. It needs a Meta Business app with the school's number, its phone number ID, a permanent access token and the app secret. Keys are encrypted like payment keys and need your password to change. The number then works only through the site, not in the WhatsApp app on a phone.
- **AI answers (optional, off).** With a Claude API key, questions the menu does not cover are answered by `claude-opus-5-5` from the public facts only. It is never given a student, parent, balance, result, or anything said to staff, and it cannot do anything except reply and suggest a menu choice. A daily limit caps the cost, and any failure falls back to the menu.
- **Phone numbers.** Since 2026 Meta identifies people by its own id and may leave the phone number out; the bot then asks for it with WhatsApp's "share my number" button and trusts only that. `WHATSAPP_API_VERSION` is v26.0; v21.0, which the notifications used before, is removed by Meta on 21 January 2027.
- **Notifications** (absences, fees, results and so on) go out through the same connection. Meta only delivers these as approved templates. Submit each under WhatsApp Manager → Message templates (category Utility, language English):

| Template name              | Body                                                                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nhc_application_received` | Dear {{1}}, {{2}} has received the application for {{3}}. Reference: {{4}}. Check progress any time at {{5}}                                                         |
| `nhc_assessment_scheduled` | Dear {{1}}, the entrance assessment for {{2}} at {{3}} is on {{4}}. Details: {{5}}                                                                                   |
| `nhc_offer_made`           | Dear {{1}}, good news: {{2}} has offered {{3}} a place. Please accept by {{4}}: {{5}}                                                                                |
| `nhc_results_published`    | Dear {{1}}, the {{2}} report card for {{3}} is now available on the {{4}} parent portal: {{5}}                                                                       |
| `nhc_absence_alert`        | Dear {{1}}, {{2}} was marked absent from {{3}} today, {{4}}. If this is unexpected, please call the school on {{5}}.                                                 |
| `nhc_fee_reminder`         | Dear {{1}}, {{2}} has an outstanding balance of {{3}} at {{4}}, due {{5}}. Pay online: {{6}}                                                                         |
| `nhc_payment_received`     | Dear {{1}}, {{2}} received your payment of {{3}} for {{4}}. Receipt {{5}}: {{6}}                                                                                     |
| `nhc_result_pin`           | Dear {{1}}, thank you for your payment to {{2}}. The result PIN for {{3}}, {{4}}, is {{5}}. Check the result at {{6}}                                                |
| `nhc_result_pin_fees`      | Dear {{1}}, thank you for paying the school fees for {{3}} in full. {{2}} gives you the {{4}} result PIN free: {{5}}. Check the result at {{6}} once it is released. |

## The app on a phone

Parents, students and staff can keep the site on their phone like any other app, with nothing to download from a store. The pages that show how are `/app` (parents), `/app/students` and `/app/staff`; they are linked from the footer, search, each sign-in page, the parent portal and the WhatsApp bot (`app`).

- **Three apps, not one.** `/app-manifest/[area]` gives each its own name, id and first page, so a parent who also works at the school can keep both. `src/lib/app-areas.ts` lists them; `appMetadata` puts the right manifest on that area's pages.
- **One button on Android.** The page waits for the browser's own offer and shows **Install**. `InstallCatcher` is a few lines in the page's head, because the offer can come before React has started and comes only once. An iPhone has no such button, so it gets the three steps with the icons to look for; a link opened inside WhatsApp, Facebook or Instagram is asked to move to a real browser first; a computer shows a QR code. Without JavaScript both sets of steps are in the page.
- **A menu along the bottom** of the parent and student portals on phones (`PortalTabs`).
- **Staying signed in.** A parent may tick **Keep me signed in on this phone**: 30 days without use, 90 days at most. It is off unless ticked and never offered to staff or students. **My account → Sign out everywhere**, a changed password or a paused account ends it.
- **Without a network.** `public/sw.js` keeps the last copy of pages already opened (report cards, timetables, the portal's first page) and clears them at sign-out.

## Entering results

Code: `src/app/(admin)/admin/results/sheet` (the page, `use-score-sheet.ts` for saving), `src/lib/score-entry.ts` (reading, moving on, pasting), `src/server/result-service.ts` (`saveScoreChanges`).

- **Where a teacher starts.** The dashboard and **Results** show that teacher's own sheets first, the unfinished ones on top, with what is left ("Exam: 12 to go").
- **On a phone** one score is shown at a time, in one column, with the number keypad, and the sheet goes to the next student by itself once no further digit could follow. **Find a student** is for scripts in any order: part of a name (accents not needed), the score, and it is ready for the next. On a computer all three scores sit side by side and the arrow keys work.
- **Pasting.** A column or block copied from Excel fills down; lines with a name or admission number go to that student in any order. Names that match nobody, or two people, are reported and never guessed. Undo takes it back.
- **It saves by itself**, and only the boxes that changed. Each change carries what the screen showed before; if somebody else changed that score meanwhile, nothing is overwritten and the teacher chooses **Keep mine** or **Use theirs**. Saving and publishing take turns on one lock per class and term, so a score can never slip in behind a publication.
- **Nothing typed is lost.** Scores not yet saved are kept on the device (no names, under the signed-in person, 14 days) and come back after a closed tab, a flat battery or a lost network.
- **Uploading the template** still works. An empty cell changes nothing.
- **Remarks** save only the students changed, show each average, offer a few suggested sentences and fill the days present from the register.

## Website editor

Staff with the **content.manage** permission (Super Admin, Principal and Communications Officer) change the public website without touching code:

- **Website pages** (`/admin/content`). Home, About, Academics, Admissions, Student life, Contact and the Gallery page: every headline, paragraph and section heading, every slideshow (add, remove, reorder slides, change their photos and captions), the page photos, and the lists on each page (values, milestones, leadership with optional portraits, junior subjects, senior streams, admission steps, what to bring, FAQ, clubs, houses, facilities). Text can use placeholders such as `{school}`, `{years}` or `{session}`, filled in from School settings.
- **Site pictures** (`/admin/pictures`). Every picture on the public pages, grouped by page. Choosing another saves at once, with Undo in the message that confirms it.
- **Picture editor.** From the board, the picker or the media library: crop to a shape, zoom, turn, mirror, brightness, contrast, colour, and the point that must stay in view when a page crops the picture. Every control is a slider or button as well as a drag. The server works from the original upload each time, so edits never pile up and "Back to the original" is exact; each edit gets a new file address, so no cache shows the old one. Built-in photos are part of the site and cannot be edited: upload a copy first.
- **Content settings** (`/admin/content-settings`). The announcement bar (with dates, in Lagos time), which home page sections show and in what order, the menu's pages, names and order, the footer note and social media links, and the link-preview picture and description. Hiding a page from the menu does not close it.
- **Site theme** (`/admin/site-theme`, permission **theme.manage**). See [Site themes](#site-themes).
- **Media library** (`/admin/media`). Upload pictures (resized, location data removed, a description required, consent confirmed), edit their descriptions and credits, and delete them. A picture still used on a page cannot be deleted. New pictures can also be uploaded from inside the editor's picture picker, without losing unsaved edits.
- **Safety.** The editor and the server validate with the same schema; each section can be reset to its original text; every save is audited with the before and after of the sections that changed. If a saved section ever becomes invalid, that section shows its original text and the rest of the page keeps the edits. A field added to a page later takes its original value and leaves what was saved alone.
- **Where things live.** Page definitions are in `src/lib/content/pages.ts`, the original text in `src/lib/content/defaults.ts`. News, the calendar, gallery albums, exam results, testimonials and fees keep their own staff pages; the school name, contacts and figures are in School settings.

## Site themes

`/admin/site-theme` changes how the website, the portals and the staff area look, with a live preview in light and dark that visitors do not see until it is saved.

- **Colours.** Seven ready themes (Campus Bright is the original), or your own: a main colour, a highlight colour and a strength. `src/lib/site-theme/theme.ts` builds every light, dark, on-photo and on-highlight token from those and moves the lightness until each text pairing passes AA, so no choice can make the site unreadable. `tests/unit/site-theme.test.ts` checks every theme and 504 custom combinations; the end-to-end test runs axe's contrast check on real pages in every theme, light and dark.
- **Logo.** A library picture. It replaces the drawn crest in the header, footer, sign-in pages, portals and printed documents, and in the browser tab and app icons. Without one, the crest and the icons are drawn in the theme's colours.
- **Also:** heading font (three, all with ₦ and the Yoruba letters), corners, light or dark or the visitor's device by default, whether visitors may switch, and the scroll story or a calm home page.
- **How it reaches pages.** One JSON document in `settings` (`site.theme`), validated by `siteThemeSchema`: only list choices and whole numbers, so nothing a person typed can reach the style sheet. The root layout adds one small `<style id="site-theme">`; the original theme adds nothing. Reduced motion and more contrast always win over the theme.
- **Adding a theme.** Add it to `THEME_PRESETS`; the tests cover it from there.

## Photos and slideshows

- **Where they are.** Website photos live in `src/assets/photos/` and are catalogued in `src/content/photo-credits.ts` (alt text, author, licence, source) and `src/content/photos.ts` (the image imports). Every one is credited on `/credits`; a unit test fails if a photo has no credit or an unsuitable licence.
- **Slideshows.** The home page hero and the About, Academics and Student life heroes are photo slideshows (`PhotoSlider`). They advance every 6.5 s, stop on hover, focus, pause or a chosen slide, never autoplay under reduced motion or in low-data mode, and only put the current and next photo in the page.
- **Gallery.** Staff manage albums under **Gallery**. The development seed creates five sample albums from the same photos, each credited in the photo viewer, which also has a play-slideshow button.
- **Replacing them.** Upload the school's own photos (taken with parents' consent) to the **Media library**, then choose them for each slideshow and page photo under **Website pages**: no code changes needed. Event photos go in **Gallery**. The built-in sample photos stay available in the picker; `/credits` lists them and any uploaded picture that has a credit.

## Look and motion

- **Style: Campus Bright**, unless staff choose another [theme](#site-themes). White and mint, school green and sun yellow, Plus Jakarta Sans headings over Inter, pill buttons, solid surfaces; light by default with a matching dark theme. Every colour, radius and font is a token in `src/app/globals.css`; the project `CLAUDE.md` records the decision and the rules (for example, yellow is a fill, never text on white).
- **The home page is one scroll story.** Each section pins and the next slides over it while the outgoing one fades to the incoming colour; a sun-yellow line down the left edge draws itself as you scroll and lights a bead at each section; content builds in with the scroll. It is CSS scroll timelines plus a few lines of JavaScript (`src/components/site/story.tsx`). Phones get stacked reveals; reduced motion, low-data mode, printing and browsers without scroll timelines get the plain page.
- **News photos.** A story shows the cover photo chosen in the news editor (media library or built-in photos). With none chosen, `src/lib/news-photo.ts` picks a built-in photo from the words in the headline, then the category. A picture used as a cover cannot be deleted from the media library, and a missing one falls back to the match.
- **Every other page keeps its own route.** Inner pages open with a mint band behind the floating header, and moving between pages uses the browser's view transitions.

## Performance

JavaScript measured on the production build on 2 December 2026 (`pnpm check:bundle`); speed and load on 30 November 2026 (`pnpm check:perf`, `pnpm check:load`). Legacy-browser polyfills load with `nomodule`, so modern browsers never fetch them, and they are excluded from the JavaScript figures.

| Route type                                                                                                 | Gzipped first-load JavaScript | Budget (170 KB) |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------- | --------------- |
| Content pages (home, about, academics, news, events, gallery, careers list, school bus, translated guides) | 155.0–161.6 KB                | Within          |
| Sign-in pages (staff, student, parent) and the app page                                                    | 158.1–158.6 KB                | Within          |
| Public forms (result checker, buy a PIN, newsletter, vacancy, alumni, safeguarding, contact)               | 161.0–162.5 KB                | Within          |
| Application form                                                                                           | 164.1 KB                      | Within          |

Every page starts from a shared 155 KB (React, Next.js, the header and footer), so a page has about 15 KB of its own before it reaches the budget.

**Staff pages** (`pnpm check:bundle:staff`, which signs in as the seeded administrator; start the server with `MFA_ENFORCEMENT=optional`). The dashboard and the list pages are within budget at 159–165 KB, and so are the score sheet (169.6 KB), remarks (164.6 KB), Site theme (170.0 KB, with nothing to spare), Content settings (169.8 KB), Site pictures and the Media library (164.9 KB): the picture editor and the picker load when their dialog opens. Pages with editing forms are over, because staff forms still use React Hook Form: add a student 179.9 KB, fees 179.6 KB, settings 178.7 KB, website page editor 180.9 KB, Classes & subjects 190.3 KB and exam results 211.7 KB.

- **Mobile (390 px, 4x slower CPU, 4G):** every measured page paints its largest element in 0.8–1.9 s (budget 2.0 s) with no layout shift (CLS 0.000). Total blocking time on the home page is about 1 s under that throttling: the slideshow and reveal effects hydrate there. Timings on a busy laptop vary a lot between runs; measure twice.
- **Load (one local server, 25 concurrent clients):** no errors; 95th percentile 0.4–0.7 s for most pages and 1.4 s for the home page (about 26 requests a second), whose server render runs the most queries. On Vercel each request gets its own function, so this is a floor, not a ceiling.
- **Accessibility:** `tests/e2e/accessibility.spec.ts` runs axe (WCAG 2.1 A and AA) on 23 public pages in both themes and 19 staff pages; all pass. `app-and-scores.spec.ts` adds the app pages, the portals and the score sheet at phone width, and the pop-up messages in the dark theme. `site-theme.spec.ts` repeats the contrast check on four public pages in every theme, light and dark. Automated checks catch only part of the problems, so keyboard and screen reader checks still matter.
- **Heavy code loads on demand.** Zod and the form schemas load when someone first validates a field. The search palette, mobile menu, dialogs, pop-out panels, toaster and dashboard chart load on first use or when the browser is idle.
- **Public forms use a small form hook.** `components/forms/form-lite.tsx` (about 2 KB) stands in for React Hook Form (about 14 KB) on every public and sign-in form, with the same register / handleSubmit / setError / Controller shape, and `lib/form-options.ts` holds just the choices those forms show, so a form page does not download every label in the app.
- **What is still over budget, and the way to fix it.** The staff editing pages above. Moving the simpler staff forms (student, fees, settings, page editor) to form-lite would bring most of them close to the budget; Classes & subjects and exam results also need their dialogs and grid to load on demand. React Hook Form stays where a form uses field arrays.
- **Repeat local runs.** End-to-end runs against localhost clear the loopback rate-limit counters first (`tests/e2e/global-setup.ts`). Against a production build, start it with `MFA_ENFORCEMENT=optional`, or senior staff test accounts are sent to set up two-factor sign-in first.

## Result PINs

- **Settings** (`/admin/result-pins`, permission `result_pin.manage`: Principal, Exams & Records Officer, Bursar). The price of a PIN, how many times it works on the checker, whether report cards in the portals need one, and whether a student whose term's school fees are paid in full gets the PIN free.
- **Buying.** Parents pay online on `/results/buy` (admission number and surname must match) or from the locked report card in the parent portal. The PIN is made in the same transaction that confirms the payment, shown on the receipt and emailed. Staff can issue PINs for cash payments and cancel PINs.
- **Free with fees.** With that switch on, the payment that clears a term's invoice (online or at the bursary) also creates the term's PIN and sends it to the family; **Send free PINs** catches up families who paid before it was switched on.
- **Checking.** `/results/check` takes the admission number, term and 12-digit PIN, uses the PIN once and keeps the result open for 30 minutes through an HttpOnly cookie (refreshing or printing does not use it again). Wrong guesses are rate limited per address and per admission number. PINs are stored only as a keyed hash plus an encrypted copy (for the receipt page).

## Student records

- **Archive** (`/admin/records`). Every student the school has had, including graduated, withdrawn and archived records: search by name, admission number or parent's phone, list a session's class, export CSV (audited; health notes are left out of the file).
- **Record sheet.** Photo, personal details (state of origin, LGA, religion, blood group, genotype, previous school, medical notes), family, the class in each session, and results, attendance and fees term by term. Printable.
- **Photos.** Passport photos are uploaded on the student's page, cropped to 3:4, stripped of location data and served only to signed-in staff. An enrolled applicant keeps the photo sent with the application.
- **Class history.** `student_class_history` records the class each student sat each session in (taken from their scores), so the record still reads correctly after promotions and renamed classes. It updates when a student is added or moved, after a promotion, and nightly.
- **ID cards** (`/admin/records/id-cards`). Credit-card size cards for a whole class or one student, two across on A4.

## Backups

- **Schedule.** The nightly job (`/api/cron/daily`) makes a weekly backup, one the night after each term ends and one the night after each session ends. Admins (`backup.manage`: Super Admin, Principal) can also back up on demand at `/admin/backups`. Kept: 8 weekly, 9 end-of-term, 10 on-demand, every end-of-session.
- **Contents.** Every school table, including stored files and photos, as gzipped JSON with a SHA-256. Live sign-ins, one-time tokens, rate-limit counters and the payment gateway keys are left out. Password hashes are included so a restore is complete: treat downloaded files as confidential.
- **The GitHub backup workflow** (`.github/workflows/backup.yml`) refuses to run in a public repository, because anyone could download its files. To use it, run it from a private copy.
- **Off-site copies.** Backups are stored in the same database. Download the end-of-term and end-of-session files and keep them elsewhere. On Neon, watch the storage quota: each backup is a full copy (about 7 MB for the sample data).
- **Restoring.** `pnpm backup:restore <file> --dry-run` checks a file. `pnpm backup:restore <file> --confirm <database name> --wipe` replaces the school's data in one transaction; without `--wipe` it only restores into an empty database (after `pnpm prisma migrate deploy`). Everyone signs in again afterwards, and the payment keys must be entered again.

## Community and day-to-day operations

- **Careers** (`/careers`, staff: Careers, `career.manage`). Vacancies with an online application and a PDF CV (private, only for staff with the permission). Unsuccessful applications are deleted by the retention clean-up.
- **Alumni** (`/alumni`, staff: Alumni, `alumni.manage`). Old students sign up; staff approve them and choose which stories (shared with consent) appear. Unapproved sign-ups are cleaned up; approved contacts can be exported.
- **Safeguarding** (`/safeguarding`, staff: Safeguarding, `safeguarding.manage`). The policy (editable), the designated lead from School settings, and a confidential form. Anonymous reports keep no name, contact or IP address; the alert email carries no details; every opening of a concern is audited; concerns are never auto-deleted.
- **School bus** (`/transport`, staff: School bus, `transport.manage`). Routes, stops, times, fees and seats; staff put students on stops, parents see the stop in the parent portal, drivers get a CSV rider list.
- **Pickup** (parent portal: Pickup list; staff: Pickup check, `pickup.check`). Parents list up to six adults who may collect their child, with an optional photo. Gate staff (the Gate & Security role, or any teacher) look a student up; each look-up is logged. `pickup.manage` lets the office edit the list for a parent.
- **Clubs** (student portal: Clubs; staff: Clubs, `club.manage`). Students join up to three clubs open to their class, within capacity.
- **Newsletter** (`/newsletter`, staff: Newsletter, `newsletter.manage`). A termly email built from published news. It goes to parents with a portal account (they can switch it off) and to website subscribers who confirmed by email. Every email has a signed one-click unsubscribe link; an interrupted send resumes without repeats.
- **Translated admissions guide** (`/admissions/yoruba`, `/hausa`, `/igbo`). Every word is editable under Website pages. **The original wording is a draft translation: have a fluent speaker of each language check it before relying on it.** The application form itself stays in English, and the guide says so.

## Pop-out panels

News stories and vacancies opened from a list on the public site, and messages, job applications and student records opened from their lists in the staff area, appear in a panel over the list (intercepted routes in the `@modal` slots of `src/app/(site)` and `src/app/(admin)/admin`). The address is the real page's, so it can be shared or bookmarked; Escape, the close button or Back closes the panel; reloading the address, or the panel's "Open as a full page" button, shows the ordinary full page. Do not add a catch-all route to a `@modal` slot at the top of a route group: it claims every URL for that layout and turns other sections' pages into 404s. The panel hides itself whenever the address is not its own instead.

## Deploying (Vercel + Neon)

1. Create a Neon database in London (`lhr1`) and set `DATABASE_URL`. `vercel.json` runs the site in London too, the nearest region to Nigeria: keep the two together, because every page asks the database several questions.
2. Set `APP_URL` to the https address, a fresh `AUTH_SECRET`, `MAIL_TRANSPORT=smtp` and the `SMTP_*` values, and optionally `SCHOOL_NOTIFY_EMAIL`.
3. Run `pnpm prisma migrate deploy` against the production database.
4. Deploy with `vercel --prod`.
5. A new site is a demonstration: hidden from search engines, with a notice on every public page. When the content is real, choose **Open to the public** under Website → Content settings.
6. Seed only with `SEED_STAFF_PASSWORD` and `SEED_STUDENT_PASSWORD` set. Then sign in as the Super Admin, create real staff accounts and archive the sample ones.

## Not included yet

- **Not in this site:** online exams (CBT), fee instalment plans, parent-teacher messages inside the portal, payroll and HR records, automatic timetable generation, and apps in the Play Store or App Store (the site installs as an app instead).
- **Draft translations.** The Yoruba, Hausa and Igbo admissions guides need checking by fluent speakers.
- **Everything that needs the school's own accounts or decisions** is ready but switched off until configured: payment provider keys, SMTP email, SMS and WhatsApp (Meta template approval), `CRON_SECRET` for the nightly jobs and backups, Entra ID single sign-on (`AUTH_ENTRA_ENABLED`), the safeguarding lead's contact, and the result PIN settings.
