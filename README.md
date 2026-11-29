# Mailzen

An iOS app (run through **Expo Go**) for sending job applications from **your own Gmail**. Anyone can create an account; each account connects its own Gmail relay and sees only its own data.

Enter an HR email, a company name and a designation. The app picks that designation's template (subject, body and resume PDF), fills in `{{company}}`, shows a preview, and sends it from your Gmail with the resume attached. Every send is kept in a permanent **Sent report**.

- **Backend:** Node.js 22 + Express 5 + TypeScript on Render (free), MongoDB Atlas M0, Cloudinary (private resume PDFs).
- **Mail:** Render's free tier blocks outbound SMTP (ports 25/465/587), so nodemailer/SMTP can't be used there; mail goes through a **Google Apps Script web app** (`apps-script/Code.gs`) that calls `GmailApp.sendEmail` as you. Sent mails appear in your Gmail **Sent** folder.
- **Mobile:** Expo SDK 58, Expo Router, React Query, one **axios** instance for every API call (token, refresh, retry), **react-hook-form + zod** for every form (`mobile/src/validation/forms.ts`), SecureStore (Keychain), Face ID / passcode app lock.
- **Cost:** ₹0. Every service runs on its free tier.

## Screens

| # | Screen | What it does |
|---|---|---|
| 1 | Login | Email + password. Shows attempts left, then "Locked until HH:MM" after 5 wrong passwords. Links to sign-up and forgot password |
| 1a | Create account | Name, email, password + confirm. Signs you in straight away |
| 1b | Forgot password | Emails a 6-digit code (15 min), then set a new password |
| 2 | App lock | Face ID / passcode on cold start and after 60 s in the background |
| 3 | Send | Today's limit, HR email, company, designation (only those with a template), auto-selected template |
| 4 | Preview | To / From / Subject / body with `{{company}}` filled in, resume chip, duplicate warning |
| 5 | Sent report | Search, stats (total, today, failed), filters, retry for failed mails, live status polling |
| 6 | Settings | Mail sending status, content counts, Face ID lock switch, sign out |
| 7 | Mail connection | Connect & test the Apps Script relay, setup steps, disconnect |
| 8 | Designations | Add, rename, delete (blocked while a template exists) |
| 9 | Email templates | One card per template |
| 10 | Template editor | Designation, subject, body with `+ {{company}}`, resume PDF, test mail to yourself |
| 11 | Security | Change password, login history, sign out of all devices |
| 12 | Profile | Edit your name (the From name on your emails), see your email, delete the account |

## 1. Free accounts you need

