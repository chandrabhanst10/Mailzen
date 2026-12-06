# Build progress — Mailzen (formerly Job Mailer)

Spec: `JOB_MAILER_BUILD_PROMPT.md` (§15 build order, §0.1 workflow).

| # | Feature | Status | Merge commit | Tag | Tests |
|---|---------|--------|--------------|-----|-------|
| 01 | Scaffold | ✅ | (direct on main) | v0.01 | lint, typecheck, 4 env tests pass |
| 02 | Server core | ✅ (live pending) | 880d7b2 | v0.02 | lint, typecheck, 11 tests |
| 03 | User + seed script | ✅ (live pending) | bdf9539 | v0.03 | lint, typecheck, 16 tests |
| 04 | Auth + login history + scripts | ✅ (live pending) | 3c4e8a6 | v0.04 | lint, typecheck, 29 tests |
| 05 | Designations CRUD | ✅ (live pending) | 8ec06bf | v0.05 | lint, typecheck, 34 tests |
| 06 | PDF safety + Cloudinary | ✅ (live ✅) | 7b93a69 | v0.06 | lint, typecheck, 45 tests |
| 07 | Templates CRUD | ✅ (live pending) | 62b27c9 | v0.07 | lint, typecheck, 51 tests |
| 08 | Apps Script relay + mail connection | ✅ (live pending) | 0e0c750 | v0.08 | lint, typecheck, 60 tests |
| 09 | Preview, send, worker, quota, test mail | ✅ (live pending) | 7608b5a | v0.09 | lint, typecheck, 79 tests |
| 10 | Report, retry, openapi | ✅ | 265dda6 | v0.10 | lint, typecheck, 83 tests, 92.6% line coverage |
| 11 | Expo scaffold, tokens, components, API client | ✅ | cefb5bd | v0.11 | tsc, expo lint, expo export ios, expo-doctor 20/20 |
| 12 | Login, app lock, tabs, banners | ✅ | e891d29 | v0.12 | tsc, expo lint, expo export ios; auth APIs curled locally |
| 13 | Send + Preview | ✅ (Expo Go test pending) | 9d26ab7 | v0.13 | tsc, expo lint, expo export ios; APIs curled locally |
| 14 | Sent report | ✅ | 6170bb2 | v0.14 | tsc, expo lint, expo export ios; APIs curled locally |
| 15 | Settings + Mail connection | ✅ | 7be3e0f | v0.15 | tsc, expo lint, expo export ios; APIs curled locally |
| 16 | Designations, Templates list, Template editor | ✅ (upload live test pending) | c6c5fbc | v0.16 | tsc, expo lint, expo export ios; APIs curled locally |
| 17 | Security screen (+ refresh rate-limit fix) | ✅ | b2fa671 | v0.17 | backend 85 tests; tsc, expo lint, expo export ios; APIs curled locally |
| 18 | Polish (a11y, states) | ✅ | f67a769 | v0.18 | tsc, expo lint, expo export ios; contrast ≥ 5.4:1 |
| 19 | README | ✅ | b3a8f9a | v0.19 | docs only; both packages re-checked on main |
| 20 | Final run | ✅ (live pending) | see git log | v0.20 | backend 85 tests, 92.72% lines, audit 0 high; mobile tsc, lint, doctor 20/20, export ios, audit 0 high |
| 21 | Full auth: sign-up, profile, forgot/reset password, delete account (user request, beyond the spec) | ✅ (reset mail live pending) | see git log | v0.21 | backend 104 tests, 93.1% lines; mobile tsc, lint, export ios; 38-step curl E2E + 9-step app-client E2E |
| 22 | axios API client + react-hook-form/zod forms (user request) | ✅ | see git log | v0.22 | mobile tsc, lint, export ios; 29-step axios + schema harness against the real backend (incl. real Cloudinary multipart upload) |
| 23 | Env cleanup, dead-code removal, whole-app live E2E, gap analysis (user request) | ✅ | see git log | v0.23 | backend 104 tests; whole-app live E2E 44/44 (real Cloudinary + Gmail relay); mobile tsc, lint |
| 24 | Rename to Mailzen; From = user's own name; no app trace in outgoing mail; Render env files (user request) | ✅ | see git log | v0.24 | backend 110 tests incl. `genuine.test.ts`; mobile tsc, lint, export ios |
| 25 | Remove seed-user script and SEED_USER_* keys (accounts come from sign-up) | ✅ | see git log | v0.25 | backend 110 tests; lint, typecheck |
| 26 | Remove last unused code; fix single-user wording (user request) | ✅ | see git log | v0.26 | backend 110 tests; mobile tsc, lint, export ios |
| 27 | Atlas connected; whole-app live E2E against Atlas; `npm run set-atlas-password` | ✅ | see git log | v0.27 | whole-app live E2E 44/44 on Atlas `mailzen_dev` + real Cloudinary + Gmail relay |

