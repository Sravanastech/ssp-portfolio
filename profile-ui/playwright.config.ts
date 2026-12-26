import { defineConfig } from "@playwright/test";

// Parallel worktrees each need their own port.
const port = process.env.PLAYWRIGHT_PORT ?? "5173";
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL: origin,
    // Linux CI Chromium has classic 15px scrollbars; headless hides them by default.
    // Show them everywhere so local runs match CI.
    launchOptions: {
      ignoreDefaultArgs: ["--hide-scrollbars"],
      args: ["--disable-features=OverlayScrollbar,FluentOverlayScrollbar"],
    },
  },
  webServer: {
    command: process.env.PLAYWRIGHT_TEST_BUILD
      ? `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`
      : `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: origin,
    // Reusing a server is opt-in: a dev server started by hand lacks the test Turnstile key
    // below, which makes the contact and resume specs behave differently than in CI.
    reuseExistingServer: !!process.env.PLAYWRIGHT_REUSE_SERVER,
    // Cloudflare's always-pass dummy site key, so the resume gate can render a widget.
    env: { VITE_TURNSTILE_SITE_KEY: "1x00000000000000000000AA" },
    timeout: 120_000,
  },
});
