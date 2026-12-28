import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { makePdf } from "../fixtures/pdf";

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
});
test.afterEach(() => expect(errors).toEqual([]));

const go = (page: Page, name: string) => page.getByRole("navigation", { name: "Módulos" }).getByRole("button", { name, exact: true }).click();
const editor = (page: Page) => page.getByRole("textbox", { name: "Texto del documento" });
const PDF = makePdf(["Capital humano y salarios. doi 10.5555/demo.1", "La educacion eleva la productividad"]);

test("subir, leer, buscar, resaltar, citar y conservar en la copia", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nuevo proyecto" }).click();
  await page.getByLabel("Título", { exact: true }).fill("Libro");
  await page.getByRole("button", { name: "Crear proyecto" }).click();
  await expect(editor(page)).toBeVisible();

  await go(page, "Biblioteca");
  const input = page.getByLabel("Archivos para la biblioteca");
  await input.setInputFiles([
    { name: "falso.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html>") },
    { name: "estudio.pdf", mimeType: "application/pdf", buffer: PDF },
  ]);
  await expect(page.getByRole("alert").filter({ hasText: "no es un PDF" })).toBeVisible();
  await page.getByRole("button", { name: "Abrir estudio.pdf" }).click();
  await expect(page.locator(".textLayer")).toContainText("Capital humano");

  // Referencia propuesta a partir del PDF, completada a mano (sin consultar la red).
  await page.getByRole("button", { name: "Crear referencia" }).click();
  await expect(page.getByLabel("DOI")).toHaveValue("10.5555/demo.1");
  await page.getByLabel("Título de la obra").fill("Capital humano");
  await page.getByLabel("Autor").fill("Autora de Prueba");
  await page.getByRole("button", { name: "Añadir a mano y vincular" }).click();
  await expect(page.getByRole("combobox", { name: "Referencia de estudio.pdf" })).not.toHaveValue("");

  await page.getByLabel("Buscar en el PDF").fill("productividad");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 coincidencia(s)" })).toBeVisible();
  await expect(page.getByRole("spinbutton")).toHaveValue("2");
  await expect(page.locator(".textLayer span.found")).toHaveCount(1);

  await page.locator(".textLayer span", { hasText: "productividad" }).selectText();
  await page.getByRole("button", { name: "Resaltar selección" }).click();
  await expect(page.locator(".pdf-marks span")).toHaveCount(1);
  await page.getByLabel("Comentario en la página 2").fill("idea central");
  await page.getByRole("button", { name: "Marcar esta página" }).click();
  await expect(page.getByRole("list", { name: "Anotaciones" }).getByText("Marcador, p. 2")).toBeVisible();
  await page.getByRole("button", { name: "Insertar en el manuscrito" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Cita añadida" })).toBeVisible();

  await page.reload();
  await expect(editor(page)).toContainText("La educacion eleva la productividad");
  await expect(page.locator(".citation").first()).toContainText("p. 2");

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Exportar copia/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.arcwriter\.zip$/);
  const zip = await readFile(await download.path());
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({ name: "copia.zip", mimeType: "application/zip", buffer: zip });
  await expect(editor(page)).toBeVisible();
  await go(page, "Biblioteca");
  await page.getByRole("button", { name: "Abrir estudio.pdf" }).click();
  await expect(page.locator(".textLayer")).toContainText("Capital humano");
  await expect(page.getByRole("list", { name: "Anotaciones" })).toContainText("productividad");

  await page.getByRole("button", { name: "Volver a la biblioteca" }).click();
  await page.getByRole("button", { name: "Eliminar estudio.pdf" }).click();
  await page.getByRole("button", { name: /^Eliminados/ }).click();
  await page.getByRole("button", { name: "Borrar definitivamente" }).click();
  await page.getByRole("button", { name: "Borrar el archivo" }).click();
  await expect(page.getByText("No hay archivos eliminados.")).toBeVisible();
});