## Blocked

- ~~**GitHub push**~~ resolved 2026-11-29: remote `origin` = `https://github.com/chandrabhanst10/hunting.git` (HTTPS). `main`, every `feature/*` branch and tags `v0.01`–`v0.20` are pushed.
- **Live tests deferred (user decision, 2026-11-29):** the user will fill the `<FILL>` keys in `backend/.env` later and asked for the whole app to be built first. Each feature is committed after lint, typecheck and automated tests (mongodb-memory-server + fakes) pass; the live curl checks below are run once the keys arrive.

## Live tests pending

- [x] 02 `/health` against Atlas → `{"ok":true}` 200 (2026-11-29) ✅
- [x] 03 sign-up against Atlas `mailzen_dev` — whole-app live E2E 2026-11-29 ✅
- [x] 04 login, refresh rotation, password change ending old tokens — whole-app live E2E against Atlas ✅ (lockout and `TOKEN_REUSED` covered by tests and the earlier local live run)
- [x] 05 duplicate designation → `DESIGNATION_EXISTS` against Atlas ✅
- [x] 06 live Cloudinary upload/download/delete: `npx tsx --env-file=.env test/live/cloudinary-smoke.ts`. 2026-11-29: uploaded 1287-byte PDF to `job-mailer/resumes/…`, signed download 200 starting `%PDF-`, 404 after delete ✅
- [x] 07 template create / replace → old Cloudinary file gone / designation delete blocked — whole-app live E2E 2026-11-29 ✅
- [x] 08 live `PUT /v1/mail-connection` passes the real ping; secret stored encrypted — 2026-11-29 ✅
- [ ] 13 user opens the app in Expo Go and sends one test mail to themselves
- [x] 21 reset email live: relay ping OK (quota 100); `POST /v1/auth/forgot-password` for an account on `LIVE_TEST_RECIPIENT` → 202, no relay error, quota 100 → 98; the user confirmed the code email arrived (2026-11-29). Finishing the reset with the emailed code was skipped at the user's choice (covered by tests).
- [~] 09 live send + test mail reported `sent` by the relay; same `clientRequestId` gave the same send (no second mail) — **user to confirm the emails arrived with the PDF**

## Notes

- **Feature 27 (2026-11-29):** Atlas login fixed by the user; `backend/.env` (`mailzen_dev`) and `deploy/render.env` (`mailzen`) both connect. `/health` 200 with the Mongo ping. Whole-app live E2E against Atlas: 44/44 (2 more real emails to `LIVE_TEST_RECIPIENT`); afterwards all six collections are empty with their indexes in place. New `npm run set-atlas-password` updates the password in both files from a hidden prompt and tests the connection.

- **Feature 26 (2026-11-29):** removed `COMPANY_TOKEN`, the never-raised `UNKNOWN_PLACEHOLDER` code, `LIVE_TEST_RECIPIENT` from the server config (live test scripts read it from the environment directly) and 9 design tokens no screen used. OpenAPI and PROGRESS no longer describe a single-user app.

- **Feature 25 (2026-11-29, user request):** sign-up replaced the single-user seeding, so `npm run seed-user`, `SEED_USER_NAME/EMAIL/PASSWORD`, `createSingleUser` and `SeedError` are removed (also from `backend/.env`). Tests create accounts with `registerUser`. A user's `name` is now required in the model. `reset-password` and `logout-all` stay as recovery tools.

- **Feature 24 (2026-11-29):** app renamed **Mailzen** (display name, Expo slug/scheme, Face ID prompt, lock screen, packages, OpenAPI title, Cloudinary folder `mailzen/resumes`, databases `mailzen` / `mailzen_dev` / `mailzen_test`, keychain keys `mailzen.*` — anyone signed in must sign in once more). `SENDER_NAME` removed: the From name is always the account holder's own name; seeding needs `SEED_USER_NAME`. Outgoing mail audit: subject/body exactly the template, only `{{company}}` (any case/spacing) filled, original resume file name, nothing appended; other `{{...}}` refused at save and at send (`UNFILLED_PLACEHOLDER`). `Code.gs` sets the name only when present — **redeploy it**. Render env: `deploy/render.env` (+ `render-env.csv`), git-ignored, with new production JWT/encryption secrets.

