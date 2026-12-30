import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import type { Plugin } from "vite";
import { existsSync } from "node:fs";

/**
 * Preloads the Latin 400 and 700 Space Grotesk woff2 files. Fontsource names them
 * with a content hash at build time, so the URLs are read from the emitted bundle.
 */
function preloadLatinFonts(): Plugin {
  const latinWeights = [
    /space-grotesk-latin-400-normal[^/]*\.woff2$/,
    /space-grotesk-latin-700-normal[^/]*\.woff2$/,
  ];
  return {
    name: "preload-latin-space-grotesk",
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        if (!ctx.bundle) return;
        const tags = Object.keys(ctx.bundle)
          .filter((file) => latinWeights.some((re) => re.test(file)))
          .map((file) => ({
            tag: "link",
            injectTo: "head" as const,
            attrs: {
              rel: "preload",
              as: "font",
              type: "font/woff2",
              crossorigin: true,
              href: `/${file}`,
            },
          }));
        return tags;
      },
    },
  };
}

/**
 * Emits dist/app.html: the un-prerendered template (empty #root plus a neutral loading
 * state, noindex). App-only routes (/resume, /account, /admin/**, /auth-callback) are
 * rewritten to it so they never flash the home prerender that replaces dist/index.html.
 */
function appShell(): Plugin {
  return {
    name: "app-shell",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const index = bundle["index.html"];
      if (!index || index.type !== "asset") return;
      const html = String(index.source)
        .replace(
          "</head>",
          '<meta name="robots" content="noindex, nofollow" /><style>.app-shell-loading{display:grid;place-items:center;min-height:100vh;font:500 14px system-ui,sans-serif;opacity:.7}</style></head>',
        )
        .replace(
          '<div id="root"></div>',
          '<div id="root"><div class="app-shell-loading" role="status">Loading…</div></div>',
        );
      this.emitFile({ type: "asset", fileName: "app.html", source: html });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Java backend dev target. Single variable: VITE_API_URL (default matches profile-backend, port 8080).
  const apiTarget =
    loadEnv(mode, process.cwd(), "").VITE_API_URL || "http://127.0.0.1:8080";
  return {
    define: {
      __HAS_HEADSHOT__: existsSync(
        path.resolve(__dirname, "public/images/sravana-parimi.webp"),
      ),
    },
    plugins: [
      react(),
      tailwindcss(),
      preloadLatinFonts(),
      appShell(),
      VitePWA({
        registerType: "prompt",
        includeAssets: [
          "favicon.svg",
          "icons/*.png",
          "social-preview.svg",
          "robots.txt",
        ],
        manifest: false, // Using manual manifest.webmanifest
        workbox: {
          // Every new visitor downloads this list, so it holds only what all of them need.
          // Themes, their fonts and signed-in areas are cached on first use instead.
          globPatterns: [
            "**/*.{js,css,html,svg}",
            "**/space-grotesk-latin-{400,500,700}-normal-*.woff2",
          ],
          globIgnores: [
            "**/{vendor-pdfjs,look-,aether-,Aether,Admin,Studio,Auth0}*",
            "**/{Themes,Inbox,Team,People,Audit,SiteHealth,Content,InviteAccept}Page-*",
            "**/dashboard-*",
            "index.html",
            "404.html",
          ],
          runtimeCaching: [
            {
              // Hashed names never change content, so the first copy stays good.
              urlPattern: ({ url }: { url: URL }) =>
                url.pathname.startsWith("/assets/"),
              handler: "CacheFirst",
              options: {
                cacheName: "assets",
                expiration: { maxEntries: 80, maxAgeSeconds: 30 * 86400 },
              },
            },
            {
              urlPattern: ({ url }: { url: URL }) =>
                url.pathname === "/api/site",
              handler: "NetworkFirst",
              options: {
                cacheName: "site-content",
                expiration: { maxEntries: 1, maxAgeSeconds: 86400 },
                networkTimeoutSeconds: 5,
              },
            },
            {
              urlPattern: ({ request }: { request: Request }) =>
                request.mode === "navigate",
              handler: "NetworkFirst",
              options: {
                cacheName: "pages",
                expiration: { maxEntries: 30, maxAgeSeconds: 7 * 86400 },
                networkTimeoutSeconds: 4,
              },
            },
            // Workbox matches the full request; use pathname matchers.
            // Private/authenticated API data must never be cached.
            {
              urlPattern: ({ url }: { url: URL }) =>
                url.pathname === "/api/resume" ||
                url.pathname === "/api/me" ||
                url.pathname.startsWith("/api/admin"),
              handler: "NetworkOnly",
            },
          ],
          // index.html is overwritten by the prerender step after this precache manifest
          // is built, so it must not be precached or used as a fallback.
          navigateFallback: "app.html",
          // Only app-only routes get the neutral shell; every other navigation goes to the
          // network (NetworkFirst below) so deep links and unknown URLs get the real page/404.
          navigateFallbackAllowlist: [
            /^\/resume\/?$/,
            /^\/account\/?$/,
            /^\/admin(\/|$)/,
            /^\/auth-callback\/?$/,
          ],
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
    server: {
      port: 5173,
      strictPort: true,
      proxy: { "/api": apiTarget },
      fs: {
        // The studio imports the backend's page-text label map (single source of truth).
        allow: [
          path.resolve(__dirname),
          path.resolve(
            __dirname,
            "../profile-backend/src/main/resources/content-schema",
          ),
        ],
        deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/private/**"],
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "@content-schema": path.resolve(
          __dirname,
          "../profile-backend/src/main/resources/content-schema",
        ),
      },
    },
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (
              id.includes("/node_modules/react/") ||
              id.includes("/node_modules/react-dom/") ||
              id.includes("/node_modules/react-router-dom/")
            )
              return "vendor-react";
            // pdf.js is only reachable from the lazy resume route.
            if (id.includes("/node_modules/pdfjs-dist/")) return "vendor-pdfjs";
            // Auth0 and form libraries stay in their lazy route chunks so the home page never preloads them.
            if (id.includes("/node_modules/@tanstack/react-query/"))
              return "vendor-query";
          },
        },
      },
      chunkSizeWarningLimit: 500,
    },
  };
});
