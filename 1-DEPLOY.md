# DEPLOY — مكتب الأستاذ محمد أشرف (law office app)

Single-file web app. Arabic (Egyptian), RTL, mobile-first. No build step on the server: the whole app is one `index.html`.

## Repo and publish

- Repo: `mohamed-ashraf-law/law-office`, branch `main`.
- Live: https://mohamed-ashraf-law.github.io/law-office/ (GitHub Pages, free tier).
- Source of truth for the app code is the workspace copy at `/downloads/lawoffice/src/lawApp.ts` + `src/app.css`, assembled by `/downloads/lawbuild/build.mjs` (standalone) and `host.mjs` (adds the Supabase auth/sync layer) into `hosted.html`, which is uploaded as `index.html`.

Publish steps:

1. Build: `cd /downloads/lawbuild && node build.mjs --out app.html && node host.mjs && cp hosted.html /downloads/index.html`
2. Syntax check before any upload — a stray `</body>` inside a template string has broken the page before:
   `python3` extract the first `<script>` block of `index.html` to a temp `.js` and run `node --check` on it.
3. Upload to the repo root: `https://github.com/mohamed-ashraf-law/law-office/upload/main`, pick the file input, choose `index.html`, commit.
4. Quirk: GitHub's web upload renames the file when a file with that name already exists, so you get `5-index.html`, `6-index.html`, ... instead of replacing. Fix by opening `/edit/main/<N>-index.html`, changing the "File name" field back to `index.html`, then committing twice (the first click opens the commit dialog, the second commits). If `index.html` already exists, delete it first via `/delete/main/index.html` (Commit changes... → Commit changes) and then upload.
5. Verify the deploy actually rendered, not just that the commit landed: poll the live URL with a cache-buster (`?cb=$RANDOM`) until the byte size changes and a string from the new build is present, e.g.
   `curl -s "https://mohamed-ashraf-law.github.io/law-office/?cb=1" -o /tmp/live.html; stat -c%s /tmp/live.html; grep -c '<a marker string from your change>' /tmp/live.html`
   Pages serves the old build for 1-3 minutes after a commit; a ~9379-byte page is the 404 placeholder, not the app. Then load the live URL in a browser and click through the changed screen before reporting.

## Supabase

- Project ref: `nbskfhrkzdwpcdflkoto` (URL `https://nbskfhrkzdwpcdflkoto.supabase.co`). Free plan; it pauses after ~7 days of inactivity, hence the `ping()` RPC and the keep-alive task.
- Tables: `office_members` (`user_id`, `office_id`, `phone`, `full_name`, `role`, `active`, `job_title`, `permissions`, `created_at`), plus the office document itself, loaded and saved through the `office-api` Edge Function (`{action:'load'}` / `{action:'save', doc}`). Staff accounts are created only server-side through the `admin-users` Edge Function (create / reset password / toggle active / permissions).
- Storage bucket: `case-docs` (private). Path layout is `<office_id>/...` per office.
- RLS: reads and uploads are allowed only to an authenticated, active member of that office — the policy checks `storage.foldername(name)[1] = office_members.office_id::text`. Deletes are admin-only (`role = 'admin'`). Policy names in the dashboard: "office docs read", "office docs insert", "office docs delete".
- Role lives in `office_members.role` (`admin` or `staff`). The app reads it at sign-in (`auth.role`) and gates the UI on it; the database enforces the storage deletes. Staff accounts are add-only in the UI: edit, delete, team management and restore are admin-only.

## Logins (vault item names only, no values)

- GitHub (repo + Pages): vault item `GitHub (law office app)`.
- App admin login (the office owner): vault item `Law office app login (github)`.
- Supabase dashboard / DB: `Supabase (law office app)`, `Supabase DB password (law office app)`.

Do not change the admin password during testing — the owner gets locked out. If it truly must change, say so in the same message that carries the new vault link.

## Where things live in index.html

`index.html` is three script blocks in order: the app itself (`createApp`, generated from `lawApp.ts`), the host extras (login gate markup and bootstrap), and `host-auth.js` (Supabase sign-in, member loading, doc load/save, doc upload/delete).

Inside the app script (line numbers from `lawApp.ts`, ~3730 lines; the built file shifts them, so search by name):

- Data: `save()` ~359 (calls `opts.save`), `saveRecord(kind, id, v)` ~3192 (every write, one branch per record kind), `upsert()` ~3144, state declarations ~340 (`search`, `docFilter`, `form`, `pendingDelete`). Dates: every date field must also be listed in `DATE_KEYS` (~line 61) or it saves as `DD/MM/YYYY` and downstream date math yields `null`.
- Screens: one `viewX()` per tab — `viewHome` ~1214, `viewDash` ~1282, `viewCases` ~2002, `viewClients` ~2086, `viewSessions` ~2122, `viewFees` ~2242, `viewDocs` ~2339, `viewTemplates` ~2469, `viewAssist` ~2591, `viewTasks` ~2907, `viewInvoices` ~2978, `viewReports` ~3072, `viewTeam` ~1893. Router: `render()` ~681, tab list `TABS` ~600.
- Permissions: `isAdminUser()` ~518, `ADMIN_ONLY_ACTS` ~516 (clicks stripped for staff), `can(section)` ~627 (per-account section permissions).
- Calendar (.ics): `icsStamp` ~766, `icsEsc` ~771, `icsFold` ~775, event builder with `VALARM TRIGGER:-PT1H` ~805; actions `ics-session` / `ics-case` / `ics-all` ~3424-3428. Cairo local times are converted to UTC (`Z`) in the builder.
- WhatsApp notify: `notifyMessage()` ~713, link builder ~742 (`https://wa.me/<20-prefixed digits>?text=<encoded>`), `notifyClient()` ~730, actions `notify-session` / `notify-case`.
- CSV export: `csvCell()` ~858 (UTF-8 BOM, DD/MM/YYYY, Arabic filenames), action `csv` ~3440.
- Print / PDF: `printDoc()` ~907 writes into `#law-print`; `@media print` rules are at `app.css` line 616 (hides everything except `#law-print`, letterhead de-duplicated).

## Checks before reporting

1. `node --check` the extracted app script (step 2 above), then deploy and confirm the live URL serves the new build.
2. Load the live URL yourself and click the changed screen at 390px; check `document.documentElement.scrollWidth === window.innerWidth` (no horizontal scroll).
3. Test staff-only behaviour with a temporary staff account (create from «الحسابات» as admin, password pattern used in testing, then delete the account). Never leave a test account behind.
4. Clear test rows before reporting: check cases, clients, sessions, payments, expenses, documents and deadlines in the live app and delete anything you created. State in the report that the data is clean, with the counts.
5. Local fallback: the standalone build (`app.html`) still runs offline with `localStorage`; keep it working, it is what the owner uses if Pages is down.
