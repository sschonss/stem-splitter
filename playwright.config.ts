import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4173/stem-splitter/",
    headless: true,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: ["--enable-precise-memory-info"],
        },
      },
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
    },
  ],
  webServer: {
    command:
      "VITE_LOCAL_MODELS=1 npm run build && VITE_LOCAL_MODELS=1 npm run preview -- --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173/stem-splitter/",
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});