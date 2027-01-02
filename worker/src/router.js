// Sends feature requests to their handlers, everything else to index.js.
import app from "./index.js";
import { handleSocial } from "./social.js";
import { handleModeration } from "./moderation.js";
import { handleMembers } from "./members.js";
import { handleCommunity } from "./community.js";
import { handleSite } from "./site.js";
import { handleGames } from "./games.js";
import { refreshRooms } from "./live.js";
export { LiveRoom as ChatRoom } from "./live.js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    // Room sockets (/v1/rooms/...) stay in index.js; only the list itself is handled here.
    if (!/^\/v1\/((friends|dms|blocks|profile|mod|appeals|account|members|posts|kindness|polls|prompts|notifications|feedback|site|team|streak|games|chess|trivia|achievements|visit|analytics)(\/|$)|rooms$)/.test(pathname)) return app.fetch(request, env);
    const origin = request.headers.get("Origin");
    if (origin && !(env.ALLOWED_ORIGINS ?? "").split(",").includes(origin)) return new Response("Forbidden", { status: 403 });
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    if (origin) Object.assign(headers, {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip) return new Response("Bad request", { status: 400 });
    const handler = /^\/v1\/(mod|appeals)/.test(pathname) ? handleModeration
      : /^\/v1\/(account|members|rooms)/.test(pathname) ? handleMembers
      : /^\/v1\/(posts|kindness|polls|prompts)/.test(pathname) ? handleCommunity
      : /^\/v1\/(notifications|feedback|site|team|streak|games)/.test(pathname) ? handleSite
      : /^\/v1\/(chess|trivia|achievements|visit|analytics)/.test(pathname) ? handleGames : handleSocial;
    const { status, body } = await handler(request, env, pathname, ip);
    // Make open chats drop or restore messages after a ban changes.
    if (status < 300 && request.method !== "GET" && /^\/v1\/mod\/(bans|strikes|appeals)/.test(pathname)) await refreshRooms(env);
    return Response.json(body, { status, headers });
  },
};
