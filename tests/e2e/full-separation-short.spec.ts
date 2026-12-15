import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { measureTabMemoryMb, waitForSeparationReady } from "./helpers";
import { stereoWavRms } from "./wavRms";

const FIXTURE = join(process.cwd(), "tests/fixtures/test.mp3");

test.describe("separação completa (curta) @short", () => {
  test("6 faixas, reproduzir e WAV com energia", async ({ page }) => {
    test.setTimeout(900_000);
    await page.goto("./");
    const memBefore = await measureTabMemoryMb(page);
    await page.locator('input[type="file"]').setInputFiles(FIXTURE);
    await waitForSeparationReady(page, 900_000);
    await expect(page.locator(".stem-row")).toHaveCount(6);
    const memAfter = await measureTabMemoryMb(page);
    const memLine = `mem_before_mb=${memBefore ?? "n/d"} mem_after_mb=${memAfter ?? "n/d"}`;
    test.info().annotations.push({ type: "memory_mb", description: memLine });
    console.log(`E2E_METRICS ${test.info().project.name} short ${memLine}`);
    await page.locator('[data-testid="mixer-play"]').click();
    await expect(page.locator('[data-testid="mixer-play"]')).toHaveText(/Pausar/);
    const checkIds = ["drums", "other", "vocals"];
    const rmsById: Record<string, number> = {};
    for (const id of checkIds) {
      const downloadPromise = page.waitForEvent("download", { timeout: 120_000 });
      await page.locator(`[data-testid="stem-download-${id}"]`).click();
      const path = await (await downloadPromise).path();
      expect(path).toBeTruthy();
      rmsById[id] = stereoWavRms(readFileSync(path!));
    }
    expect(rmsById.drums).toBeGreaterThan(0.01);
    expect(rmsById.other).toBeGreaterThan(0.01);
    expect(Math.abs(rmsById.drums - rmsById.other)).toBeGreaterThan(0.005);
    const mixDl = page.waitForEvent("download", { timeout: 120_000 });
    await page.locator('[data-testid="mixer-download-mix"]').click();
    const mixPath = await (await mixDl).path();
    expect(stereoWavRms(readFileSync(mixPath!))).toBeGreaterThan(0.0005);
  });
});