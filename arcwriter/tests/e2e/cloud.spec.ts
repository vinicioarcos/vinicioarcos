import { makePdf } from "../fixtures/pdf";
import { expect, test } from "@playwright/test";

test("cuenta, escritura persistente en Supabase y cierre de sesión", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const email = `e2e-${Date.now()}@example.com`;

  await page.goto("/");
  await page.getByRole("button", { name: "Crear una cuenta nueva" }).click();
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("clave-de-prueba-123");
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await page.getByRole("button", { name: "Crear el libro de demostración" }).click();

  const editor = page.getByRole("textbox", { name: "Texto del documento" });
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Frase guardada en la nube.");
  await expect(page.locator(".save-state")).toHaveText("Guardado");
  await page.reload();
  await expect(editor).toContainText("Frase guardada en la nube.");

  const modules = page.getByRole("navigation", { name: "Módulos" });
  await modules.getByRole("button", { name: "Referencias", exact: true }).click();
  await expect(page.getByRole("list", { name: "Biblioteca" }).getByRole("listitem")).toHaveCount(5);
  await expect(page.getByText("Bibliografía citada")).toBeVisible();
  await modules.getByRole("button", { name: "Manuscrito", exact: true }).click();
  await page.getByRole("tab", { name: "Historial" }).click();
  await expect(page.getByRole("list", { name: "Versiones" })).toContainText("Automática");

  await modules.getByRole("button", { name: "Biblioteca", exact: true }).click();
  await page.getByLabel("Archivos para la biblioteca").setInputFiles({ name: "estudio.pdf", mimeType: "application/pdf", buffer: makePdf(["Texto en la nube"]) });
  await page.getByRole("button", { name: "Abrir estudio.pdf" }).click();
  await expect(page.locator(".textLayer")).toContainText("Texto en la nube");
  await page.getByRole("button", { name: "Nota en la página" }).click();
  await expect(page.getByLabel("Comentario en la página 1")).toBeVisible();

  await page.getByRole("link", { name: "ARCWriter Studio" }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByLabel("Correo")).toBeVisible();
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("clave-de-prueba-123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("link", { name: /Econometría Aplicada/ })).toBeVisible();
  expect(errors).toEqual([]);
});
