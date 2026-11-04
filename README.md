# SkillVexa

SkillVexa is a Next.js frontend with an Express API and PostgreSQL database.
The API owns authentication, learner state, catalog records, contact messages,
and media asset metadata.

## Local setup

1. Install PostgreSQL and create an empty `skillvexa` database.
2. From the repository root, create the backend environment file and a
   frontend-only environment file:

   ```sh
   cp .env.example backend/.env
   printf 'BACKEND_URL=http://localhost:4000\n' > client/.env.local
   ```

   Keep provider secrets in `backend/.env` only. The backend also loads the
   project-root `.env` as a fallback for existing setups. Set real, unique
   values for `DATABASE_URL`, `JWT_SECRET`, and `ADMIN_PASSWORD`. `JWT_SECRET`
   must contain at least 32 characters and the admin password at least 12.
3. Configure Brevo sender/API credentials for signup verification, password
   reset, and optional contact notifications. Add all three Cloudinary
   credentials (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
   `CLOUDINARY_API_SECRET`) for course and profile media uploads. Keep the API
   secret backend-only. Contact email notifications are disabled unless
   `CONTACT_FORM_RECIPIENT` or `BREVO_CONTACT_EMAIL` is set.
4. To enable Google sign-in, create a Google OAuth web client and set
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI`. The
   authorized redirect URI must be the same-origin frontend proxy URL:
   `http://localhost:3000/api/auth/google/callback` locally, or
   `https://your-domain.example/api/auth/google/callback` in production.
