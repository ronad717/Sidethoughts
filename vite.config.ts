// Standard, publicly-documented TanStack Start + Vite setup — no Lovable-specific packages or
// infrastructure involved. This replaces a previous setup that wrapped everything in the
// private `@lovable.dev/vite-tanstack-config` package; that package only exists to make
// Lovable's own hosted editor/sandbox work, so it's been swapped for the plain building blocks
// TanStack's own docs use (https://tanstack.com/start/latest/docs/framework/react/guide/hosting),
// all of which were already plain, public dependencies in this project.
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  resolve: {
    // Avoids duplicate React copies being bundled, which otherwise shows up as bizarre
    // "invalid hook call" errors that have nothing to do with the actual code.
    dedupe: ["react", "react-dom"],
  },
  plugins: [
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
