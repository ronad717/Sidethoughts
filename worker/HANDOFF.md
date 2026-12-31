# Cloudflare migration: where things stand

Work only on `migration/cloudflare-backend-rework`. Never merge to `main`, deploy live, or change or delete anything in Supabase without the owner's approval. No paid services.

## Done
- Worker, D1 (`sidethoughts-staging`) and Durable Object chat, deployed by Workers Builds from `worker/`.
- Visitor identity, creator and moderator sign-in, 30-message limit, 7s message gap, 5 GIFs per 15 minutes.
- Site setup copied to staging: holidays, custom room, filtered words, settings.
- Test page at `/cloudflare-test`; the owner reports that it works.

## Next
1. Make `src/components/ChatRoom.tsx` use `useCloudflareRoom` from `src/lib/cloudflare-chat.ts`, keeping its appearance. The hook is untested.
2. Move identity in `src/lib/session.tsx` to the same tokens.
3. Move DMs, friends, blocks, posts, polls, prompts, kindness wall, games, notifications, moderation, bans, settings and analytics.
4. Journals and time capsules: store in IndexedDB with export and import.
5. Compare `performance/reduce-background-database-traffic` before changing the frontend.
6. Before merging: remove the test page, point the API address at production and review security.

## Decisions
- Existing accounts and journals were tests; no need to migrate them.
- Other data tied to those accounts stays in Supabase unless the owner asks for it.
- Mod chat is not limited to 30 messages.
