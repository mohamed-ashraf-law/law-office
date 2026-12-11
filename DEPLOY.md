# DEPLOY — مكتب الأستاذ محمد أشرف (law office app)

Single-file web app. Arabic (Egyptian), RTL, mobile-first. No build step: the whole app is one `index.html`.

## Source of truth

- `index.html` in the repo root **is** the app. It is edited directly and committed to `main`. There is no build step between an edit and a deploy.
- **Obsolete, do not follow:** the old TypeScript build path (`/downloads/lawoffice/src/lawApp.ts` + `src/app.css`, assembled by `/downloads/lawbuild/build.mjs` and `host.mjs` into `hosted.html`). Those directories no longer exist in the build workspace and are not in the repo, so a rebuild from source is not possible. Do not try to run `build.mjs` / `host.mjs`, and do not reintroduce a build step without first putting the sources back in the repo.
- The old standalone `app.html` (offline localStorage fallback) is also not in the repo. The offline path still exists *inside* `index.html`: the second `<script>` block creates a standalone app instance over `localStorage` (`law-office-v1`) before the Supabase layer replaces it after sign-in. Keep that block working.
- When patching `index.html`, search by function name, not by line number: line numbers shift with every build that was uploaded, and the file is ~4600 lines.

## Repo and publish

- Repo: `mohamed-ashraf-law/law-office`, branch `main`.
- Live: https://mohamed-ashraf-law.github.io/law-office/ (GitHub Pages, free tier).

Publish steps:

1. Edit `index.html` directly (download it from the repo, patch it, keep a copy of the original for the diff).
2. Syntax check before any upload — a stray `</body>` inside a template string has broken the page before:
   `python3` extract the first `<script>` block of `index.html` to a temp `.js` and run `node --check` on it.
3. Upload to the repo root: `https://github.com/mohamed-ashraf-law/law-office/upload/main`, pick the file input, choose `index.html`, commit.
4. Quirk: GitHub's web upload renames the file when a file with that name already exists, so you get `5-index.html`, `6-index.html`, ... instead of replacing. Fix by opening `/edit/main/<N>-index.html`, changing the "File name" field back to `index.html`, then committing twice (the first click opens the commit dialog, the second commits). If `index.html` already exists, delete it first via `/delete/main/index.html` (Commit changes... → Commit changes) and then upload. The rename happens even right after a delete (the upload page still prefixed the name on 2026-12-11), so expect to do the rename step every time.
5. Verify the deploy actually rendered, not just that the commit landed: poll the live URL with a cache-buster (`?cb=$RANDOM`) until the byte size changes and a string from the new build is present, e.g.
   `curl -s "https://mohamed-ashraf-law.github.io/law-office/?cb=1" -o /tmp/live.html; stat -c%s /tmp/live.html; grep -c '<a marker string from your change>' /tmp/live.html`
   Pages serves the old build for 1-3 minutes after a commit; a ~9379-byte page is the 404 placeholder, not the app. Then load the live URL in a browser and click through the changed screen before reporting.
6. The browser also caches the old page: a plain revisit can render the previous build even after Pages is updated. Always load the live URL with a query string (`?v=$RANDOM`) and confirm a marker from your change is in the DOM before testing behaviour.

## Supabase

- Project ref: `nbskfhrkzdwpcdflkoto` (URL `https://nbskfhrkzdwpcdflkoto.supabase.co`). Free plan; it pauses after ~7 days of inactivity, hence the `ping()` RPC and the keep-alive task.
- Tables: `office_members` (`user_id`, `office_id`, `phone`, `full_name`, `role`, `active`, `job_title`, `permissions`, `created_at`), plus the office document itself, loaded and saved through the `office-api` Edge Function (`{action:'load'}` / `{action:'save', doc}`). Staff accounts are created only server-side through the `admin-users` Edge Function (create / reset password / toggle active / permissions).
- Storage bucket: `case-docs` (private). Path layout is `<office_id>/...` per office.
- RLS: reads and uploads are allowed only to an authenticated, active member of that office — the policy checks `storage.foldername(name)[1] = office_members.office_id::text`. Deletes are admin-only (`role = 'admin'`). Policy names in the dashboard: "office docs read", "office docs insert", "office docs delete".
- Role lives in `office_members.role` (`admin` or `staff`). The app reads it at sign-in (`auth.role`) and gates the UI on it; the database enforces the storage deletes. Staff accounts are add-only in the UI: edit, delete, team management and restore are admin-only.
- The whole document is one JSON blob saved by the app 600 ms after any change (`saveDoc` in the third `<script>` block). There is no per-row API, so testing against the live doc means creating a row and deleting it, then checking the counts.

## Logins (vault item names only, no values)

- GitHub (repo + Pages): vault item `GitHub (law office app)`.
- App admin login (the office owner): vault item `Law office app login (github)`.
- Supabase dashboard / DB: `Supabase (law office app)`, `Supabase DB password (law office app)`.

Do not change the admin password during testing — the owner gets locked out. If it truly must change, say so in the same message that carries the new vault link.

