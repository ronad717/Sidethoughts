# SideThoughts API (staging)

Cloudflare Worker, D1 and Durable Objects. The website does not use it yet.

- Deployed by Workers Builds from `migration/cloudflare-backend-rework`, root directory `worker`.
- Secret needed: `CREATOR_PASSPHRASE` (at least 20 characters). Never commit it.
- Tests: `npm test` (Node 22 or newer).
- New files in `migrations/` are not applied by the deploy; apply them to D1 separately.
