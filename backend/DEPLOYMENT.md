# Backend deployment on Vercel

Deploy `backend/` as a separate Vercel project with this repository as its Git source.

## Project settings

- **Root Directory:** `backend`
- **Framework Preset:** Express
- **Build Command:** leave the override empty (Vercel's Express integration builds the detected `src/server.js` entry point)
- **Output Directory:** leave the override empty
- **Install Command:** leave the default (`npm install`, using `backend/package-lock.json`)
- **Node.js Version:** 22.x (the package requires Node.js 20 or newer)
- **Development Command:** `npm run dev` (optional; local development only)

The Express app is exported as the default export from `src/server.js`. Vercel invokes it as a serverless function; it does not open a persistent port there. Normal `npm start` and `npm run dev` still listen on `PORT`. The function timeout is set to 300 seconds, within Vercel Hobby's current maximum.

## Media uploads

Course images, videos, documents, and new profile images upload directly from
the browser to Cloudinary using short-lived, backend-signed upload parameters.
Vercel does not proxy the file bytes. Cloudinary's account usage limits and
supported formats apply; large video uploads use Cloudinary's Upload Widget.
The backend stores the Cloudinary asset reference and course metadata in Neon,
and redirects media delivery to Cloudinary.

Set all three Cloudinary credentials below in the backend Vercel project. They
must be supplied together. The API secret is backend-only and must never be
added to the frontend project or a `NEXT_PUBLIC_` variable. Apply migration
`007_cloudinary_media.sql` before deploying this backend version. Deploy the
new backend before transferring existing media; the previous backend cannot
serve assets after their Neon file data has been removed. Existing Neon-stored
assets remain readable until the one-time transfer; new uploads use Cloudinary.

## Environment variables

Set these in Vercel for **Production**, and add Preview/Development values only where those environments are used:

| Variable | Requirement |
| --- | --- |
| `DATABASE_URL` | Required. Use the Neon PostgreSQL **pooled** connection string and keep its password private. |
| `JWT_SECRET` | Required. Unique random secret, at least 32 characters. |
| `JWT_EXPIRES_IN` | Optional; defaults to `1h`. |
| `FRONTEND_URL` | Required for production behavior; exact HTTPS origin of the separate frontend deployment. |
| `ADMIN_EMAIL` | Required admin bootstrap/config email. |
| `ADMIN_PASSWORD` | Required; at least 12 characters. Store securely. |
| `ADMIN_NAME` | Optional; defaults to `SkillVexa Admin`. |
| `GOOGLE_CLIENT_ID` | Required only when Google sign-in is enabled. |
| `GOOGLE_CLIENT_SECRET` | Required only when Google sign-in is enabled. |
| `GOOGLE_REDIRECT_URI` | Required for Google sign-in; exact backend deployment URL plus `/api/auth/google/callback`. Register this URI in Google Cloud. |
| `BREVO_API_KEY` | Required for Brevo email delivery. |
| `BREVO_SENDER_EMAIL` | Required for Brevo email delivery; must be an approved sender. |
| `BREVO_SENDER_NAME` | Optional; defaults to `SkillVexa`. |
| `CLOUDINARY_CLOUD_NAME` | Required for course and profile media uploads. |
| `CLOUDINARY_API_KEY` | Required for signed uploads and media management. |
| `CLOUDINARY_API_SECRET` | Required; secret backend-only credential. |
| `BREVO_CONTACT_EMAIL` | Optional contact-notification recipient when Formspree is not configured. |
| `CONTACT_FORM_RECIPIENT` | Optional contact-notification recipient when Formspree is not configured. |
| `FORMSPREE_ENDPOINT` | Optional; HTTPS endpoint of the configured Formspree form. |
| `STRIPE_SECRET_KEY` | Required only when Stripe billing is enabled. |
| `STRIPE_WEBHOOK_SECRET` | Required to verify Stripe webhook events. |
| `STRIPE_PRICE_MONTHLY` | Required only for the monthly plan. |
| `STRIPE_PRICE_QUARTERLY` | Required only for the quarterly plan. |
| `STRIPE_PRICE_ANNUAL` | Required only for the annual plan. |
| `STRIPE_PRICE_LIFETIME` | Required only for the lifetime plan. |

`NODE_ENV` is set by Vercel. `PORT` is managed by the platform and is not required as a Vercel variable. `BACKEND_URL` is used by the frontend deployment to proxy its `/api` requests; it is not needed by this standalone backend project.

## Migrations and deployment order

Do **not** run migrations from the Vercel build command or when a serverless function starts. Before deploying a schema change, review the SQL, take/confirm a database backup, and run the existing migration command once from a trusted environment with the production `DATABASE_URL`:

```bash
cd backend
npm ci
npm run migrate
```

The migration runner tracks applied SQL filenames in `schema_migrations` and wraps each migration with its tracking insert in a database transaction. Do not run migration commands concurrently with deployment or from every function instance.

`migrate:cloudinary-media` is a one-time, resumable transfer of existing Neon
media blobs to Cloudinary. It keeps existing app media URLs and course records
unchanged. After applying the database migrations and deploying the new backend,
run it once from a trusted environment with the production `DATABASE_URL` and
all three Cloudinary credentials set. This ordering keeps existing media
available throughout deployment. It does not run during Vercel builds.

The existing one-time static course media importer, `npm run migrate:course-media`,
reads images from `client/public` and stores them in Neon. If those static files
need importing, run it from a full repository checkout before
`npm run migrate:cloudinary-media`. Neither command is part of build or startup.

After deployment, check `https://<backend-domain>/api/health`, then verify frontend-origin CORS, authentication, OAuth callback registration, Brevo, and Stripe webhook delivery. Point Stripe's webhook endpoint to `https://<backend-domain>/api/billing/webhook`.
