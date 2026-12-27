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
const row = (page: Page, name: string) => page.getByRole("tree").getByRole("button", { name, exact: true });
const saved = (page: Page) => expect(page.locator(".save-state")).toHaveText("Guardado");

async function newProject(page: Page, title = "Mi libro") {
  await page.goto("/");
  await page.getByRole("button", { name: "Nuevo proyecto" }).click();
  await page.getByLabel("Título", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Crear proyecto" }).click();
  await expect(editor(page)).toBeVisible();
}

test("escribir, guardar y recuperar tras recargar", async ({ page }) => {
  await newProject(page);
  await row(page, "Capítulo 1").click();
  await editor(page).click();
  await page.keyboard.type("La demanda cae cuando sube el precio.");
  await saved(page);
  await expect(page.getByText("7 palabras", { exact: true })).toBeVisible();
  await page.reload();
  await row(page, "Capítulo 1").click();
  await expect(editor(page)).toContainText("La demanda cae");
});

test("no pierde texto al cambiar de documento o cerrar antes del guardado", async ({ page }) => {
  await newProject(page);
  await editor(page).click();
  await page.keyboard.type("texto urgente");
  await row(page, "Prefacio").click();
  await row(page, "Portada").click();
  await expect(editor(page)).toContainText("texto urgente");
  await editor(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" final");
  await page.reload();
  await expect(editor(page)).toContainText("texto urgente final");
});

test("menú / inserta un bloque académico y una ecuación", async ({ page }) => {
  await newProject(page);
  await editor(page).click();
  await page.keyboard.type("/teorema");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Todo estimador");
  await expect(editor(page).locator('[data-academic="teorema"]')).toContainText("Todo estimador");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/ecuacion en bloque");
  await page.keyboard.press("Enter");
  await page.getByLabel("Código LaTeX").fill("E = mc^2");
  await page.getByRole("button", { name: "Insertar ecuación" }).click();
  await expect(editor(page).locator(".katex")).toBeVisible();
  await saved(page);
});

test("árbol: renombrar, arrastrar, anidar, duplicar, papelera", async ({ page }) => {
  await newProject(page);
  await row(page, "Capítulo 1").dblclick();
  await page.getByLabel("Nuevo nombre").fill("Oferta y demanda");
  await page.keyboard.press("Enter");

  const from = await row(page, "Oferta y demanda").boundingBox();
  const to = await row(page, "Introducción").boundingBox();
  await page.mouse.move(from!.x + 10, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + 10, to!.y + to!.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("treeitem", { name: /Introducción/ }).getByRole("treeitem", { name: /Oferta y demanda/ })).toBeVisible();

  await page.getByRole("button", { name: "Acciones de Introducción" }).click();
  await page.getByRole("menuitem", { name: "Duplicar" }).click();
  await expect(row(page, "Introducción (copia)")).toBeVisible();
  await page.getByRole("button", { name: "Acciones de Introducción (copia)" }).click();
  await page.getByRole("menuitem", { name: "Mover a la papelera" }).click();
  await expect(row(page, "Introducción (copia)")).toBeHidden();
  await page.getByRole("button", { name: "Papelera" }).click();
  await page.getByRole("button", { name: "Restaurar" }).click();
  await page.getByRole("button", { name: "Manuscrito", exact: true }).click();
  await expect(row(page, "Introducción (copia)")).toBeVisible();
  await page.reload();
  await expect(row(page, "Introducción (copia)")).toBeVisible();
});

test("conflicto entre dos pestañas sin sobrescritura silenciosa", async ({ page, context }) => {
  await newProject(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await editor(other).click();
  await other.keyboard.type("desde la segunda");
  await saved(other);
  await editor(page).click();
  await page.keyboard.type("desde la primera");
  await expect(page.getByRole("dialog", { name: "El documento cambió en otro lugar" })).toBeVisible();
  await page.getByRole("button", { name: "Usar la versión guardada" }).click();
  await expect(editor(page)).toContainText("desde la segunda");
});

test("demostración, búsqueda, métricas, copia e importación", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Crear el libro de demostración" }).click();
  await row(page, "Regresión lineal simple").click();
  await expect(editor(page).locator(".katex").first()).toBeVisible();
  await expect(editor(page).getByRole("img")).toBeVisible();
  await expect(editor(page)).toContainText("Datos del ejemplo".slice(0, 5));

  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Buscar en el manuscrito").fill("tendencias paralelas");
  await page.keyboard.press("Enter");
  await expect(editor(page)).toContainText("tendencias paralelas");

  await page.getByRole("button", { name: "Métricas" }).click();
  await expect(page.getByRole("heading", { name: "Extensión por elemento" })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar copia del proyecto" }).click(),
  ]);
  const path = await download.path();
  expect(JSON.parse(await readFile(path, "utf8")).nodes).toHaveLength(12);
  await page.goto("/");
  await page.getByLabel("Archivo de copia").setInputFiles(path);
  await expect(row(page, "Evaluación de impacto")).toBeVisible();
});

test("una barra en la prosa no dispara órdenes y duplicar incluye lo recién escrito", async ({ page }) => {
  await newProject(page);
  await editor(page).click();
  await page.keyboard.type("oferta / b");
  await page.keyboard.press("Enter");
  await page.keyboard.type("siguiente");
  await expect(editor(page).locator("p")).toHaveText(["oferta / b", "siguiente"]);
  await page.getByRole("button", { name: "Acciones de Portada" }).click();
  await page.getByRole("menuitem", { name: "Duplicar" }).click();
  await expect(row(page, "Portada (copia)")).toBeVisible();
  await expect(editor(page)).toContainText("siguiente");
});
