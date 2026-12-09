# Garwah Law Chamber

Public bilingual advocate portfolio and private case-management CRM, built with Next.js 15, React, and TypeScript. Production hosting uses Cloudflare Workers, D1, and a private R2 bucket.

The public profile includes Home, About, Contact, and Blog pages. The CRM requires an authorized chamber account; associates can only access cases assigned to them. Contact enquiries are private and visible only to the Super Admin.

## Local development

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`. `npm run dev` uses the non-persistent demo CRM; it does not save legal documents. Do not use demo mode for real client or case information.
The seeded demo accounts have no default passwords; in development, sign in with a seeded username and any non-empty password. Production authentication always uses D1-backed accounts.

For production-runtime testing with local Cloudflare bindings:

1. Copy `.dev.vars.example` to `.dev.vars` and replace the example values with unique local secrets.
2. Create the local D1 database and apply its migration:

   ```powershell
   npx wrangler d1 migrations apply garwah-law-chamber --local
   ```
3. Run `npm run preview`. OpenNext builds the Worker and Wrangler starts its local runtime with simulated D1 and private R2 bindings.

## Cloudflare resources

1. Log in to Wrangler. The configured Cloudflare account and production D1 database are set in `wrangler.jsonc`:

   ```powershell
   npx wrangler login
   ```

2. The private `garwah-law-chamber-documents` R2 bucket is configured for the `CASE_DOCUMENTS` binding. Do not enable public access or attach a public custom domain; the application serves documents only through authenticated routes.

   Native Worker rate-limit bindings are configured for authentication (5/minute), public submissions (10/minute), general API traffic (120/minute), and uploads (15/minute, allowing the 10-file gallery flow). They use Cloudflare's trusted `CF-Connecting-IP` value and are colo-local best-effort limits, not a globally strict counter. Use a Durable Object if global serialization is required.

3. Apply the schema to the remote database and generate binding types:

   ```powershell
   npx wrangler d1 migrations apply garwah-law-chamber --remote
   npm run cf-typegen
   ```
4. Configure Worker secrets. Use unique, random values for `SESSION_SECRET`, `INITIAL_ADMIN_SETUP_SECRET`, and `CRON_SECRET`; the setup secret must be at least 32 characters.

   ```powershell
   npx wrangler secret put SESSION_SECRET
   npx wrangler secret put INITIAL_ADMIN_SETUP_SECRET
   npx wrangler secret put CRON_SECRET
   npx wrangler secret put TURNSTILE_SECRET_KEY
   npx wrangler secret put TURNSTILE_SITE_KEY
   ```

   `SESSION_SECRET` and `CRON_SECRET` must each be at least 32 characters. Scheduled jobs and session issuance fail closed if their secrets are missing or too short.
   The contact form also fails closed unless both Turnstile keys are configured. Create a Turnstile widget for the hostnames serving the site, then set its site and secret keys; add the future custom domain to the widget when DNS is connected. Never put the secret key in client code or commit it.

   Optional integration secrets:

   ```powershell
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put CONTACT_EMAIL_TO
   npx wrangler secret put CONTACT_EMAIL_FROM
   npx wrangler secret put SMS_API_URL
   npx wrangler secret put SMS_API_KEY
   npx wrangler secret put SMS_SENDER_ID
   npx wrangler secret put ADVOCATE_PHONE
   ```

   The SMS request in `src/lib/sms.ts` is a provider-neutral placeholder. Configure its request format for the selected Pakistani SMS provider before enabling reminders.
5. Deploy the Worker:

   ```powershell
   npm run deploy
   ```

   The current deployment is available at `https://garwah-law-chamber.garwahlawchamber.workers.dev`; no custom domain is required.

   The Worker has daily reminder and backup triggers at 13:00 and 14:00 UTC respectively (18:00 and 19:00 Pakistan time). The wrapper in `worker.js` routes these events to the protected API handlers. Scheduled triggers run only after the Worker has been deployed.

## Custom domain (pending propagation)