- **Feature 23 (2026-11-29):** `backend/.env` fixed (duplicated `MONGODB_URI=` prefix, database `api_monitor` → `job_mailer_dev`, `SEED_USER_PASSWORD` `<FILL>` → empty, added `LOG_LEVEL`, `ALLOW_REGISTRATION`). **Atlas still rejects the credentials (`bad auth`) — the user must reset the database user's password.** `.env.example` files rewritten; `LOG_LEVEL` validated. Removed `cors`/`@types/cors` and unused code. Test-mail endpoint now returns `{ id, status }`. Whole-app live E2E (`backend/test/live/whole-app.e2e.mjs`): 44/44 with real Cloudinary and relay; 4 real emails went to `LIVE_TEST_RECIPIENT` over two runs. Gap list: `docs/GAP_ANALYSIS.md`. Nodemailer not adopted: Render free blocks outbound SMTP.

- **Feature 22 (2026-11-29, user request):** `mobile/src/api/client.ts` is now one axios instance (`api`): base URL, 60 s timeout, Bearer token in a request interceptor, a response interceptor that does one shared refresh on 401 and replays the request, one retry on network failure, slow-request banner, errors mapped to `ApiError`. `apiRequest()` keeps its signature (now on axios + zod response check), so hooks did not change. Every form uses react-hook-form with zod schemas from `mobile/src/validation/forms.ts` (limits mirror the backend) via `@hookform/resolvers`; server error codes are put on the matching field (`setServerFieldError`). Versions: axios 1.21.1, react-hook-form 7.92.0, @hookform/resolvers 7.0.6 (newest release older than two weeks; 7.0.9 was 5 days old). Also fixed: `TextField` let a caller's `onBlur` replace its own, so the focus border stuck after leaving a field. Harness (real `client.ts` + `forms.ts`, keychain stubbed, real backend + Cloudinary): 29/29; server log shows exactly 1 refresh for 3 parallel expired-token requests.

- **Feature 21 (2026-11-29, user request):** the spec was single-user; the user asked for full authentication. Added `POST /v1/auth/register`, `GET/PATCH/DELETE /v1/auth/me`, `POST /v1/auth/forgot-password`, `POST /v1/auth/reset-password`, and the Create account, Forgot password and Profile screens. All data was already scoped by `userId`, so accounts are isolated. `ALLOW_REGISTRATION=false` closes sign-up. The account name is now the From name (env `SENDER_NAME` is the fallback). Sessions record why they ended (`rotated` / `logout` / `reuse`), so a signed-out token gives `INVALID_REFRESH_TOKEN` instead of a false `TOKEN_REUSED`. `npm run reset-password` takes an email. Reset emails need `Code.gs` redeployed (attachment now optional) and `APPS_SCRIPT_URL` / `APPS_SCRIPT_SECRET` on Render.
- **Feature 21 E2E (in-memory DB, real server on :4100):** 38/38 curl checks: register, duplicate, weak password, /me, rename, no/bad/expired token, refresh rotation, reuse → family revoked, wrong-password countdown, logout, second device unaffected, forgot (relay off → 503), change-password ends old tokens, login history, logout-all, delete account. App client (real `client.ts`, keychain stubbed): 9/9 — 3 parallel requests with an expired token make exactly 1 refresh call; a refused refresh wipes the tokens and signals the login screen.

- Mobile uses **Expo SDK 58** (expo 58.1.0, React Native 0.88). `create-expo-app`'s default template moved to SDK 58, which Expo's SDK 58 post tied to the App Store Expo Go release. Check Expo Go → Settings shows SDK 58.
- **Face ID in Expo Go:** the SDK 58 docs say Face ID is not available to projects running in Expo Go on iOS; `authenticateAsync` falls back to the device passcode there. The lock screen works (passcode); real Face ID needs a development build.

## Local live checks (real backend on this Mac + in-memory MongoDB, no Atlas)

