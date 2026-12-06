# Gap analysis — 2026-11-29

What was tested end to end, what is still open, and what to do about it.

## What was tested live

`backend/test/live/whole-app.e2e.mjs` drives every screen's API flow against the real backend process,
with the **real Cloudinary** account and the **real Gmail relay** (Apps Script). Only the database was a
throwaway local one, because the Atlas login fails (see G1). Result: **44 / 44 passed**.

| Screen | Checked |
|---|---|
| Sign-up / login | register, login, wrong password countdown, refresh rotation, change password ends old tokens |
| Mail connection | wrong secret → `MAIL_RELAY_BAD_SECRET`, non-Apps-Script URL rejected, real ping, URL + secret stored encrypted (`v1:` AES-GCM), Google's remaining quota read |
| Designations | add, case-insensitive duplicate, rename, too short, delete blocked while a template exists |
| Template editor | resume required, real upload to Cloudinary (private), unsafe PDF (`/JavaScript`) rejected, replace resume deletes the old Cloudinary file |
| Send → Preview | `{{company}}` rendered, duplicate warning, **real email delivered**, same `clientRequestId` never sends twice, refused when Gmail is disconnected |
| Test mail | "Send test mail to myself" delivered |
| Sent report | search, status filter, summary (total / today / failed), retry refused for a sent mail |
| Profile / security | rename, login history, delete account removes the data and the Cloudinary file |

Also verified earlier: the password reset email arrived (live), the app's axios client (one shared refresh for
parallel expired-token requests, network retry, session end → login screen), and all zod form rules.
Automated: backend 110 tests (93.6% lines), mobile typecheck + lint + iOS bundle + expo-doctor 20/20.

## Gaps

### Must fix before real use

| # | Gap | Impact | Fix |
|---|---|---|---|
| G1 | ✅ **Fixed 2026-11-29** (whole-app live E2E 44/44 on Atlas). Was: **Atlas rejects the login** in `MONGODB_URI` (`bad auth`). The URI also had the key pasted twice (`MONGODB_URI=MONGODB_URI=…`) and pointed at another project's database (`api_monitor`); both fixed in `backend/.env`, now `mailzen_dev`. | Backend cannot start against Atlas; nothing is saved for real | Atlas → **Database Access** → edit the user → set a new password (or add a user for this app) → put it in `MONGODB_URI`. Atlas → **Network Access** → allow `0.0.0.0/0` for Render |
| G2 | ✅ **Fixed 2026-12-06** (Render deploy live at `https://mailzen-hed2.onrender.com`, `mobile/.env` points to it; a real test mail with the PDF arrived from the phone). Was: **Backend not deployed.** The app pointed at the laptop (`192.168.1.6:4000`). | Works only on the same Wi-Fi with the Mac on | Deploy to Render (README §3), then set `EXPO_PUBLIC_API_URL` to the Render URL |
| G3 | **The app UI has not been tried on an iPhone in testing.** There is no iOS Simulator here (Xcode is not installed) and Expo Go on a phone can't be driven from this Mac. Everything below the UI is tested. | Layout or interaction bugs would not be caught | Open it in Expo Go and walk the screens once; or install Xcode so the Simulator can be used for checks |

### Should fix

| # | Gap | Impact | Fix |
|---|---|---|---|
| G4 | **Sign-up is open** (`ALLOW_REGISTRATION=true`) and **reset emails come from your Gmail**. | Anyone with the Render URL can make accounts, upload PDFs to your Cloudinary and trigger reset mails that count against your 100/day | If the app is just for you: create your account, then set `ALLOW_REGISTRATION=false` on Render |
| G5 | **Mail worker runs inside the web process.** Render free sleeps after 15 min idle. | Queued mails wait until the server wakes | UptimeRobot `/health` every 5 min (README) keeps it awake |
| G6 | **No monitoring yet:** `SENTRY_DSN` empty, UptimeRobot not set up. | Errors and downtime go unnoticed | Create both (free) and add the DSN |
| G7 | **CI result unknown.** CI is green (last checked before the first deploy). The repo is public. | A broken build could go unnoticed | Check GitHub → Actions once |

### Nice to have

| # | Gap | Fix |
|---|---|---|
| G8 | No automated UI tests for the mobile app (only typecheck, lint, bundle and the API-client harness). | Add `jest-expo` + React Native Testing Library tests for the forms and the client |
| G9 | Face ID works only in a development build; Expo Go falls back to the passcode. | Build with Xcode (free, re-install every 7 days) or the $99/yr Apple programme |
| G10 | Google's remaining-quota counter dropped by 2 for one reset email. | Google's own counting; the app already uses the lower of its own count and Google's |

## Fixed in this pass

- `backend/.env`: duplicated key in `MONGODB_URI`, wrong database (`api_monitor` → `mailzen_dev`),
  `SEED_USER_PASSWORD` still `<FILL>` (now empty — sign-up replaces it), missing `LOG_LEVEL` and `ALLOW_REGISTRATION`.
- `backend/.env.example` rewritten: grouped required / optional / local-only, how to generate each secret,
  no values on the same line as comments. `LOG_LEVEL` is now validated in `src/config/env.ts`.
- `mobile/.env.example` had a real-looking IP; now a placeholder with how to find yours.
- Removed unused code: `cors` + `@types/cors` (CORS is intentionally off), `validateBody`, `resetEnvCache`,
  `UserId`, `usePreview`, `canUseDeviceAuth`, five unused type aliases.
- `POST /v1/templates/:id/test` now answers `{ id, status }` like `POST /v1/sends` (it answered `{ sendId }`).

## Why not nodemailer

Render's free web services block outbound SMTP (ports 25, 465 and 587) since September 2025
([Render changelog](https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports)).
Nodemailer with Gmail sends over SMTP, so it would time out on Render free. It would work only on a paid
Render instance (about $7/month), which breaks the ₹0 rule, or on a host that allows SMTP. The Apps Script
relay sends over HTTPS, so it works on the free tier; it is already built and passed the live test.