The domain purchased through Hostinger does not need to be purchased again. It has been added to the Cloudflare Free plan, and its registrar nameservers were changed to `keira.ns.cloudflare.com` and `sonny.ns.cloudflare.com`. Public DNS is still returning the former Hostinger nameservers, so the zone is not active yet. Cloudflare imported the existing DNS records, including the mail-related records; keep them unless the mail setup is deliberately changed.

After Cloudflare marks the zone active, attach `garwahlawchamber.com` and `www.garwahlawchamber.com` to this Worker as custom domains, enable Cloudflare HTTPS redirection, then verify TLS, HTTPS redirects, security headers, and contact verification on both hostnames. The Turnstile widget already allows both hostnames. Do not extend HSTS to subdomains or request preload until HTTPS behavior is verified.

## Create the first Super Admin

After deployment, send a `POST` request to `/api/auth/bootstrap` with the temporary setup secret as a bearer token and JSON containing `username`, `email`, `name`, and `password`. Use a unique password of at least 8 characters. For example, in PowerShell:

```powershell
$setupSecret = Read-Host "Temporary setup secret"
$body = @{
  username = "admin"
  email = "admin@example.com"
  name = "Chamber Administrator"
  password = "replace-with-a-unique-password"
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri "https://garwah-law-chamber.garwahlawchamber.workers.dev/api/auth/bootstrap" `
  -Headers @{ Authorization = "Bearer $setupSecret" } `
  -ContentType "application/json" `
  -Body $body
```

The database permits this only once. Immediately remove the temporary secret:

```powershell
npx wrangler secret delete INITIAL_ADMIN_SETUP_SECRET
```

Passwords are stored as scrypt hashes. Changing a password revokes other active sessions.

## CRM data and files

- D1 stores CRM accounts, cases, associations, reminders, enquiries, deletion requests, activity history, and database snapshots.
- Cloudflare D1 does not implement database-native row-level security. The application enforces ownership in authenticated queries and case/document routes; associate responses include only collaborators on their assigned cases and omit their phone numbers.
- `migrations/0002_security_audit_log.sql` creates an append-only, Super Admin-only audit log for sign-ins and sensitive CRM changes. Apply all migrations before deploying code that reads or writes the log.
- Legal documents are stored in the private `CASE_DOCUMENTS` R2 bucket. The gallery accepts up to 10 supported files, 20 MiB per file, and 100 MiB total; each file is sent separately to keep Worker memory use bounded.
- Uploads are checked against file signatures and Office ZIP contents before storage. This detects mislabeled files but is not malware scanning; keep the bucket private and scan files in a trusted, isolated workflow if that becomes a requirement.
- Associates can request deletion; only the Super Admin can approve. Direct case deletion and approved case-deletion requests have a five-second Undo window. Document deletions remain immediate after confirmation.
- D1 snapshots are not an independent disaster-recovery backup. Arrange and test separate backups for both D1 and R2 before storing production case records.
- `migrations/0001_init.sql` creates the D1 schema only; it does not copy local demo data or uploaded files. The production database starts empty, so create the first Super Admin after deployment and add records through the CRM.

## Contact email

The public contact form stores submissions in D1 and shows them in the CRM's **Enquiries** area. To send email notifications, configure `RESEND_API_KEY`, `CONTACT_EMAIL_TO`, and `CONTACT_EMAIL_FROM`; verify the sender address with Resend. If these settings are absent or delivery fails, the enquiry remains in D1 and the form reports that email was not sent.

## Project layout

```text
src/app/(public)/*     Public portfolio, About, Contact, and Blog pages
src/app/(app)/*        Private CRM pages
src/app/api/*          Authenticated CRM and public contact APIs
src/components         Portfolio and CRM UI
src/lib/chamber-ops.ts D1 data operations
src/lib/case-files.ts  Private R2 document operations
migrations/            D1 schema migrations
worker.js              OpenNext fetch handler and scheduled-job routing
wrangler.jsonc         Worker, D1, R2, and cron configuration
```
