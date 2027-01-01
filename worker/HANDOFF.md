# Cloudflare migration: where things stand

Work only on `migration/cloudflare-backend-rework`. Never merge to `main`, deploy live, or change or delete anything in Supabase without the owner's approval. No paid services.

## Done
- Worker, D1 (`sidethoughts-staging`) and Durable Object chat, deployed by Workers Builds from `worker/`.
- Backend routes for all features found in the audit so far (see `worker/src/router.js`). Check each screen against them.
- Device storage for journals and time capsules: `src/lib/local-journal.ts` (untested, not connected).
- Site setup copied to staging: holidays, custom room, filtered words, settings.
- Test page at `/cloudflare-test`; the owner reports that sign-in and chat work.

## Next
1. Make `src/components/ChatRoom.tsx` use `useCloudflareRoom` from `src/lib/cloudflare-chat.ts`, keeping its appearance. The hook is untested.
2. Move identity in `src/lib/session.tsx` to the same tokens.
3. Connect the other screens, journals included. Call `POST /v1/visit` every few minutes, not every 30 seconds.
4. Compare `performance/reduce-background-database-traffic` before changing the frontend.
5. Test on phone and desktop, estimate free-tier use and review security.
6. Before merging: remove the test page and create a production backend.

Apply new files in `worker/migrations/` to D1 by hand; the deploy does not do it.

## Decisions
- Existing accounts and journals were tests; no need to migrate them.
- Other data tied to those accounts stays in Supabase unless the owner asks for it.
- Mod chat is not limited to 30 messages.
