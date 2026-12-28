import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Reglas automáticas de WCAG 2.2 A y AA. No sustituyen una revisión con lector de pantalla. */
async function audit(page: Page, where: string, found: string[]) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  for (const v of violations) found.push(`${where}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
}

for (const theme of ["light", "sepia", "dark"]) {
  test(`accesibilidad en el tema ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((t) => localStorage.setItem("arc:theme", t), theme);
    const found: string[] = [];
    await page.goto("/");
    await expect(page.getByRole("button", { name: /demostración/i })).toBeVisible();
    await audit(page, "inicio", found);
    await page.getByRole("button", { name: "Nuevo proyecto" }).click();
    await audit(page, "nuevo proyecto", found);
    await page.keyboard.press("Escape");
    await page.reload();
    await page.getByRole("button", { name: /demostración/i }).click();
    await expect(page.getByRole("textbox", { name: "Texto del documento" })).toBeVisible();
    await audit(page, "manuscrito", found);
    for (const tab of ["Sinopsis", "Notas", "Cifras", "Historial", "Asistente"]) {
      await page.getByRole("tab", { name: tab }).click();
      await audit(page, `inspector ${tab}`, found);
    }
    const modules = page.getByRole("navigation", { name: "Módulos" });
    for (const name of ["Planificación", "Biblioteca", "Referencias", "Conocimiento", "Métricas", "Datos del proyecto", "Papelera"]) {
      await modules.getByRole("button", { name, exact: true }).click();
      await audit(page, name, found);
    }
    await page.getByRole("button", { name: "Publicar el libro" }).click();
    await audit(page, "publicar", found);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Buscar (Ctrl+K)" }).click();
    await audit(page, "buscar", found);
    expect(found).toEqual([]);
  });
}

test("a 320 px no hay desplazamiento horizontal y los paneles se abren de uno en uno", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= 320);
  await page.getByRole("button", { name: /demostración/i }).click();
  const editor = page.getByRole("textbox", { name: "Texto del documento" });
  await expect(editor).toBeVisible();
  expect((await editor.boundingBox())!.width).toBeGreaterThan(240);
  expect(await fits()).toBe(true);
  await page.getByRole("button", { name: /árbol/ }).click();
  await expect(editor).toBeHidden();
  await page.getByRole("button", { name: "Evaluación de impacto", exact: true }).click();
  await expect(editor).toBeVisible();
  await page.getByRole("button", { name: /inspector/ }).click();
  await expect(page.getByRole("tab", { name: "Sinopsis" })).toBeVisible();
  await page.getByRole("button", { name: "Volver al texto" }).click();
  await expect(editor).toBeVisible();
  expect(await fits()).toBe(true);
});
