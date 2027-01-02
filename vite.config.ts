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

// The screens below use the Cloudflare backend. Production builds use the production Worker
// and database; everything else uses staging.
function cloudflareBackend(): Plugin {
  const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));
  const chatAdapter = file("./src/lib/cf-chat-adapter.ts");
  const dataAdapter = file("./src/lib/supabase-cf-more.ts");
  const journalAdapter = file("./src/lib/supabase-cf-journal.ts");
  const session = file("./src/lib/session-cf.tsx");
  const production = process.env.VERCEL_ENV === "production";
  const apiFiles = ["/src/lib/session-cf.tsx", "/src/lib/cf-chat-adapter.ts", "/src/routes/cloudflare-test.tsx"];
  const moved = [
    "/src/routes/index.tsx",
    "/src/lib/site-config.ts",
    "/src/lib/customRooms.ts",
    ...["SettingsPanel", "DMsPanel", "PostsRoom", "FeaturePollsRoom", "KindnessWall", "NotificationsPanel", "BanScreen", "AnnouncementsPanel"]
      .map((name) => `/src/components/${name}.tsx`),
  ];
  // Small changes to existing screens: [text in the file, replacement].
  const edits: Record<string, [string, string][]> = {
    "/src/components/ChatRoom.tsx": [
      ["const MAX_GIF_PER_WINDOW = 3;", "const MAX_GIF_PER_WINDOW = 5;"],
      ["const GIF_WINDOW_MS = 10 * 60_000;", "const GIF_WINDOW_MS = 15 * 60_000;"],
      ["const NEW_SESSION_MSG_INTERVAL_MS = 15_000;", "const NEW_SESSION_MSG_INTERVAL_MS = 7_000;"],
      ["only 3 GIFs every 10 minutes.", "only 5 GIFs every 15 minutes."],
      // The server checks for slurs and bans, so the screen does not need to.
      ["const slur = detectSlur(text);", "const slur = null as string | null;"],
      // Only under-13s are banned.
      ["savedAge < 15", "savedAge < 13"],
      ["Age is under 15", "Age is under 13"],
    ],
    "/src/components/DiaryPanel.tsx": [
      ['<Tabs defaultValue="diary">', '<JournalBackup/>\n        <Tabs defaultValue="diary">'],
      ["It saves to this device too, so it still works offline.", "It is saved only on this device, so keep a backup."],
    ],
    "/src/components/SettingsPanel.tsx": [
      // Only the developer and moderators see the Account option.
      [
        '{ id: "account", label: "Account", icon: KeyRound },',
        '...((isCreator || isMod) ? [{ id: "account" as SectionId, label: "Account", icon: KeyRound }] : []),',
      ],
      ['{section === "account" && (', '{section === "account" && (isCreator || isMod) && <StaffAccount/>}\n          {false && ('],
      // The DM setting is remembered on this device.
      ["const [dms, setDms] = useState(account?.dms_consent ?? false);", 'const [dms, setDms] = useState(localStorage.getItem("st_cf_dms") === "1");'],
      ["setDms(account.dms_consent);", 'setDms(localStorage.getItem("st_cf_dms") === "1");'],
    ],
  };
  const imports: Record<string, string> = {
    "/src/components/SettingsPanel.tsx": 'import { StaffAccount } from "@/components/StaffAccess";',
    "/src/components/DiaryPanel.tsx": 'import { JournalBackup } from "@/components/JournalBackup";',
  };
  return {
    name: "cloudflare-backend",
    enforce: "pre",
    resolveId(source, importer) {
      const from = importer?.split("?")[0] ?? "";
      if (source === "@/lib/session" || source === "../lib/session" || (source === "./session" && from.includes("/src/lib/")))
        return session;
      if (source !== "@/integrations/supabase/client") return;
      if (from.endsWith("/src/components/ChatRoom.tsx")) return chatAdapter;
      if (from.endsWith("/src/components/DiaryPanel.tsx")) return journalAdapter;
      if (moved.some((path) => from.endsWith(path))) return dataAdapter;
    },
    transform(code, id) {
      const clean = id.split("?")[0];
      if (apiFiles.some((path) => clean.endsWith(path))) {
        if (!production) return;
        return { code: code.replace("https://sidethoughts-api-staging.ronad717.workers.dev", "https://sidethoughts-api.ronad717.workers.dev"), map: null };
      }
      const name = Object.keys(edits).find((path) => clean.endsWith(path));
      if (!name) return;
      let next = code;
      for (const [from, to] of edits[name]) {
        if (!next.includes(from)) this.error(`cloudflare-backend: ${name} no longer contains: ${from}`);
        next = next.replace(from, to);
      }
      if (imports[name]) next = `${imports[name]}\n${next}`;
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
    cloudflareBackend(),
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
