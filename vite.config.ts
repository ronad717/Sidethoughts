// Standard, publicly-documented TanStack Start + Vite setup — no Lovable-specific packages or
// infrastructure involved. This replaces a previous setup that wrapped everything in the
// private `@lovable.dev/vite-tanstack-config` package; that package only exists to make
// Lovable's own hosted editor/sandbox work, so it's been swapped for the plain building blocks
// TanStack's own docs use (https://tanstack.com/start/latest/docs/framework/react/guide/hosting),
// all of which were already plain, public dependencies in this project.
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { VitePWA } from "vite-plugin-pwa";

// Migration testing: outside production builds, ChatRoom.tsx talks to the Cloudflare staging
// backend. Production keeps using Supabase. Remove this when ChatRoom is moved over for real.
function cloudflareChat(): Plugin {
  const adapter = fileURLToPath(new URL("./src/lib/cf-chat-adapter.ts", import.meta.url));
  const isChat = (id?: string) => !!id?.split("?")[0].endsWith("/src/components/ChatRoom.tsx");
  // The screen's own limits, changed to match the new backend.
  const changes = [
    ["const MAX_GIF_PER_WINDOW = 3;", "const MAX_GIF_PER_WINDOW = 5;"],
    ["const GIF_WINDOW_MS = 10 * 60_000;", "const GIF_WINDOW_MS = 15 * 60_000;"],
    ["const NEW_SESSION_MSG_INTERVAL_MS = 15_000;", "const NEW_SESSION_MSG_INTERVAL_MS = 7_000;"],
    ["only 3 GIFs every 10 minutes.", "only 5 GIFs every 15 minutes."],
    // The server checks for slurs and bans, so the screen does not need to.
    ["const slur = detectSlur(text);", "const slur = null as string | null;"],
  ];
  return {
    name: "cloudflare-chat",
    enforce: "pre",
    resolveId(source, importer) {
      if (isChat(importer) && (source === "@/integrations/supabase/client" || source === "@/lib/session")) return adapter;
    },
    transform(code, id) {
      if (!isChat(id)) return;
      let next = code;
      for (const [from, to] of changes) {
        if (!next.includes(from)) this.error(`cloudflare-chat: ChatRoom.tsx no longer contains: ${from}`);
        next = next.replace(from, to);
      }
      return { code: next, map: null };
    },
  };
}

export default defineConfig({
  resolve: {
    // Avoids duplicate React copies being bundled, which otherwise shows up as bizarre
    // "invalid hook call" errors that have nothing to do with the actual code.
    dedupe: ["react", "react-dom"],
  },
  plugins: [
    ...(process.env.VERCEL_ENV !== "production" ? [cloudflareChat()] : []),
    tsConfigPaths(),
    tailwindcss(),
    tanstackStart({
      // Route TanStack Start's server entry to src/server.ts (the SSR error-handling wrapper),
      // instead of the framework's default entry.
      server: { entry: "server" },
    }),
    // NITRO_PRESET is read from the environment (see vercel.json, which sets it to "vercel"
    // for production builds); nitro() with no argument here lets that env var decide the
    // target rather than hardcoding one platform in this file.
    nitro(),
    viteReact(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: null,
      filename: "sw.js",
      devOptions: { enabled: false },
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{js,css,woff2,png,svg,ico}"],
        navigateFallbackDenylist: [/^\/~oauth/, /^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) =>
              request.mode === "navigate" && !url.pathname.startsWith("/~oauth") && !url.pathname.startsWith("/api/"),
            handler: "NetworkFirst",
            options: { cacheName: "sv-pages", networkTimeoutSeconds: 4 },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/_build\/|\/assets\//.test(url.pathname),
            handler: "CacheFirst",
            options: { cacheName: "sv-assets", expiration: { maxEntries: 200 } },
          },
        ],
      },
    }),
  ],
});