5. To enable billing, create Stripe Products and recurring Prices for the
   monthly, quarterly, and annual plans, plus a one-time Price for lifetime
   access. Set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_MONTHLY`,
   `STRIPE_PRICE_QUARTERLY`, `STRIPE_PRICE_ANNUAL`, and
   `STRIPE_PRICE_LIFETIME` to the corresponding values. Configure a Stripe
   webhook to send these events to `https://your-domain.example/api/billing/webhook`:
   `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `customer.subscription.paused`,
   `customer.subscription.resumed`, `invoice.paid`,
   `invoice.payment_failed`, `checkout.session.completed`,
   `checkout.session.async_payment_succeeded`, and
   `checkout.session.async_payment_failed`. Put its signing secret in
   `STRIPE_WEBHOOK_SECRET`.

   For local webhook testing, install and authenticate the Stripe CLI, then run
   this in a separate terminal while the backend is running:

   ```sh
   stripe listen --forward-to localhost:4000/api/billing/webhook
   ```

   Copy the CLI's printed `whsec_...` value into `backend/.env`. Use Stripe test
   mode keys and test Price IDs locally; production must use live-mode values.
6. Install dependencies, migrate, and seed the backend:

   ```sh
   cd backend
   npm ci
   npm run migrate
   npm run seed
   npm run dev
   ```

7. In another terminal, run the frontend:

   ```sh
   cd client
   npm ci
   npm run dev
   ```

The Next.js rewrite proxies `/api/*` to `BACKEND_URL` (defaults to
`http://localhost:4000`). Set `BACKEND_URL` in `client/.env.local` before
building because Next.js records the rewrite destination in the build output.
Use a same-origin proxy in production so the HttpOnly session cookie remains
first-party. Run `npm run migrate` as a release
step before deploying new backend versions. `npm run seed` is idempotent: it
creates the configured admin account and inserts the initial public and learner
catalogs and study-kit resources without overwriting existing database edits.

For Vercel, deploy `client/` as the frontend project and set `BACKEND_URL` in
that project's environment variables to the separate backend's public HTTPS
origin (for example, `https://api.example.com`). Set it for every deployment
environment you use before building. Do not use `localhost` or rely on the
repository-root `.env` for this setting; Vercel builds production without that
local file, and production builds now fail clearly if the backend URL is
missing or not a public HTTPS origin.

The configured admin email is verified and promoted to the `admin` role on
seed. The password is only set when that account is first created; changing
`ADMIN_PASSWORD` later does not rotate an existing account's password.

The admin course editor uses simple fields to create sections and lessons,
attach lesson notes, and upload course covers, videos, and learning files.
Media bytes upload directly to Cloudinary; Neon stores the course content and
asset references. Cloudinary account limits apply to uploaded files. After
applying the new database migration and deploying the new backend, run
`npm run migrate:cloudinary-media` once from `backend/` to transfer existing
Neon-stored media while preserving its existing app URLs. This ordering avoids
interrupting media delivery while the older backend is still running.

## Free and premium content

Migration `004_content_access.sql` adds a persisted `access_level` (`free` or
`premium`) to each content record. Existing and newly seeded records default to
`free`; set paid course, exam, project, career-track, flashcard, and study
resource records to `premium` in **Admin → Content**. Content responses,
single-record reads, and enrollment endpoints enforce access in the backend.
Free users only receive free records; premium records require a subscription
whose Stripe status is `active` and whose current period has not expired.
Lifetime plans remain active without a period end. `trialing`, `past_due`,
canceled, and expired subscriptions do not grant premium access. A scheduled
end-of-period cancellation retains access only until Stripe's current period
ends. Administrators can manage and inspect all content.

## API surface

All paths are rooted at `/api`.

| Area | Routes | Access |
|---|---|---|
| Health | `GET /health` | Public |
| Authentication | `POST /auth/signup`, `/auth/login`, `/auth/logout`, `/auth/verify-email`, `/auth/verification/resend`, `/auth/password/otp`, `/auth/password/reset`, `/auth/avatar`; `GET /auth/me`, `/auth/profile`; `PATCH /auth/profile`, `/auth/password` | Public or session as appropriate |
| Google sign-in | `GET /auth/google`, `/auth/google/callback` | Public OAuth flow; configure Google credentials |
| Billing | `GET /billing/me`; `POST /billing/checkout`, `/billing/portal` | Session; Stripe configured |
| Stripe webhooks | `POST /billing/webhook` | Stripe signature verified |
| Public content | `GET /content/:type`, `GET /content/:type/:slug` | Published records |
| Learner state | `GET /me/state`, `GET/PUT/DELETE /me/state/:key`; `GET/POST /me/enrollments` | Session |
| Community | `GET/POST /community/posts`, `POST /community/posts/:id/comments`, `POST /community/posts/:id/reactions`, `DELETE /community/posts/:id` | Session |
| Contact | `POST /contact` | Public, rate-limited; stores messages in PostgreSQL |
| Career quiz | `POST /career-quiz/submissions` | Public, rate-limited |
| Media | `POST /uploads/signature`, `POST /uploads/complete` | Session; Cloudinary configured |
| Admin content | `GET/POST /admin/content/:type`, `PUT/DELETE /admin/content/:type/:slug` | Admin session |
| Admin accounts | `GET /admin/users`, `GET /admin/users/:id`, `PATCH/DELETE /admin/users/:id` | Admin session |
| Admin inbox/moderation | `GET /admin/contact-messages`, `PATCH/DELETE /admin/contact-messages/:id`; `GET/DELETE /admin/career-quiz/submissions`; `GET /admin/community/posts`, `DELETE /admin/community/posts/:id` | Admin session |

`POST /auth/signup` requires a name, email, and 12-character minimum password.
It sends a single-use email verification link. Password reset uses a single-use
six-digit code that expires after ten minutes and permits at most five attempts.
Session JWTs are stored in HttpOnly, SameSite=Lax cookies; password resets
invalidate previously issued tokens.

## Tests and checks

```sh
cd backend
npm test
```

The backend tests validate request schemas and OAuth state handling. Run the migrations and seed against
a PostgreSQL database before starting the API. Brevo, Cloudinary, Google, and
Stripe live-provider flows require configured credentials. Check the frontend with:

```sh
cd client
npm run lint
npm run build
```

For production, set the production `BACKEND_URL` before running `npm run build`
in `client`, then run `npm start` in `client` and `npm start` in `backend`.
Apply `npm run migrate` as a deployment step before starting the new backend version. Set
`NODE_ENV=production`, use HTTPS, and configure the reverse proxy to forward
`/api/*` to the backend.
