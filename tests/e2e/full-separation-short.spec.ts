import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { measureTabMemoryMb, waitForSeparationReady } from "./helpers";
import { stereoWavRms } from "./wavRms";

const FIXTURE = join(process.cwd(), "tests/fixtures/test.mp3");

test.describe("separação completa (curta) @integration", () => {
  test("6 faixas, reproduzir e WAV com energia", async ({ page }) => {
    test.setTimeout(900_000);
    await page.goto("./");
    const memBefore = await measureTabMemoryMb(page);
    await page.locator('input[type="file"]').setInputFiles(FIXTURE);
    await waitForSeparationReady(page, 900_000);
    await expect(page.locator(".stem-row")).toHaveCount(6);
    const memAfter = await measureTabMemoryMb(page);
    test.info().annotations.push({
      type: "memory_mb",
      description: `heap antes=${memBefore ?? "n/d"} depois=${memAfter ?? "n/d"}`,
    });
    await page.locator('[data-testid="mixer-play"]').click();
    await expect(page.locator('[data-testid="mixer-play"]')).toHaveText(/Pausar/);
    const downloadPromise = page.waitForEvent("download", { timeout: 120_000 });
    await page.locator('[data-testid="stem-download-vocals"]').click();
    const download = await downloadPromise;
    const path = await download.path();
    expect(path).toBeTruthy();
    const wav = readFileSync(path!);
    expect(stereoWavRms(wav)).toBeGreaterThan(0.0005);
    const mixDl = page.waitForEvent("download", { timeout: 120_000 });
    await page.locator('[data-testid="mixer-download-mix"]').click();
    const mixPath = await (await mixDl).path();
    expect(stereoWavRms(readFileSync(mixPath!))).toBeGreaterThan(0.0005);
  });
});