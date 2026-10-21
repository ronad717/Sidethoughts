import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/whoami")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const h = request.headers;
        const ip =
          h.get("cf-connecting-ip") ||
          h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          h.get("x-real-ip") ||
          "";
        const country =
          h.get("cf-ipcountry") ||
          h.get("x-vercel-ip-country") ||
          h.get("x-country-code") ||
          "";
        return new Response(JSON.stringify({ ip, country: country.toUpperCase() }), {
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      },
    },
  },
});