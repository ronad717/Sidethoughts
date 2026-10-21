import { createFileRoute } from "@tanstack/react-router";

// Giphy's content rating scale is y < g < pg < pg-13 < r. Capped at "g" here — the strictest
// rating short of content literally aimed at toddlers — since this site's audience starts at 13
// and anything looser (pg and up) starts allowing innuendo/violence-adjacent content that has no
// place in these chat rooms. This is enforced server-side so it can't be bypassed by a modified
// client.
const RATING = "g";
const LIMIT = 24;

type GiphyResult = {
  title: string;
  images: { fixed_height?: { url: string }; original?: { url: string } };
};

function simplify(results: GiphyResult[]): { title: string; url: string }[] {
  return results
    .map((g) => ({
      title: (g.title || "gif").toLowerCase().replace(/\s*gif\s*$/i, "").trim() || "gif",
      url: g.images?.fixed_height?.url || g.images?.original?.url || "",
    }))
    .filter((g) => g.url);
}

export const Route = createFileRoute("/api/gifs/search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
        const key = process.env.GIPHY_API_KEY;

        if (!key) {
          // No key configured — tell the client so it can fall back to the bundled static list
          // instead of showing an empty picker.
          return Response.json({ ok: false, configured: false, results: [] });
        }

        const endpoint = q
          ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&limit=${LIMIT}&rating=${RATING}&lang=en`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(key)}&limit=${LIMIT}&rating=${RATING}`;

        try {
          const res = await fetch(endpoint);
          if (!res.ok) {
            return Response.json({ ok: false, configured: true, results: [] }, { status: 200 });
          }
          const json = (await res.json()) as { data?: GiphyResult[] };
          return Response.json({ ok: true, configured: true, results: simplify(json.data || []) });
        } catch {
          return Response.json({ ok: false, configured: true, results: [] });
        }
      },
    },
  },
});
