import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("publicar la demo en los cuatro formatos", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
  await page.goto("/");
  await page.getByRole("button", { name: /demostración/i }).click();
  await page.getByRole("button", { name: "Publicar el libro" }).click();
  const dialog = page.getByRole("dialog", { name: "Publicar el libro" });

  for (const [button, file, marker] of [
    ["Word (.docx)", /\.docx$/, "word/document.xml"],
    ["EPUB", /\.epub$/, "application/epub+zip"],
    ["LaTeX (.zip)", /\.latex\.zip$/, "main.tex"],
  ] as const) {
    const waiting = page.waitForEvent("download");
    await dialog.getByRole("button", { name: button }).click();
    const download = await waiting;
    expect(download.suggestedFilename()).toMatch(file);
    const bytes = readFileSync(await download.path());
    expect(bytes.subarray(0, 2).toString()).toBe("PK");
    expect(bytes.includes(marker)).toBe(true);
  }

  await dialog.getByRole("button", { name: "PDF (imprimir)" }).click();
  await expect(dialog.getByText("Se abrió el diálogo de impresión.")).toBeVisible();
  const printed = page.frameLocator('iframe[title="Vista de impresión"]');
  await expect(printed.locator(".title-page h1")).toContainText("Econometría Aplicada");
  await expect(printed.locator("math").first()).toBeAttached();
  await expect(printed.locator(".bibliography p")).toHaveCount(5);
  expect(errors).toEqual([]);
});
