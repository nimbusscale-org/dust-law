import { defineConfig, devices } from "@playwright/test";

const HOST = "127.0.0.1";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // A test.only left in by mistake would leave out the other tests without failing.
  forbidOnly: process.env.CI !== undefined,
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    // On port 0, the operating system picks a free port.
    command:
      "npm run build:demo -w packages/client && npm run build -w packages/server && PORT=0 FIXED_SEED=116 node packages/server/dist/bundle/main.mjs",
    // Playwright puts the named group in an environment variable of the same name, in capitals.
    wait: { stdout: /http:\/\/127\.0\.0\.1:(?<demo_port>\d+)/ },
  },
  use: { baseURL: `http://${HOST}:${process.env.DEMO_PORT ?? ""}` },
});
