import { makePdf } from "../fixtures/pdf";
import { expect, test, type Page } from "@playwright/test";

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

  // Una cuenta que no está en AI_ALLOWED_EMAILS no puede gastar la clave.
  await modules.getByRole("button", { name: "Manuscrito", exact: true }).click();
  await page.getByRole("tab", { name: "Asistente" }).click();
  await expect(page.getByText("no está autorizada para usar la IA")).toBeVisible();

  await page.getByRole("link", { name: "ARCWriter Studio" }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByLabel("Correo")).toBeVisible();
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("clave-de-prueba-123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("link", { name: /Econometría Aplicada/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("una cuenta autorizada usa el asistente y queda registrado el gasto", async ({ page, request }) => {
  expect((await request.post("/api/ai", { data: {} })).status()).toBe(401);
  await page.goto("/");
  await page.getByRole("button", { name: "Crear una cuenta nueva" }).click();
  await page.getByLabel("Correo").fill("autorizada@example.com");
  await page.getByLabel("Contraseña").fill("clave-de-prueba-123");
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await page.getByRole("button", { name: "Crear el libro de demostración" }).click();
  await page.getByRole("tab", { name: "Asistente" }).click();
  await page.getByLabel("Qué necesitas").fill("Propón un índice");
  await page.getByRole("button", { name: "Revisar lo que se enviará" }).click();
  await page.getByRole("button", { name: "Enviar a Claude" }).click();
  await expect(page.getByText("Respuesta simulada")).toBeVisible();
  await expect(page.getByText(/Gasto del mes: \$0\.01/)).toBeVisible();
});

async function signUp(page: Page, email: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Crear una cuenta nueva" }).click();
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("clave-de-prueba-123");
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
}

test("dos personas escriben a la vez sin perder nada", async ({ browser }) => {
  test.setTimeout(120_000);
  const [ana, beto] = [await (await browser.newContext()).newPage(), await (await browser.newContext()).newPage()];
  const errors: string[] = [];
  for (const page of [ana, beto]) page.on("pageerror", (e) => errors.push(e.message));
  const id = Date.now();
  await signUp(beto, `beto-${id}@example.com`);
  await signUp(ana, `ana-${id}@example.com`);
  await ana.getByRole("button", { name: "Nuevo proyecto" }).click();
  await ana.getByLabel("Título", { exact: true }).fill("Libro a cuatro manos");
  await ana.getByRole("button", { name: "Crear proyecto" }).click();
  const editorOf = (page: Page) => page.getByRole("textbox", { name: "Texto del documento" });
  await editorOf(ana).click();
  await ana.keyboard.type("Primer párrafo");
  await ana.keyboard.press("Enter");
  await ana.keyboard.type("Segundo párrafo");
  await expect(ana.locator(".save-state")).toHaveText("Guardado");

  await ana.getByRole("button", { name: "Compartir" }).click();
  await ana.getByLabel("Correo de la persona").fill("nadie@example.com");
  await ana.getByRole("button", { name: "Dar acceso" }).click();
  await expect(ana.getByRole("dialog").getByRole("alert")).toContainText("no hay una cuenta");
  await ana.getByLabel("Correo de la persona").fill(`beto-${id}@example.com`);
  await ana.getByRole("button", { name: "Dar acceso" }).click();
  await expect(ana.getByRole("list", { name: "Personas con acceso" }).getByRole("listitem")).toHaveCount(2);
  await ana.getByRole("button", { name: "Cerrar" }).click();

  await beto.reload();
  await beto.getByRole("link", { name: /Libro a cuatro manos/ }).click();
  await expect(editorOf(beto)).toContainText("Segundo párrafo");

  // Escriben al mismo tiempo en párrafos distintos.
  await editorOf(ana).locator("p").first().click();
  await ana.keyboard.press("End");
  await editorOf(beto).locator("p").nth(1).click();
  await beto.keyboard.press("End");
  await Promise.all([ana.keyboard.type(" escrito por Ana", { delay: 40 }), beto.keyboard.type(" escrito por Beto", { delay: 40 })]);
  for (const page of [ana, beto]) {
    await expect(editorOf(page).locator("p").first()).toHaveText("Primer párrafo escrito por Ana");
    await expect(editorOf(page).locator("p").nth(1)).toHaveText("Segundo párrafo escrito por Beto");
  }

  // Sin red: lo escrito se conserva y llega al volver.
  await beto.context().setOffline(true);
  await beto.keyboard.type(" sin conexión");
  await editorOf(ana).locator("p").first().click();
  await ana.keyboard.press("End");
  await ana.keyboard.type(" mientras tanto");
  await beto.context().setOffline(false);
  for (const page of [ana, beto]) {
    await expect(editorOf(page)).toContainText("Beto sin conexión", { timeout: 30_000 });
    await expect(editorOf(page)).toContainText("Ana mientras tanto", { timeout: 30_000 });
  }

  // La estructura también llega, y al recargar no se duplica ni falta texto.
  await expect(beto.locator(".save-state")).toHaveText("Guardado", { timeout: 30_000 });
  await ana.reload();
  await expect(editorOf(ana).locator("p")).toHaveCount(2);
  await expect(editorOf(ana)).toContainText("Beto sin conexión");
  expect(errors).toEqual([]);
});