## Where things live in index.html

`index.html` is three script blocks in order: the app itself (`createApp`), the standalone localStorage wrapper (creates `window.lawApp` over `law-office-v1`), and the host layer (`host-auth` style code: Supabase sign-in, member loading, doc load/save, doc upload/delete). The host layer replaces the standalone instance after sign-in; both attach delegated click handlers, so an action taken while signed in can also be written to the browser's `localStorage` copy — clear test rows from both.

Inside the app script (search by name):

- Data: `save()` ~359 (calls `opts.save`), `saveRecord(kind, id, v)` (every write, one branch per record kind), `upsert()`, state declarations (`search`, `docFilter`, `form`, `pendingDelete`). Dates: every date field must also be listed in `DATE_KEYS` or it saves as `DD/MM/YYYY` and downstream date math yields `null`. Current keys: `date`, `openedAt`, `dueAt`, `issuedAt`, `from`, `to`, `judgmentDate`, `finalDate`, `startDate`.
- Screens: one `viewX()` per tab — `viewHome`, `viewDash`, `viewCases`, `viewClients`, `viewSessions`, `viewFees`, `viewDocs`, `viewTemplates`, `viewAssist`, `viewTasks`, `viewInvoices`, `viewReports`, `viewTeam`. Router: `render()`, tab list `TABS`.
- Weekly report (التقارير, admins only): `weekBlock()` (date pickers, presets, KPIs, WhatsApp and print buttons), `weekData()`, `weekText()`, `weekRangeLabel()`; state `weekFrom` / `weekTo`; actions `week-apply`, `week-preset`, `week-wa` (wa.me to the office phone), `print-week`.
- Task priority: `TASK_PRIORITIES` (`عالية` / `متوسطة` / `منخفضة`, default متوسطة), `taskPriority()`, `priorityRank()`, `priorityBadge()`, `todaySummaryCard()` (the «ملخص اليوم» card on home), and `tasksSorted()` (priority first, then due date). Badge CSS: `law-badge--p-high`, `law-badge--p-mid`, `law-badge--p-low`.
- Archive (الأرشيف): the `archivedAt` date string on a case record marks it archived; `caseArchived()`, `activeCases()`, `archivedCases()`, `archiveCard()` (read-only card), `archiveList()`; actions `archive` / `unarchive` (both admin-only, in `ADMIN_ONLY_ACTS`); the archive search box uses `search.archive` with `data-live-list="archive"`. Active counts (dashboard, case list, weekly report, cases CSV) use `activeCases()`; money totals still include archived cases.
- Appeal deadlines (مواعيد الطعن والاستئناف): `deadlineConfirmed()` (only the office-entered `finalDate` counts), `deadlineEstimate()` (`startDate` or `judgmentDate` + `days`), `deadlineEnd()` / `deadlineDaysLeft()` (confirmed date only — anything unconfirmed returns `null` and never alerts), `deadlineSortKey()`, `deadlineForm()`, `deadlineRow()`, `deadlinesFor()`, `DEADLINE_KINDS`, `DEADLINE_BASES`. The red «مواعيد قاربة» card in `viewHome` filters on `deadlineDaysLeft`, so it only ever shows confirmed dates. Do not make the date+days arithmetic authoritative, and do not auto-fill or migrate `finalDate`.
- Permissions: `isAdminUser()`, `ADMIN_ONLY_ACTS` (clicks stripped for staff), `can(section)` (per-account section permissions).
- Calendar (.ics): `icsStamp`, `icsEsc`, `icsFold`, event builder with `VALARM TRIGGER:-PT1H`; actions `ics-session` / `ics-case` / `ics-all`. Cairo local times are converted to UTC (`Z`) in the builder.
- WhatsApp notify: `notifyMessage()`, link builder (`https://wa.me/<20-prefixed digits>?text=<encoded>`), `notifyClient()`, actions `notify-session` / `notify-case`.
- CSV export: `csvCell()` (UTF-8 BOM, DD/MM/YYYY, Arabic filenames), action `csv`.
- Print / PDF: `printDoc()` writes into `#law-print`; `@media print` rules hide everything except `#law-print`, letterhead de-duplicated.

## Checks before reporting

1. `node --check` the extracted app script, then deploy and confirm the live URL serves the new build (cache-buster, marker string, byte size).
2. Load the live URL yourself (with `?v=$RANDOM`) and click the changed screen at 390px; check `document.documentElement.scrollWidth === window.innerWidth` (no horizontal scroll).
3. Test staff-only behaviour with a temporary staff account (create from «الحسابات» as admin, password pattern used in testing, then delete the account). Never leave a test account behind.
4. Clear test rows before reporting: check cases, clients, sessions, payments, expenses, documents and deadlines in the live app and delete anything you created. Read the counts back from the signed-in app (`window.lawApp.getData()`) after a reload, so you are reporting the server copy and not just the browser's cache. State in the report that the data is clean, with the counts.
5. Local fallback: the standalone instance inside `index.html` still runs offline with `localStorage`; keep it working, it is what the owner uses if Pages is down.
