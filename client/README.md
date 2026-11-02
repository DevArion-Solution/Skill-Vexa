# SkillVexa frontend

The Next.js frontend is backed by the SkillVexa Express API. For database
setup, migrations, seeding, authentication configuration, and the complete API
route list, see the repository [README](../README.md).

Run `npm ci` and `npm run dev` from this directory. The frontend proxies
`/api/*` to the URL configured by `BACKEND_URL` (default:
`http://localhost:4000`).
