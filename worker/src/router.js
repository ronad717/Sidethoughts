// Sends social requests to social.js and everything else to index.js.
import app from "./index.js";
import { handleSocial } from "./social.js";
export { ChatRoom } from "./chat.js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!/^\/v1\/(friends|dms|blocks|profile)(\/|$)/.test(pathname)) return app.fetch(request, env);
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
    const { status, body } = await handleSocial(request, env, pathname, ip);
    return Response.json(body, { status, headers });
  },
};
