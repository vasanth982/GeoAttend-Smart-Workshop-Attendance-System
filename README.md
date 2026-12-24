# GeoAttend — Smart Workshop Attendance System

GeoAttend is a workshop registration and attendance application for students and administrators. It uses browser geolocation and server-side distance calculations to check attendance at the college Convocation Hall.

## Technology

- React, Vite, React Router, Leaflet and Recharts
- Node.js, Express and JavaScript
- MySQL 8 with `mysql2`
- JWT authentication and bcrypt password hashing
- Nodemailer with Gmail SMTP configuration
- `node-cron` for 15-minute reminder checks

## Features

- Public student registration, student login and separate admin login
- Role-protected API routes and current-database role checks for JWT sessions
- Workshop visibility for registered and unregistered students
- `OPEN` / `CLOSED` registration availability
- Duplicate registration prevention and safe reactivation of removed registrations
- Workshop, participant, student and attendance administration
- Attendance limited to the Convocation Hall coordinates (13.174139, 80.097889) and a 100-metre maximum
- Server-side Haversine checks, location accuracy validation, registration checks and scheduled attendance windows
- Duplicate attendance prevention, audit-logged attendance corrections and CSV export
- Separate workshop announcement and attendance-reminder notification history
- Optional 15-minute absence reminders, disabled by default and deduplicated per student/workshop

## Project structure

```text
backend/
  config/          Database and JWT configuration
  controllers/     HTTP request handlers
  database/        Fresh-install schema, sample and versioned migrations
  jobs/            Scheduled reminder job
  middleware/      Authentication, roles and error handling
  routes/          Express API routes
  services/        Email and notification services
  test/            Isolated Node.js tests
  utils/           Geofence, validation and policy helpers
frontend/
  src/components/  Shared UI components
  src/context/     Authentication state
  src/pages/       Student and admin pages
  src/services/    API client
  src/styles/      Responsive application styles
start-geoattend.ps1
```

## Prerequisites

- Node.js 18 or later and npm
- MySQL 8
- A browser with geolocation support
- Optional: Gmail SMTP credentials for sending emails

## Install and configure

Install dependencies once:

```powershell
cd D:\FULL_STACK_PROJECT\Student_Attedeance_WithLocation\geoattend\backend
npm install
cd ..\frontend
npm install
```

Copy `backend/.env.example` to `backend/.env` and configure a **separate staging database**, a strong JWT secret, and (if email testing is required) Gmail SMTP settings. Do not paste `.env` values into chat or commit `.env`.

Generate a local random JWT secret in a private terminal:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Put the generated value in `backend/.env` as `JWT_SECRET=...`. Keep it private. Replacing an old signing secret invalidates existing login tokens, so users will need to log in again. Startup rejects missing, placeholder, short, or low-entropy values without printing the configured secret.

## MySQL setup

For a **new, empty installation only**, execute `backend/database/database.sql` in MySQL. The schema creates `geoattend_db`; `backend/database/sample.sql` optionally inserts a sample workshop.

Do not rerun the fresh-install schema against an existing database. It is not an upgrade script and does not change already-created tables.

### Create a separate staging database (manual procedure; not run by this project task)

Do not point local testing at the existing `geoattend_db`. The startup guard blocks that database unless `ALLOW_LIVE_DATABASE=true` is deliberately set. For staging, first choose a new database name and verify it does not already exist:

```sql
SELECT SCHEMA_NAME
FROM information_schema.SCHEMATA
WHERE SCHEMA_NAME = 'geoattend_staging_db';
```

If a row is returned, stop and choose a different unused staging name; do not overwrite it. To copy the existing schema without copying student/workshop/attendance/notification records, make a schema-only dump:

```powershell
mysqldump --no-data --skip-add-drop-table --no-create-db --skip-triggers --result-file=geoattend_staging_schema.sql -p geoattend_db
```

`-p` prompts for the database password without putting it in the command. Inspect the generated file before importing it: it must contain no `INSERT` statements or `DROP TABLE`, must not create a database, and any `USE geoattend_db` directive must be changed in this **temporary dump** to `USE geoattend_staging_db`. Then, and only after confirming the staging name is unused, create the staging database and import the inspected schema:

```sql
CREATE DATABASE geoattend_staging_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

```powershell
cmd.exe /d /c "mysql -u your_mysql_user -p geoattend_staging_db < geoattend_staging_schema.sql"
```

Replace `your_mysql_user` with the local MySQL username and run this from the directory containing the inspected dump. `cmd.exe` handles `<` redirection; PowerShell itself does not.

These are owner-run instructions only; no staging database was created, no dump was generated, and no import was performed. Set `DB_NAME=geoattend_staging_db` in the local `backend/.env` before using the application. Create only synthetic test accounts/data in staging. The current live schema already contains the notification-type column and required unique index; migrations were not run.

For existing email-notification schema upgrades:

```powershell
cd D:\FULL_STACK_PROJECT\Student_Attedeance_WithLocation\geoattend\backend
npm run validate:migration
```

Validation is static and does not connect to MySQL. Applying migrations is deliberately explicit:

```powershell
npm run migrate:emails:apply
```

Only run the apply command after confirming the target database and taking a backup. It applies migration 001 followed by migration 002, verifies the notification row count and foreign keys, and refuses to continue if database/table/index guards fail. These existing migrations are explicitly guarded for `geoattend_db`; they are not part of staging setup and must not be run for this local-testing preparation. Do not run migrations against production without a reviewed backup and approval.

The existing configured database is `geoattend_db`. This project task did not execute any live migration.

## Start the local application

From the project root:

```powershell
.\start-geoattend.ps1
```

The script checks Node/npm, installed dependencies, JWT/email/database safety configuration, MySQL connectivity, and port availability before starting two visible terminal windows. It does not install dependencies, print credentials, or run migrations. It refuses the default live database target unless `ALLOW_LIVE_DATABASE=true` is explicitly configured. For local testing, use a staging database. If PowerShell blocks local scripts, run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\start-geoattend.ps1
```

The local URLs are:

- Frontend: `http://127.0.0.1:5173/`
- Backend health: `http://127.0.0.1:5000/api/health`

Use Ctrl+C in each application terminal to stop it. If the startup script reports invalid JWT, email, or database safety configuration, correct the local staging configuration before rerunning it. Do not enable live email or the live database for ordinary local testing.

You can also start each part separately:

```powershell
cd backend
npm run dev
```

```powershell
cd frontend
npm run dev -- --host 127.0.0.1
```

## Using the application

1. Sign in with the existing designated admin account at `/admin/login`.
2. Create or edit a workshop and configure its registration status and attendance schedule.
3. Use **Manage Participants** to add or remove students. The student-management page displays the numeric user ID needed for adding a participant.
4. Students can register at `/student/register`, then log in and view all workshops at `/student/dashboard`.
5. Students mark attendance at `/student/attendance` only if registered, during the scheduled window, and when the server confirms their location.
6. Admins can view and correct attendance in **Admin → Attendance**. Corrections require a reason and are written to the audit log.
7. Admins can review notification history in **Admin → Emails**. Automatic reminders are sent at most once per student/workshop; an explicit manual retry can still resend a failed notification.

Workshop registration state (`OPEN` / `CLOSED`), student registration (`REGISTERED` / `REMOVED`), and attendance (`PRESENT` / `ABSENT`) are separate.

## Email configuration and testing

Email delivery is fail-closed:

- `EMAIL_MODE=disabled` is the default; sends and SMTP verification are blocked.
- `ENABLE_AUTOMATIC_REMINDERS=false` is the default. The 15-minute cron job is not scheduled unless this is explicitly set to `true` and `EMAIL_MODE` is `test` or `live`.
- `EMAIL_MODE=test` requires one `EMAIL_TEST_RECIPIENT` and a non-live staging database. Every application email is routed to that address, never to the student recipient.
- `EMAIL_MODE=live` explicitly enables sending to actual recipients. Automatic reminders still require `ENABLE_AUTOMATIC_REMINDERS=true`.

In disabled mode, manual reminder and announcement actions return without creating notification records; resend is rejected. In test mode, manual actions may send only to the configured test recipient. Configure Gmail SMTP host, port, account, and app password only in the local environment file. Never use a live student database for email tests.

The optional SMTP check (`npm run check:emails -- --verify-smtp`) is also blocked in disabled mode. When explicitly enabled, it contacts the configured SMTP server but does not send a message.

## Tests and checks

```powershell
cd backend
npm test
npm run validate:migration
```

```powershell
cd frontend
npm run build
```

Tests use local in-memory fakes and pure policy helpers. Real MySQL write workflows, GPS hardware/browser spoofing, and Gmail delivery require controlled integration testing and are not part of the automated suite.

## Security and operational limitations

- GPS coordinates originate from the client. Server-side validation prevents client-supplied distance/radius bypass, but browser/device GPS spoofing cannot be conclusively prevented without trusted hardware or an attestation provider.
- `backend/.env` is ignored by Git. Keep its access restricted and rotate credentials if it has ever been shared.
- Production must use HTTPS, a unique high-entropy JWT secret, a managed MySQL service with network restrictions, production CORS origins, and SMTP app credentials stored in the hosting provider's secret manager.
- Do not expose MySQL publicly. Choose hosting that supports persistent Node.js services and outbound SMTP, plus managed MySQL; confirm current pricing, free-tier sleep/limits, region support and outbound-email restrictions before selecting a provider.
- No public deployment or GitHub push has been performed.
