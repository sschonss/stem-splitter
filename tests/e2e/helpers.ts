import { expect, type Page } from "@playwright/test";

export async function measureTabMemoryMb(page: Page): Promise<number | null> {
  const bytes = await page.evaluate(async () => {
    const perf = performance as Performance & {
      measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>;
    };
    if (perf.measureUserAgentSpecificMemory) {
      try {
        const r = await perf.measureUserAgentSpecificMemory();
        return r.bytes;
      } catch {
        return null;
      }
    }
    const nav = performance as Performance & {
      memory?: { usedJSHeapSize: number };
    };
    return nav.memory?.usedJSHeapSize ?? null;
  });
  return bytes != null ? bytes / (1024 * 1024) : null;
}

export async function waitForSeparationReady(page: Page, timeoutMs: number) {
  await page.locator('[data-testid="separation-ready"]').waitFor({
    state: "visible",
    timeout: timeoutMs,
  });
  await expectStatusContains(page, /Pronto em/i);
}

export async function expectStatusContains(page: Page, re: RegExp) {
  await expect(page.locator('[data-testid="app-status"]')).toContainText(re, { timeout: 3_500_000 });
}