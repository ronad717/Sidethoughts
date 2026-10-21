import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

const BASE_URL = process.env.SITE_URL || "https://example.com";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async () =>
        new Response(`User-agent: *\nAllow: /\n\nSitemap: ${BASE_URL}/sitemap.xml\n`, {
          headers: { "Content-Type": "text/plain", "Cache-Control": "public, max-age=3600" },
        }),
    },
  },
});