- 03 seed-user: created the user, second run refused ✅
- 04/12 curl: login 200; refresh rotates 200; reused refresh token → 401 `TOKEN_REUSED`; login history 200; 4 wrong passwords → `attemptsLeft` 4…1; 5th → 423 `ACCOUNT_LOCKED` ✅
- 05/13 curl: quota 200 `{remaining:100,limit:100}`; mail-connection `{connected:false}`; designation create 201, list 200, duplicate → 409 `DESIGNATION_EXISTS`; templates `[]`; preview and send → 409 `MAIL_NOT_CONNECTED` (relay not deployed yet) ✅
- 10/14 curl: report list 200 with summary; search `globex (` matches literally; `status=queued,processing` filter 200; retry failed → 202, retry again → 409 `SEND_NOT_FAILED`; the worker then picked the job and failed it with `MAIL_NOT_CONNECTED` ✅
- 08/15 curl: mail-connection GET 200; bad URL → 400 `VALIDATION_ERROR`; a non-existent Apps Script deployment → 502 `MAIL_RELAY_UNREACHABLE`; DELETE 204 ✅
- 16 curl: designation create 201, rename 200, delete 204; template without resume → `RESUME_REQUIRED`; JavaScript PDF → `RESUME_INVALID` (rejected before any upload). Template create/replace/delete and test mail need Cloudinary + relay keys (pending) ✅
- 17 curl: change-password wrong current → 400 `INVALID_CREDENTIALS`; common password → 400 `WEAK_PASSWORD`; success → 204 and the old access token → 401; logout-all → 204 and every session ends ✅
- 17 **bug found and fixed:** `/v1/auth/refresh` was sharing the strict sign-in limit (10/15 min), so normal token refreshes used up sign-in attempts. The spec puts that limit on login only. Refresh now has only the global limit; regression tests added.
- 18 accessibility: every text colour pair is ≥ 5.4:1 (lowest: success badge 5.40); inputs and selects use minHeight so Dynamic Type grows them instead of clipping; icon-only buttons have labels; every send/save button is disabled offline.

## Final run (2026-11-29)

- Backend: prettier ✔, `npm run lint` ✔, `npm run typecheck` ✔, `npm run test:coverage` → 13 files, **85 tests passed**, **92.72 % lines** (≥ 80 %), `npm run build` ✔, `npm audit --audit-level=high` → 0 vulnerabilities.
- Mobile: `tsc --noEmit` ✔, `expo lint` ✔, `expo-doctor` → 20/20, `expo export --platform ios` → 3.7 MB Hermes bundle ✔, `npm audit --audit-level=high` → 0 high (3 moderate, transitive Expo tooling).
- `v1.0.0` is **not tagged yet**: it is held until the live checks above pass with the real keys (Atlas, Cloudinary, Apps Script) and the Expo Go test mail is confirmed.

## §16 feature checklist

