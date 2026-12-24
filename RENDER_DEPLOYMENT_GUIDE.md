# GeoAttend — Single-Service Render Deployment Guide

This guide describes how to deploy **GeoAttend – Smart Workshop Attendance System** as **one Render Web Service** serving both the React + Vite frontend and the Node.js + Express backend under a single public HTTPS URL.

> **Architecture**: Express serves the built React app from `frontend/dist` and handles all API routes under `/api`. Unknown `/api/*` paths return JSON `404` responses, and all other `GET` paths serve `frontend/dist/index.html` so React Router navigation and page refreshes work directly.

---

## 1. Prerequisites

1. A GitHub repository containing your latest prepared code:
   `https://github.com/vasanth982/GeoAttend-Smart-Workshop-Attendance-System`
2. A Render account: https://render.com
3. A **persistent managed MySQL 8 database** hosted outside your personal computer (Render does not provide managed MySQL directly). Examples include Aiven for MySQL, TiDB Cloud, DigitalOcean Managed MySQL, Railway MySQL, or AWS RDS.
   - Ensure the database is accessible over the network with strong credentials and TLS/SSL if required by your provider.
   - Do **not** point Render at `localhost` or your personal computer.
4. *(Optional)* Gmail SMTP app credentials if you explicitly intend to enable email sending.

---

## 2. Prepare the Production MySQL Database

Before starting the Render service, initialize the schema in your managed MySQL database:

1. Obtain your database connection details from your MySQL provider:
   - Host (`DB_HOST`)
   - Port (`DB_PORT`, usually `3306` or a provider-assigned port)
   - Username (`DB_USER`)
   - Password (`DB_PASSWORD`)
   - Database name (`DB_NAME`, for example `defaultdb` or `geoattend_prod`)
   - Whether TLS/SSL is required (`DB_SSL`) and any provider CA certificate (`DB_SSL_CA`)
2. Create the tables using `backend/database/database.sql`.
   - **Important**: Lines 1–2 of `backend/database/database.sql` contain:
     ```sql
     CREATE DATABASE IF NOT EXISTS geoattend_db ...;
     USE geoattend_db;
     ```
   - If your managed MySQL provider assigns a different database name (or forbids `CREATE DATABASE`), connect directly to your assigned database and execute only the `CREATE TABLE IF NOT EXISTS ...` statements from `backend/database/database.sql` (or replace `geoattend_db` in your temporary SQL execution with your assigned database name).
   - **Do not** run `database.sql` against a database that already contains live data.
   - **Do not** import `backend/database/sample.sql` unless you intentionally want a sample workshop row.
   - **Do not** run `npm run migrate:emails:apply` on a fresh database created from `database.sql` (it already includes `notification_type` and `uq_notification_student_workshop_type`, and the migration script is explicitly guarded for the legacy local `geoattend_db` upgrade).

### Important `ALLOW_LIVE_DATABASE` safety rule

`backend/config/databaseSafety.js` blocks startup whenever `DB_NAME` is literally `geoattend_db` unless `ALLOW_LIVE_DATABASE=true` is explicitly set:

- If your production database name is **not** `geoattend_db` (for example, `defaultdb` or `geoattend_prod`), keep `ALLOW_LIVE_DATABASE=false` (or omit it).
- If your production database name **is** literally `geoattend_db`, you must explicitly set `ALLOW_LIVE_DATABASE=true`.

---

## 3. Create the Single Render Web Service

