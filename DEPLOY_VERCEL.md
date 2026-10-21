# Deploying to Vercel

## Status

Earlier verified progress (confirmed against a real Vercel build log, still true):
- `npm install` succeeds.
- `NITRO_PRESET=vercel` is correctly picked up (`[nitro:vercel] Using nodejs24.x runtime`).
- A deprecated `createServerFn().inputValidator()` call in `src/lib/help.functions.ts` was fixed
  (renamed to `.validator()`).
- A real import bug in `src/games/impl/Wordle.tsx` (`./save`/`./kit` instead of `../save`/`../kit`)
  was fixed — every other game in that folder used the correct path; this one didn't.

**New since that build, not yet verified against a real deploy:** `vite.config.ts` no longer
depends on the private `@lovable.dev/vite-tanstack-config` package — it's been replaced with the
plain, public TanStack Start + Vite setup (`@tanstack/react-start/plugin/vite`, `nitro/vite`,
`@vitejs/plugin-react`, `@tailwindcss/vite`, `vite-tsconfig-paths`), matching TanStack's own
hosting docs. This removes the platform dependency entirely, but it means the exact config that
was confirmed working is no longer what's in the repo. **Run a real build/deploy and check the
log before trusting this is fully working** — if anything fails, paste the log and it can be
fixed the same way the previous two issues were.

## What changed for the Vercel build itself

- `vercel.json` sets `NITRO_PRESET=vercel` before `npm run build`. The new `vite.config.ts` calls
  `nitro()` with no preset argument specifically so this environment variable is what decides the
  target, rather than hardcoding one platform in the file.
- `src/server.ts` was left untouched — its `fetch(request, env, ctx)` signature looks
  Cloudflare-specific at first glance, but `env`/`ctx` are typed `unknown` and only forwarded,
  never used, so it should be portable.

## AI features — work with your own OpenAI key on any host

- **AI website editor** (`site-agent.ts`), **AI ad agent** (`ad-agent.ts`), and the **help
  assistant** (`help.functions.ts`) all call OpenAI directly using `OPENAI_API_KEY` — none of them
  depend on any particular hosting provider.

## Required environment variables

Client-side (move these into Vercel's dashboard rather than committing a `.env` file):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_SUPABASE_PROJECT_ID`

Server-side (pull these from your Supabase project dashboard):
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase → Settings → API → `service_role` key. This is a real
  secret; never expose it with a `VITE_` prefix or on the client.

For the AI features (site editor, ad agent, help assistant):
- `OPENAI_API_KEY` — without this, the site editor and ad agent still work using their built-in
  non-AI fallback logic; the help assistant will show "not available right now" until it's set.
- `OPENAI_MODEL` (defaults to `gpt-4.1-mini` if unset)

For the sitemap and social preview image:
- `SITE_URL` — your production domain, e.g. `https://yourdomain.com` (no trailing slash).

For GIF search in chat:
- `GIPHY_API_KEY` — get a free key at https://developers.giphy.com (takes a couple of minutes,
  no approval wait for the developer/beta key tier). Without it, the GIF picker falls back to a
  small bundled static list instead of live search. Content is capped at Giphy's "g" rating
  server-side — the strictest tier short of content for toddlers — and that cap can't be loosened
  from the client.

## Before the first deploy

Apply everything in `supabase/migrations/` to your Supabase project — via `supabase db push`
(Supabase CLI) or by running the files in order through the SQL editor in the dashboard. The app
will not work correctly against a database that's missing these.
