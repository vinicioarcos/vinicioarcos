import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
});
test.afterEach(() => expect(errors).toEqual([]));

const editor = (page: Page) => page.getByRole("textbox", { name: "Texto del documento" });
const go = (page: Page, name: string) => page.getByRole("navigation", { name: "Módulos" }).getByRole("button", { name, exact: true }).click();
const saved = (page: Page) => expect(page.locator(".save-state")).toHaveText("Guardado");

async function newProject(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Nuevo proyecto" }).click();
  await page.getByLabel("Título", { exact: true }).fill("Libro");
  await page.getByRole("button", { name: "Crear proyecto" }).click();
  await expect(editor(page)).toBeVisible();
}

const BIB = "@book{w, author={Wooldridge, Jeffrey M.}, title={Introductory econometrics}, year={2020}, publisher={Cengage}}";

async function importBib(page: Page) {
  await go(page, "Referencias");
  await page.getByRole("button", { name: "Importar", exact: true }).click();
  await page.getByLabel("O pega aquí").fill(BIB);
  await page.getByRole("button", { name: "Importar referencias" }).click();
}

test("importar BibTeX, citar, bibliografía y cambio de estilo", async ({ page }) => {
  await newProject(page);
  await importBib(page);
  await expect(page.getByRole("status").filter({ hasText: "1 añadidas" })).toBeVisible();
  await importBib(page);
  await expect(page.getByRole("status").filter({ hasText: "1 omitidas" })).toBeVisible();

  await go(page, "Manuscrito");
  await editor(page).click();
  await page.keyboard.type("Según la teoría ");
  await page.getByRole("button", { name: "Insertar cita" }).click();
  await page.getByRole("checkbox").check();
  await page.getByLabel("Páginas de Introductory econometrics").fill("45");
  await page.getByRole("button", { name: "Guardar cita" }).click();
  await expect(editor(page).locator(".citation")).toHaveText("(Wooldridge, 2020, p. 45)");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/bibliografia");
  await page.keyboard.press("Enter");
  await expect(editor(page).locator(".bibliography")).toContainText("Cengage");
  await saved(page);
  await page.reload();
  await expect(editor(page).locator(".citation")).toHaveText("(Wooldridge, 2020, p. 45)");

  await go(page, "Datos del proyecto");
  await page.getByLabel("Estilo bibliográfico").selectOption("IEEE");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Guardado.", { exact: true })).toBeVisible();
  await go(page, "Manuscrito");
  await expect(editor(page).locator(".citation")).toHaveText("[1, p. 45]");

  await go(page, "Referencias");
  await expect(page.getByText("Citada en: Portada")).toBeVisible();
  const [bib] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar BibTeX" }).click()]);
  expect(await readFile(await bib.path(), "utf8")).toContain("@book");

  await page.getByRole("button", { name: "Eliminar Introductory econometrics" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "referencia eliminada" })).toBeVisible();
  await go(page, "Manuscrito");
  await expect(editor(page).locator(".citation")).toContainText("no disponible");
});

test("buscar e importar desde Crossref (respuesta simulada)", async ({ page }) => {
  await page.route("https://api.crossref.org/**", (route) => route.fulfill({
    headers: { "access-control-allow-origin": "*" },
    json: { message: { items: [{ type: "journal-article", title: ["Obra simulada de prueba"], author: [{ family: "Prueba", given: "P." }], issued: { "date-parts": [[2001]] }, DOI: "10.5555/prueba" }] } },
  }));
  await newProject(page);
  await go(page, "Referencias");
  await page.getByRole("button", { name: "Buscar en Crossref" }).click();
  await page.getByLabel("DOI, título o autor").fill("obra simulada");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByRole("button", { name: "Añadir", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByText("Datos de Crossref")).toBeVisible();
});

test("versiones: automática, instantánea, comparar y restaurar", async ({ page }) => {
  await newProject(page);
  await editor(page).click();
  await page.keyboard.type("texto original");
  await saved(page);
  await page.getByRole("tab", { name: "Historial" }).click();
  await page.getByLabel("Nombre de la instantánea").fill("antes del cambio");
  await page.getByRole("button", { name: "Guardar versión" }).click();
  await expect(page.getByRole("list", { name: "Versiones" })).toContainText("antes del cambio");
  await editor(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" con añadidos");
  await saved(page);
  await page.getByRole("list", { name: "Versiones" }).getByRole("listitem").filter({ hasText: "antes del cambio" }).getByRole("button", { name: "Comparar" }).click();
  await expect(page.getByLabel("Diferencias").locator("ins")).toContainText("añadidos");
  await page.getByRole("button", { name: "Restaurar esta versión" }).click();
  await expect(editor(page)).toHaveText("texto original");
  await expect(page.getByRole("list", { name: "Versiones" })).toContainText("Antes de restaurar");
  await page.reload();
  await expect(editor(page)).toHaveText("texto original");
});

test("planificación: corcho, esquema, kanban y cronograma", async ({ page }) => {
  await newProject(page);
  await go(page, "Planificación");
  const cards = page.locator(".cork h3");
  await expect(cards.first()).toContainText("Portada");
  await page.getByRole("button", { name: "Atrasar Portada" }).click();
  await expect(cards.first()).toContainText("Prefacio");
  await page.getByLabel("Sinopsis de Prefacio").fill("de qué trata");
  await page.getByRole("tab", { name: "Esquema" }).click();
  await page.getByLabel("Inicio de Prefacio").fill("2026-01-05");
  await page.getByLabel("Entrega de Prefacio").fill("2026-01-20");
  await page.getByLabel("Responsable de Prefacio").fill("Ana");
  await page.getByRole("tab", { name: "Kanban" }).click();
  const card = page.getByRole("region", { name: "Pendiente" }).getByRole("button", { name: "Prefacio", exact: true });
  const from = (await card.boundingBox())!;
  const to = (await page.getByRole("region", { name: "En investigación" }).boundingBox())!;
  await page.mouse.move(from.x + 5, from.y + 5);
  await page.mouse.down();
  await page.mouse.move(to.x + 40, to.y + 80, { steps: 10 });
  await page.mouse.up();
  await expect(page.getByRole("region", { name: "En investigación" })).toContainText("Prefacio");
  await page.getByRole("tab", { name: "Cronograma" }).click();
  await expect(page.locator('[data-late="true"]')).toHaveCount(1);
  await page.reload();
  await go(page, "Planificación");
  await expect(page.getByLabel("Sinopsis de Prefacio")).toHaveValue("de qué trata");
  await page.getByRole("tab", { name: "Esquema" }).click();
  await expect(page.getByLabel("Responsable de Prefacio")).toHaveValue("Ana");
  await expect(page.getByLabel("Estado de Prefacio")).toHaveValue("investigacion");
});