1. Sign in to the [Render Dashboard](https://dashboard.render.com/).
2. Click **New +** → **Web Service**.
3. Connect your GitHub account and select the repository:
   `vasanth982/GeoAttend-Smart-Workshop-Attendance-System`
4. Configure the service settings:

| Setting | Value |
| --- | --- |
| **Name** | Choose a unique name (e.g., `geoattend`) |
| **Region** | Choose a region close to your users and MySQL database |
| **Branch** | `main` |
| **Root Directory** | *(Leave blank — repository root)* |
| **Runtime** | `Node` |
| **Build Command** | `npm ci --prefix backend && npm ci --prefix frontend && npm run build --prefix frontend` |
| **Start Command** | `npm start --prefix backend` |
| **Health Check Path** | `/api/health` |

> **Why `npm ci`?** Both `backend/package-lock.json` and `frontend/package-lock.json` are committed and in sync (lockfile v3). Because `frontend/package.json` specifies `"latest"` for React and Vite, `npm ci` ensures Render installs the exact tested versions from the lockfiles.
>
> **Node.js version note**: `vite@8.4.3` requires Node `^20.19.0 || >=22.12.0`. Set `NODE_VERSION=22` (or newer LTS) in Render environment variables so both build and runtime satisfy all engine requirements.
>
> **Do not** create a separate Render Static Site for the frontend or a second Web Service for the backend.

---

## 4. Environment Variables

Add these in Render → your Web Service → **Environment**. Never commit real values or `.env` files to GitHub.

### Required Environment Variables

| Variable | Example / Format | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables production mode, `trust proxy`, strict default CORS, and binding to `0.0.0.0`. |
| `NODE_VERSION` | `22` | Ensures Render uses Node >= 22.12.0 (required by Vite 8.4.3). |
| `DB_HOST` | `<your-mysql-host>` | Hostname of your managed MySQL database (never `localhost`). |
| `DB_PORT` | `<your-mysql-port>` | Port of your managed MySQL database (typically `3306` or provider-assigned). |
| `DB_USER` | `<your-mysql-user>` | MySQL user with read/write access to your GeoAttend database. |
| `DB_PASSWORD` | `<your-mysql-password>` | Secret password for the MySQL user. |
| `DB_NAME` | `<your-mysql-database>` | Name of the production MySQL database. |
| `JWT_SECRET` | *(generate 48 random bytes)* | Signing secret for JWTs. Must be ≥ 32 bytes, high-entropy, and not a placeholder. |

Generate a strong `JWT_SECRET` privately on your computer (do not share or commit it):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

*(Note: Render automatically injects `PORT` and `RENDER=true` and `RENDER_EXTERNAL_URL` at runtime. Do not hardcode `PORT` unless required.)*

### Conditionally Required / Recommended Environment Variables

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `ALLOW_LIVE_DATABASE` | `false` (default) | Must be `true` **only** if `DB_NAME` is literally `geoattend_db`. |
| `DB_SSL` | `true` or `false` | Set `true` if your managed MySQL provider requires TLS/SSL connections (enforces `rejectUnauthorized: true`). |
| `DB_SSL_CA` | *(PEM cert text)* | Optional CA certificate PEM string (literal `\n` escapes supported) if your MySQL provider uses a private CA. |
| `JWT_EXPIRES_IN` | `1d` | JWT session lifetime (defaults to `1d`). |

### Optional Production URL & CORS Variables

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `CORS_ORIGIN` | *(leave unset for single-service)* | Comma-separated list of **additional** allowed cross-origin URLs (e.g., a custom domain or separate origin). Same-origin requests matching the server host and `RENDER_EXTERNAL_URL` are automatically allowed. |
| `FRONTEND_URL` | *(your public Render or custom URL)* | Base URL used inside workshop announcement email links. When unset, automatically falls back to `RENDER_EXTERNAL_URL` (and `http://localhost:5173` only in local dev). |

> **Frontend `VITE_API_URL`**: Leave `VITE_API_URL` **unset** in Render. When unset in a production build, `frontend/src/services/api.js` automatically defaults to same-origin `/api`. Only set `VITE_API_URL` if you ever intentionally point the frontend at a different API origin.
>
> *(Note: If you have a local `frontend/.env` file, Vite reads it during local builds, so a local `npm run build` may bake your local `VITE_API_URL`. Because `frontend/.env` is ignored by Git, Render will not have it and will cleanly build with `/api`.)*

### Optional Email Variables (Fail-Closed by Default)

Emails and scheduled reminders are **disabled by default**. Leave these disabled until you intentionally configure and verify SMTP.

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `EMAIL_MODE` | `disabled` | `disabled` (default), `test` (redirects all email to `EMAIL_TEST_RECIPIENT` and requires `DB_NAME` ≠ `geoattend_db`), or `live`. |
| `ENABLE_AUTOMATIC_REMINDERS` | `false` | Keeps the 15-minute `node-cron` reminder job off unless explicitly set to `true` with `EMAIL_MODE` set to `test` or `live`. |
| `EMAIL_TEST_RECIPIENT` | *(single email)* | Required only when `EMAIL_MODE=test`. |
| `EMAIL_HOST` | `smtp.gmail.com` | SMTP server hostname (only needed when `EMAIL_MODE` is `test` or `live`). |
| `EMAIL_PORT` | `587` | SMTP port (`587` for STARTTLS, `465` for SSL). |
| `EMAIL_SECURE` | `false` | `true` for port `465`, `false` for port `587`. |
| `EMAIL_USER` | `<your-smtp-user>` | SMTP login address. |
| `EMAIL_PASS` | `<your-app-password>` | SMTP password / Gmail App Password. |
| `EMAIL_FROM` | `GeoAttend <your-address>` | Sender header for outgoing emails. |

> **Render Free Tier Note**: Render blocks outbound SMTP ports (`25`, `465`, `587`) on some free plans/tiers. Verify Render's current outbound SMTP policy for your service plan before enabling `EMAIL_MODE=live`.

### Optional Location Accuracy Threshold

| Variable | Default | Purpose |
| --- | --- | --- |
| `LOCATION_ACCURACY_THRESHOLD_METERS` | `100` | Maximum accepted GPS accuracy radius in metres. |

---

## 5. Admin Seed Procedure (Safe One-Time Setup)

Do **not** leave `ADMIN_PASSWORD` stored permanently in Render environment variables. After your service deploys and connects to your production MySQL database, run the seed script once from **Render Dashboard → your Web Service → Shell**:

```bash
cd backend && ADMIN_EMAIL="your-admin-email@example.com" ADMIN_PASSWORD="your-strong-unique-password" npm run seed:admin
```

Safety checks built into `backend/database/seedAdmin.js`:
- Requires a valid `ADMIN_EMAIL` (≤ 100 chars) and an 8–72 byte `ADMIN_PASSWORD`.
- Runs inside a transaction using `FOR UPDATE` locks.
- Refuses to overwrite or create a second admin if an admin account already exists.
- Refuses to promote or modify an existing non-admin account with the same email.
- Hashes the password with `bcryptjs` (cost 12).
- Uses the same `DB_SSL` / `DB_SSL_CA` options as the application.
- If the designated admin already exists, it exits cleanly without changing any account.

---

## 6. Deployment Verification Checklist

After deploying on Render, open your assigned Render public URL (shown in the Render Dashboard) and verify:

1. **Health check**: `GET <your-url>/api/health` returns HTTP `200` with `{"status":"ok","app":"GeoAttend"}`.
2. **Homepage**: `<your-url>/` loads the GeoAttend landing page with no browser console errors.
3. **No localhost calls**: In browser DevTools → Network tab, all API requests go to `<your-url>/api/...` (not `localhost:5000`).
4. **Unknown API route**: `GET <your-url>/api/does-not-exist` returns HTTP `404` JSON `{"message":"API route not found."}` (not HTML).
5. **React Router refresh**: Navigating directly to or refreshing `<your-url>/student/login`, `<your-url>/admin/login`, `<your-url>/student/dashboard`, and `<your-url>/admin/workshops` loads the app instead of returning a `404`.
6. **Student flow**: Register a student account, log in, view workshops, verify registration status (`OPEN`/`CLOSED`).
7. **Admin flow**: Sign in at `<your-url>/admin/login` with your seeded admin account.
8. **Workshop & participant management**: Create/edit a workshop, manage participants (add/remove students), check visibility.
9. **Attendance protections**:
   - Attendance works only within the configured 100-metre Convocation Hall geofence.
   - Scheduled attendance window (`attendance_start_time` / `attendance_end_time`) is enforced.
   - GPS accuracy threshold is enforced.
   - Duplicate attendance submissions are prevented.
   - Browser geolocation works over Render's HTTPS URL.
10. **Attendance history & CSV export**: Admin can inspect records, make audit-logged corrections, and export CSV.
11. **Email safety**: Verify `Admin → Emails` reflects disabled/test mode as configured and no unintended reminders are sent.
12. **Auth error handling**: Expired/invalid tokens trigger `401` and clear local storage cleanly.

---

## 7. Troubleshooting

| Symptom | Likely Cause & Fix |
| --- | --- |
| Build fails with Node engine error | Set `NODE_VERSION=22` in Render environment variables and redeploy. |
| Startup exits with `JWT_SECRET is required...` or `must be replaced...` | Generate a new 48-byte random hex string and set `JWT_SECRET` in Render. |
| Startup exits with `Local startup against geoattend_db is blocked` | Use a separate DB name (recommended) or explicitly set `ALLOW_LIVE_DATABASE=true`. |
| Startup exits with `EMAIL_MODE=test requires a separate staging database` | Never run `EMAIL_MODE=test` with `DB_NAME=geoattend_db`; use a separate DB or set `EMAIL_MODE=disabled`. |
| Database connection fails with SSL/TLS error | Set `DB_SSL=true` (and `DB_SSL_CA` if your provider gives a CA certificate). |
| Database connection times out | Check `DB_HOST`, `DB_PORT`, and confirm your MySQL provider's firewall/trusted-sources list allows connections from Render (check Render's outbound IPs in the dashboard). |
| Browser shows `403 CORS origin denied` | Verify `FRONTEND_URL` / custom domain is listed in `CORS_ORIGIN` (comma-separated, no trailing slash). Same-origin requests and `RENDER_EXTERNAL_URL` are allowed automatically. |
| Frontend tries to call `localhost:5000` | Check Render environment variables and confirm `VITE_API_URL` is **not** set to a localhost URL, then trigger a manual **Clear build cache & deploy**. |
| `express-rate-limit` complains about `X-Forwarded-For` | Confirm `NODE_ENV=production` is set so `app.set('trust proxy', 1)` is active. |
| First request is slow after inactivity | Free-tier Render Web Services spin down after idle time and take ~30–60 seconds to wake up. Consider a paid always-on instance for live workshop sessions. |
| Emails fail to send | Confirm `EMAIL_MODE`, SMTP credentials, app password, and whether your Render plan allows outbound SMTP connections on port `587`/`465`. |
| Announcement email links point to wrong URL | Set `FRONTEND_URL` to your exact public URL (e.g., custom domain) without a trailing slash. |

---

## 8. Security Reminders

- Never commit `.env`, `backend/.env`, `frontend/.env`, database dumps, or credentials.
- Use HTTPS (Render provides automatic TLS certificates).
- Keep `EMAIL_MODE=disabled` and `ENABLE_AUTOMATIC_REMINDERS=false` unless you explicitly configure and test SMTP.
- Rotate `JWT_SECRET`, database passwords, or SMTP app passwords immediately if they are ever exposed.
- Remember that browser GPS coordinates come from the client device; server-side Haversine/accuracy checks prevent parameter tampering, not OS-level GPS spoofing.
