import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const FIXTURE = join(process.cwd(), "tests/fixtures/test.mp3");

test.describe("carregar áudio", () => {
  test.beforeAll(() => {
    readFileSync(FIXTURE);
  });

  test("arquivo via input chega à fase de modelo", async ({ page }) => {
    await page.goto("./");
    const input = page.locator('input[type="file"]');
    await input.setInputFiles(FIXTURE);
    await expect(page.locator(".status")).toContainText(/Decodificando/i, { timeout: 15_000 });
    await expect(page.locator(".status")).toContainText(
      /Baixando modelo|Preparando modelo|Separando faixas/i,
      { timeout: 60_000 },
    );
  });

  test("arquivo via arrastar e soltar chega à fase de modelo", async ({ page }) => {
    await page.goto("./");
    const b64 = readFileSync(FIXTURE).toString("base64");
    const dtHandle = await page.evaluateHandle(
      ({ name, b64 }) => {
        const bin = atob(b64);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const dt = new DataTransfer();
        dt.items.add(new File([arr], name, { type: "audio/mpeg" }));
        return dt;
      },
      { name: "test.mp3", b64 },
    );
    const dropZone = page.locator(".file-drop");
    await dropZone.dispatchEvent("drop", { dataTransfer: dtHandle });
    await expect(page.locator(".status")).toContainText(/Decodificando/i, { timeout: 15_000 });
    await expect(page.locator(".status")).toContainText(
      /Baixando modelo|Preparando modelo|Separando faixas/i,
      { timeout: 60_000 },
    );
  });

  test("selecionar o mesmo arquivo duas vezes em sequência (página nova)", async ({ page }) => {
    await page.goto("./");
    const input = page.locator('input[type="file"]');
    await input.setInputFiles(FIXTURE);
    await expect(page.locator(".status")).toContainText(/Decodificando/i, { timeout: 15_000 });
    await page.goto("./");
    await input.setInputFiles(FIXTURE);
    await expect(page.locator(".status")).toContainText(/Decodificando/i, { timeout: 15_000 });
  });
});