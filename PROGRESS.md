# Build progress

Spec: `JOB_MAILER_BUILD_PROMPT.md` (§15 build order, §0.1 workflow).

| # | Feature | Status | Merge commit | Tag | Tests |
|---|---------|--------|--------------|-----|-------|
| 01 | Scaffold | ✅ | (direct on main) | v0.01 | lint, typecheck, 4 env tests pass |
| 02 | Server core | ✅ (live pending) | 880d7b2 | v0.02 | lint, typecheck, 11 tests |
| 03 | User + seed script | ✅ (live pending) | bdf9539 | v0.03 | lint, typecheck, 16 tests |
| 04 | Auth + login history + scripts | ✅ (live pending) | 3c4e8a6 | v0.04 | lint, typecheck, 29 tests |
| 05 | Designations CRUD | ✅ (live pending) | 8ec06bf | v0.05 | lint, typecheck, 34 tests |
| 06 | PDF safety + Cloudinary | ✅ (live pending) | 7b93a69 | v0.06 | lint, typecheck, 45 tests |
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

## Blocked

- **GitHub push:** no `gh` CLI and SSH to GitHub is rejected on this Mac; no repo URL yet. The user chose to build locally first. Branches, merges and tags are made locally; push them all with `git push -u origin --all && git push origin --tags` once access works.
- **Live tests deferred (user decision, 2026-11-29):** the user will fill the `<FILL>` keys in `backend/.env` later and asked for the whole app to be built first. Each feature is committed after lint, typecheck and automated tests (mongodb-memory-server + fakes) pass; the live curl checks below are run once the keys arrive.

## Live tests pending

- [ ] 02 `curl /health` against Atlas → `{ok:true}`
- [ ] 03 `npm run seed-user` creates the user in `job_mailer_dev` and refuses a second time
- [ ] 04 live curl: login OK; 5 wrong passwords → `ACCOUNT_LOCKED`; refresh rotates; reused token → `TOKEN_REUSED`
- [ ] 05 live curl: duplicate designation → `DESIGNATION_EXISTS`
- [ ] 06 live Cloudinary upload/download/delete: `npx tsx --env-file=.env test/live/cloudinary-smoke.ts`
- [ ] 07 live curl: create template → replace resume → old file gone from Cloudinary → designation with template can't be deleted
- [ ] 08 user deploys `apps-script/Code.gs`; live `PUT /v1/mail-connection` passes the ping
- [ ] 13 user opens the app in Expo Go and sends one test mail to themselves
- [ ] 09 one live test mail with the PDF reaches `LIVE_TEST_RECIPIENT` (user confirms); resending the same `clientRequestId` creates no second mail

## Notes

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
