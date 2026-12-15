import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { measureTabMemoryMb, waitForSeparationReady } from "./helpers";
import { stereoWavRms } from "./wavRms";

const FIXTURE = join(process.cwd(), "tests/fixtures/test-5min.mp3");

test.describe("separação completa (5 min) @long", () => {
  test("6 faixas sem crash, memória e tempo", async ({ page }, testInfo) => {
    const readyTimeoutMs = testInfo.project.name === "webkit" ? 6_000_000 : 3_500_000;
    test.setTimeout(readyTimeoutMs + 600_000);
    readFileSync(FIXTURE);
    await page.goto("./");
    const memBefore = await measureTabMemoryMb(page);
    const t0 = Date.now();
    await page.locator('input[type="file"]').setInputFiles(FIXTURE);
    await waitForSeparationReady(page, readyTimeoutMs);
    const elapsedSec = (Date.now() - t0) / 1000;
    const memAfter = await measureTabMemoryMb(page);
    await expect(page.locator(".stem-row")).toHaveCount(6);
    const status = await page.locator('[data-testid="app-status"]').innerText();
    expect(status).toMatch(/6 faixas/);
    const stemIds = ["vocals", "drums", "bass", "other", "guitar", "piano"];
    let loud = 0;
    for (const id of stemIds) {
      const dl = page.waitForEvent("download", { timeout: 180_000 });
      await page.locator(`[data-testid="stem-download-${id}"]`).click();
      const path = await (await dl).path();
      const rms = stereoWavRms(readFileSync(path!));
      if (rms > 0.0003) loud++;
    }
    expect(loud).toBeGreaterThanOrEqual(3);
    await page.locator('[data-testid="mixer-play"]').click();
    await expect(page.locator('[data-testid="mixer-play"]')).toHaveText(/Pausar/);
    const metricsLine = `elapsed_s=${elapsedSec.toFixed(1)} mem_before_mb=${memBefore ?? "n/d"} mem_after_mb=${memAfter ?? "n/d"}`;
    testInfo.annotations.push({ type: "metrics", description: metricsLine });
    console.log(`E2E_METRICS ${testInfo.project.name} ${metricsLine}`);
  });
});