Legend: ✅ done and verified · 🟡 built and covered by automated tests, live check with real keys pending

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Accounts via in-app sign-up (changed from the spec's single seeded account at the user's request, features 21 and 25) | ✅ | `account.test.ts` / `users.test.ts`: sign-up, duplicate email refused, password policy, data separated per account; `ALLOW_REGISTRATION=false` closes sign-up |
| 2 | Email + password login, hashed password | ✅ | argon2id (`$argon2id$` asserted in `users.test.ts`); live login 200 |
| 3 | JWT access + rotating refresh tokens, logout | ✅ | `auth.test.ts` rotation/reuse/logout; live curl rotate 200, reuse → `TOKEN_REUSED` |
| 4 | Tokens in Keychain (SecureStore) | ✅ | `mobile/src/lib/secureStore.ts` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), used by `api/client.ts` |
| 5 | Face ID / passcode app lock | 🟡 | `lib/lock.tsx` (cold start + > 60 s background, setting in SecureStore), `app/lock.tsx`. In Expo Go iOS uses the passcode (Expo docs); needs an on-device check |
| 6 | 5 wrong passwords → 15-minute lock | ✅ | `auth.test.ts`; live curl attemptsLeft 4→1 then 423 `ACCOUNT_LOCKED` |
| 7 | Change password → logout on all devices | ✅ | `auth.test.ts`; live curl 204 then old token 401 |
| 8 | "Sign out of all devices" button + `npm run logout-all` | ✅ | `app/security.tsx`; `scripts/logout-all.ts`; live curl logout-all 204 |
| 9 | `npm run reset-password` | ✅ | `scripts/reset-password.ts` (hidden prompt, policy, clears lock, signs out everywhere); logic covered by `setPassword` tests |
| 10 | Login history (time, device, success/failure) | ✅ | `security.test`/`auth.test.ts` pagination; live curl 200; `app/security.tsx` |
| 11 | Mail via Apps Script relay from my Gmail (no SMTP) | 🟡 | `apps-script/Code.gs`, `services/mailRelay.ts`, worker; no SMTP/nodemailer anywhere. Needs deployed script |
| 12 | Clear error when the relay fails or the quota is used up | ✅ | `MAIL_RELAY_UNREACHABLE` / `MAIL_RELAY_BAD_SECRET` / `QUOTA_EXCEEDED` / `DAILY_LIMIT_REACHED` tested; report shows the reason; live 502 `MAIL_RELAY_UNREACHABLE` |
| 13 | Designation add/edit/delete; no duplicate names | ✅ | `designations.test.ts`; live 201/200/204 and 409 `DESIGNATION_EXISTS` |
| 14 | Designation with a template can't be deleted | ✅ | `designations.test.ts`, `templates.test.ts` (409 `DESIGNATION_HAS_TEMPLATE`); UI disables delete |
| 15 | One template per designation; only existing designations | ✅ | `templates.test.ts` (`TEMPLATE_EXISTS`, `DESIGNATION_NOT_FOUND`) |
| 16 | Template add/edit/delete with `{{company}}` | ✅ | `templates.test.ts`, `utils.test.ts`; editor with `+ {{company}}` chip |
| 17 | Resume: PDF ≤ 5 MB, safety check, private Cloudinary, old file deleted | 🟡 | `pdfSafety.test.ts`, `templates.test.ts` (old file deleted on fake storage); live: JavaScript PDF → `RESUME_INVALID`. Real Cloudinary upload/signed download/delete passed 2026-11-29 (smoke test); template replace via API pending Atlas |
| 18 | "Send test mail to myself" | 🟡 | `sends.test.ts` (test mail to own address, "Test Company"); live mail pending relay |
| 19 | HR email field with validation | ✅ | zod email on backend (`sends.test.ts`) and in the Send screen |
| 20 | Required company; fills `{{company}}`; saved in report | ✅ | `sends.test.ts` (render + snapshot), `report.test.ts` |
| 21 | Dropdown shows only designations with a template | ✅ | `hasTemplate` filter in `(tabs)/index.tsx`; `hasTemplate` tested |
| 22 | Preview before sending | ✅ | `sends.test.ts` preview; `app/preview.tsx` |
| 23 | Send through the Mongo queue with retries | ✅ | `sends.test.ts` worker success / backoff 30 s → 2 min / fail after 3 attempts; stuck-job re-queue; live worker run → `MAIL_NOT_CONNECTED` |
| 24 | Resume sent as a PDF attachment | 🟡 | 10-min signed URL passed as `attachmentUrl`; `Code.gs` attaches it as `application/pdf`. Needs a live mail |
| 25 | Double-send protection (idempotency key) | ✅ | `sends.test.ts` (same id → 200, one mail); one `clientRequestId` per Preview screen |
| 26 | Warning when the same HR email was used before | ✅ | `sends.test.ts` duplicate; "Already emailed this address" banner + "Send anyway" |
| 27 | Daily limit of 100 (uses Google's real remaining quota) | ✅ | `sends.test.ts` (local 100 and Google's lower quota); live quota 200 |
| 28 | Live deploy on Render; phone → live server → real test mail with PDF (user-confirmed) | ✅ | see git log | v1.0.0 | `/health` 200, 401/400 smoke checks, production DB `mailzen` created; test mail arrived |
| 28 | "Server is waking up…" banner | ✅ | `api/client.ts` (> 3 s → banner, 60 s timeout, one retry), `GlobalBanners.tsx` |
| 29 | Offline banner; Send disabled | ✅ | NetInfo `useIsOffline`; every send/save button disabled offline |
| 30 | Permanent report: email, company, designation, IST time, status | ✅ | no delete route for sends; `report.test.ts`; IST formatting in `lib/format.ts`, IST boundary tests |
| 31 | Retry button for failed mails | ✅ | `report.test.ts`; live retry 202 / 409 `SEND_NOT_FAILED` |
| 32 | Report search + pagination | ✅ | `report.test.ts` (escaped regex, cursor pages); live search |
| 33 | Validation, rate limits, secure headers, no secrets in logs | ✅ | zod everywhere; `serverCore.test.ts` (helmet, 20 kb, redaction); rate-limit tests |
| 34 | UptimeRobot ping + Sentry | 🟡 | `/health` pings Mongo (tested, 200/503); Sentry init when `SENTRY_DSN` set. Accounts to be created by the user (README) |
| 35 | GitHub Actions CI | 🟡 | `.github/workflows/ci.yml` (backend + mobile). Repo pushed 2026-11-29; check the first Actions run on GitHub |
| 36 | Unit + integration tests | ✅ | 85 tests, 92.72 % lines |
| 37 | README with setup, deploy, Apps Script, secrets backup | ✅ | `README.md` |
- **Feature 28 (2026-12-06):** Render service `Mailzen` (Free, Singapore, root `backend`) deployed from `main` at 5139152 and live at https://mailzen-hed2.onrender.com. Mobile `.env` points there. User signed up on the iPhone, connected Gmail and received the test mail with the PDF. Remaining for the user: set `ALLOW_REGISTRATION=false` on Render, UptimeRobot ping on `/health`, back up the production secrets.