| Service | Used for | Free plan |
|---|---|---|
| [MongoDB Atlas](https://www.mongodb.com/atlas) | Database | M0 cluster |
| [Cloudinary](https://cloudinary.com) | Private resume PDFs | Free plan |
| [Render](https://render.com) | Backend hosting | Free web service |
| [UptimeRobot](https://uptimerobot.com) | Keeps the backend warm and alerts when it is down | Free, 5-min checks |
| [Sentry](https://sentry.io) | Error reports (optional) | Developer plan |
| [Expo](https://expo.dev) | Expo Go + EAS Update | Free |
| Google account | Apps Script mail relay | Free (100 recipients/day for a consumer Gmail) |

## 2. Apps Script mail relay (step by step)

1. Open <https://script.google.com> while signed in to the Gmail you send from, and click **New project**.
2. Delete the sample code, paste the whole of [`apps-script/Code.gs`](apps-script/Code.gs), and save.
3. **Project Settings** (gear) → **Script Properties** → **Add script property**:
   - Property: `RELAY_SECRET`
   - Value: the `APPS_SCRIPT_SECRET` value from `backend/.env` (a long random string)
4. **Deploy → New deployment** → type **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone** (the secret protects the endpoint)
5. Click **Deploy** and approve the permissions Google asks for (Gmail send, external requests).
6. Copy the **Web app URL**. It ends in `/exec`.
7. Put that URL in `backend/.env` as `APPS_SCRIPT_URL`. Then connect it from the app (**Settings → Mail sending → Connect**), or with `npm run seed-user -- --connect-relay`.

Notes:
- After editing `Code.gs`, use **Deploy → Manage deployments → Edit → New version**, so the URL stays the same.
- **Password reset emails** go through the server's own relay: `APPS_SCRIPT_URL` + `APPS_SCRIPT_SECRET` in the backend env (on Render too). Without them, "Forgot password" answers *not set up yet*. The reset mail has no attachment, which needs the `Code.gs` from 2026-11-29 or later. If yours is older, paste the new `Code.gs` and deploy a new version.
- Google's limit for a consumer Gmail is **100 recipients per day**, counted over a rolling 24 hours. The app's limit is also 100. It also reads Google's real remaining quota and uses the lower of the two.

## 3. Backend

### Local run

```bash
cd backend
npm ci
# backend/.env: fill MONGODB_URI, CLOUDINARY_*, APPS_SCRIPT_URL, SEED_USER_PASSWORD (see backend/.env.example)
npm run seed-user          # optional: creates the first account from SEED_USER_* (or sign up in the app)
npm run dev                # http://localhost:4000, also starts the mail worker
curl http://localhost:4000/health   # {"ok":true}
```

Checks: `npm run lint`, `npm run typecheck`, `npm test` (uses an in-memory MongoDB and fakes, no keys needed), `npm run test:coverage`.

API reference: [`backend/openapi.yaml`](backend/openapi.yaml).

For local live tests, use a separate database name in `MONGODB_URI` (`…mongodb.net/mailzen_dev?...`) so production data is never touched.

**Whole-app live test** (real Cloudinary and Gmail relay; sends 2 emails, only to `LIVE_TEST_RECIPIENT`, then deletes its own account and files):

```bash
npm run dev                                                  # terminal 1
node --env-file=.env test/live/whole-app.e2e.mjs            # terminal 2
```

Open gaps and what was verified: [`docs/GAP_ANALYSIS.md`](docs/GAP_ANALYSIS.md).

### Deploy to Render (free)

1. Render → **New → Web Service** → connect the GitHub repo.
2. Settings:
   - Root directory: `backend`
   - Runtime: Node. Add env var `NODE_VERSION=22`.
   - Build command: `npm ci --include=dev && npm run build` (`--include=dev` is needed because `NODE_ENV=production` would otherwise skip TypeScript)
   - Start command: `npm start`
   - Health check path: `/health`
3. Environment variables: Render → your service → **Environment → Add from .env** and upload `deploy/render.env`. Make it on your laptop (it is git-ignored) with production values:
   `NODE_VERSION=22`, `NODE_ENV=production`, `LOG_LEVEL=info`, `MONGODB_URI` (database `mailzen`), new `JWT_ACCESS_SECRET` and `ENCRYPTION_KEY` (not your dev ones; save them in your password manager), `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `APPS_SCRIPT_URL` + `APPS_SCRIPT_SECRET` (password reset emails), `ALLOW_REGISTRATION`, `TZ_DISPLAY=Asia/Kolkata`, `DAILY_SEND_LIMIT=100`, `SENTRY_DSN` (optional). Render sets `PORT` itself.
4. In Atlas → **Network Access**, allow `0.0.0.0/0`. Render's free tier has no fixed outbound IP.
5. Create your account by signing up in the app. (Or seed it from your laptop: set `MONGODB_URI` in `backend/.env` to the production database and run `npm run seed-user -- --connect-relay`.) If the app is only for you, set `ALLOW_REGISTRATION=false` on Render afterwards.

### UptimeRobot

Add an **HTTP(s)** monitor for `https://<your-service>.onrender.com/health` every **5 minutes**. It keeps the free instance warm, and `/health` also pings MongoDB, so you get an alert if either is down. The app still shows "Server is waking up…" if a request takes more than 3 s.

### Sentry (optional)

Create a Node project and put its DSN in `SENTRY_DSN`. If it is empty, Sentry is off. The backend never sends request bodies, headers, cookies or user info to Sentry.

## 4. Mobile (Expo Go)

```bash
cd mobile
npm ci
cp .env.example .env
# EXPO_PUBLIC_API_URL=http://<laptop-LAN-IP>:4000 for local, or https://<your-service>.onrender.com
npx expo start
```

Scan the QR code with the iPhone camera to open it in **Expo Go**. The phone and laptop must be on the same Wi-Fi for a local backend. Expo Go must be signed in to the same Expo account as the CLI.

`EXPO_PUBLIC_*` values are bundled into the app. Never put secrets in `mobile/.env`.

### Open the app without the laptop (EAS Update)

```bash
npm i -g eas-cli        # or use npx eas-cli@latest
eas login
eas init                # links the project to your Expo account (once)
eas update --branch production --message "v1"
```

Open the update in Expo Go: open the project on expo.dev → **Updates**, select the update and scan its QR code. Or open it from Expo Go's project list while signed in. Set `EXPO_PUBLIC_API_URL` to the Render URL before you publish. Expo's SDK 58 docs say Expo Go can load published updates that use only Expo Go-compatible libraries, which is all this app uses. Run `eas update` again after each change.

### Face ID in Expo Go

Expo's SDK 58 docs say Face ID is not available to projects running inside Expo Go on iOS. There, the lock screen uses the **device passcode**, and both buttons show the passcode prompt. Real Face ID needs a development build. The `faceIDPermission` text is already set in `app.json` for that.

## 5. Checks to do once

- **Cloudinary → Settings → Security → "Allow delivery of PDF and ZIP files":** enable it if downloads of PDFs fail. Resumes are stored as private `authenticated` raw files. The relay gets a signed download URL that expires in 10 minutes. Test the whole path once with **Send test mail to myself**.
- **MongoDB Atlas M0 inactivity:** Atlas can pause free clusters that have had no connections for a long time (check the current Atlas docs for the exact period). The UptimeRobot `/health` ping connects every 5 minutes, which keeps it active. If it is ever paused, resume it from the Atlas UI.

## 6. Secrets backup

Save these in your password manager:

| Secret | Where it lives | If lost |
|---|---|---|
| `ENCRYPTION_KEY` | Render env + `backend/.env` | The saved relay URL and secret can no longer be decrypted. Generate a new key, then reconnect the mail relay in the app |
| `JWT_ACCESS_SECRET` | Render env + `backend/.env` | Generate a new one. Everyone just signs in again |
| `RELAY_SECRET` (`APPS_SCRIPT_SECRET`) | Apps Script Script Properties + `backend/.env` | Set a new value in both places and reconnect |
| Your app password | You | Use **Forgot password?** in the app, or run `npm run reset-password -- you@example.com` |

Generate new values with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"     # ENCRYPTION_KEY
node -e "console.log(require('crypto').randomBytes(64).toString('base64url'))"  # JWT_ACCESS_SECRET
```

The real `.env` files are git-ignored. Only the `.env.example` files are committed.

## 7. Scripts (run from `backend/` with the right `MONGODB_URI` in `.env`)

| Command | What it does |
|---|---|
| `npm run seed-user` | Creates the first account from `SEED_USER_NAME` / `SEED_USER_EMAIL` / `SEED_USER_PASSWORD`. Refuses if any account exists (use sign-up after that) |
| `npm run seed-user -- --connect-relay` | Same, and first pings the relay, then saves `APPS_SCRIPT_URL` + `APPS_SCRIPT_SECRET` encrypted |
| `npm run logout-all` | Signs out every session of every account |
| `npm run reset-password -- you@example.com` | Prompts for a new password (hidden), clears the lock and signs out every session. The email can be left out when there is only one account |

## 8. Emails look like you sent them

Recruiters may discard mail that looks automated, so an application email carries nothing from this app:

- **From:** your Gmail address, with **your own name** (the name on your Mailzen profile). It is sent by your own Google account (Apps Script `GmailApp`), so it sits in your Gmail **Sent** folder with no "via" label and no extra headers.
- **Subject and body:** exactly your template, with only `{{company}}` (any case, spaces allowed) replaced. No footer, signature, tracking pixel or link is ever added. The body is plain text.
- **Attachment:** your resume under the file name you uploaded (e.g. `Asha_Verma_Resume.pdf`).
- **No template leftovers:** templates may use only `{{company}}`; any other `{{...}}` is refused when you save, and a mail that would still contain `{{...}}` is never sent.
- A test (`backend/test/genuine.test.ts`) checks the exact outgoing mail for all of this.

Only emails to yourself (password reset codes) say "Mailzen".

## 9. Security summary

- argon2id passwords, at least 8 characters, and the 10k most common passwords are blocked. 5 wrong passwords lock sign-in for 15 minutes. Every attempt is logged.
- 15-minute HS256 access tokens carry the token version. Refresh tokens are 48 random bytes, stored only as a SHA-256 hash, rotated on every use, and a reused refresh token ends the whole family. A token that was signed out simply stops working (it is not treated as theft). Logout-all, a password change and a password reset end every token at once.
- Sign-up: 5 per hour per IP; the same password policy; `ALLOW_REGISTRATION=false` closes it. Every account's designations, templates, resumes and sends are separate.
- Forgot password: always answers the same whether or not the email has an account. 6-digit code, stored only as a hash, valid 15 minutes, burned after 5 wrong tries, at most one email per minute. 5 code requests and 10 code checks per 15 min per IP.
- Delete account needs the password again and removes every record and stored resume.
- The relay URL and secret are stored with AES-256-GCM.
- Uploads must be PDF, at most 5 MB, start with `%PDF-`, parse with pdf-lib, and contain no `/JavaScript`, `/JS`, `/Launch`, `/EmbeddedFile`, `/RichMedia` or `/XFA`. Only then are they uploaded.
- helmet, a 20 kb JSON limit, rate limits (300 per 15 min overall, 10 sign-ins per 15 min, 5 sign-ups per hour, 30 sends per minute), zod on every input, escaped search regexes, and secrets redacted from logs.

## 10. Yearly maintenance

Expo Go supports only the newest Expo SDK. When Expo Go updates on the App Store (usually a few weeks after an SDK release), upgrade the app:

```bash
cd mobile
npx expo install expo@latest
npx expo install --fix
npx expo-doctor
```

Then fix anything the [SDK changelog](https://expo.dev/changelog) mentions, run `npm run typecheck && npm run lint`, and publish again with `eas update`.

## Repository layout

```
backend/       Express API, mail worker, scripts, tests, openapi.yaml
mobile/        Expo app (src/app = routes, src/api, src/components, src/lib, src/theme)
apps-script/   Code.gs, the Gmail relay
.github/       CI: lint, typecheck, tests (+ npm audit report)
PROGRESS.md    Build log
```
