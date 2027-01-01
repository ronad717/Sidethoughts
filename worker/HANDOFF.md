# Cloudflare migration: where things stand

Work only on `migration/cloudflare-backend-rework`. Never merge to `main`, deploy live, or change or delete anything in Supabase without the owner's approval. No paid services.

## Done
- Worker, D1 (`sidethoughts-staging`) and Durable Object chat, deployed by Workers Builds from `worker/`.
- Backend for identity, staff sign-in, chat, rooms, profiles, friends, DMs, blocks, moderation, posts, Kindness Wall, polls and daily prompts.
- Site setup copied to staging: holidays, custom room, filtered words, settings.
- Test page at `/cloudflare-test`; the owner reports that sign-in and chat work.

## Next
1. Make `src/components/ChatRoom.tsx` use `useCloudflareRoom` from `src/lib/cloudflare-chat.ts`, keeping its appearance. The hook is untested.
2. Move identity in `src/lib/session.tsx` to the same tokens.
3. Connect the other screens to the endpoints below.
4. Build games, achievements, streaks, notification reading, feedback, mod team chat, announcements, settings and analytics on Cloudflare.
5. Journals and time capsules: store in IndexedDB with export and import.
6. Compare `performance/reduce-background-database-traffic` before changing the frontend.
7. Before merging: remove the test page, create a production backend and review security.

Apply new files in `worker/migrations/` to D1 by hand; the deploy does not do it.

## Decisions
- Existing accounts and journals were tests; no need to migrate them.
- Other data tied to those accounts stays in Supabase unless the owner asks for it.
- Mod chat is not limited to 30 messages.

## Staging API
All calls except `visitor`, `staff/login` and `staff/redeem` need `Authorization: Bearer <token>`.
- Identity: `POST /v1/visitor`, `GET /v1/me`, `/v1/staff/*`
- Chat: WebSocket `/v1/rooms/:room/socket`, `GET /v1/rooms`
- People: `GET /v1/members/:id`, `POST /v1/account`, `POST /v1/profile`
- Social: `/v1/friends`, `/v1/friends/requests`, `/v1/dms/:id`, `/v1/blocks`
- Moderation: `/v1/mod/{reports,bans,strikes,appeals}`, `/v1/appeals`
- Community: `/v1/posts`, `/v1/kindness`, `/v1/polls`, `/v1/prompts`

Login streaks are not recorded on Cloudflare yet, so only the creator can change text colour.
