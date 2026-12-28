import { expect, test, type Page } from "@playwright/test";
import { existsSync, readdirSync } from "node:fs";

// Las librerías se descargan con `npm run python:paquetes`; sin ellas esta prueba se omite.
const packages = existsSync("public/pyodide") && readdirSync("public/pyodide").some((f) => f.startsWith("statsmodels"));

const editor = (page: Page) => page.getByRole("textbox", { name: "Texto del documento" });
const output = (page: Page) => page.locator(".code-output");
const go = (page: Page, name: string) => page.getByRole("navigation", { name: "Módulos" }).getByRole("button", { name, exact: true }).click();

async function newCode(page: Page, code: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Nuevo proyecto" }).click();
  await page.getByLabel("Título", { exact: true }).fill("Libro");
  await page.getByRole("button", { name: "Crear proyecto" }).click();
  await editor(page).click();
  await page.keyboard.type("/Bloque de código");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText(code);
}
const run = (page: Page) => page.getByRole("button", { name: /^Ejecutar/ }).click();

test("ejecutar, guardar el resultado y avisar cuando el código cambia", async ({ page }) => {
  await newCode(page, "print('media', sum([1, 2, 3]) / 3)\n6 * 7");
  await page.keyboard.press("Control+Enter");
  await expect(output(page)).toContainText("media 2.0", { timeout: 60_000 });
  await expect(output(page)).toContainText("42");
  await expect(output(page)).toContainText("Pyodide");
  await expect(page.locator(".save-state")).toHaveText("Guardado");
  await page.reload();
  await expect(output(page)).toContainText("media 2.0");
  await expect(page.locator(".stale")).toHaveCount(0);

  await page.locator(".manuscript pre").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" + 1");
  await expect(page.locator(".stale")).toHaveCount(1);
  await run(page);
  await expect(page.locator(".stale")).toHaveCount(0, { timeout: 60_000 });
  await expect(output(page)).toHaveCount(1);
});

test("el código no tiene red ni acceso a los datos de la aplicación", async ({ page }) => {
  const reached: string[] = [];
  page.on("response", (r) => { if (r.url().includes("desde-python")) reached.push(r.url()); });
  await newCode(page, `import js
async def probar(nombre, accion):
    try:
        await accion()
        print(nombre, "PERMITIDO")
    except Exception:
        print(nombre, "bloqueado")
async def bd():
    js.indexedDB.open("arcwriter")
await probar("api", lambda: js.fetch("http://localhost:3100/api/ai?desde-python"))
await probar("pagina", lambda: js.fetch("http://localhost:3100/?desde-python"))
await probar("externo", lambda: js.fetch("https://example.com/?desde-python"))
await probar("base", bd)
print("origen", js.location.origin)`);
  await run(page);
  await expect(output(page)).toContainText("origen", { timeout: 60_000 });
  const text = await output(page).locator("pre").first().textContent();
  expect(text).not.toContain("PERMITIDO");
  for (const name of ["api", "pagina", "externo", "base"]) expect(text).toContain(`${name} bloqueado`);
  expect(reached).toEqual([]);
  expect(text).toContain("origen null");
});

test("detener un bucle infinito, mostrar errores y leer datos de la biblioteca", async ({ page }) => {
  await newCode(page, "while True:\n    pass");
  await run(page);
  await expect(page.getByRole("status").filter({ hasText: "Ejecutando" })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Detener" }).click();
  await expect(output(page)).toContainText("Ejecución detenida");

  await go(page, "Biblioteca");
  await page.getByLabel("Archivos para la biblioteca").setInputFiles({ name: "ventas.csv", mimeType: "text/csv", buffer: Buffer.from("x\n10\n20\n") });
  await expect(page.getByRole("list", { name: "Archivos" })).toContainText("ventas.csv");
  await go(page, "Manuscrito");
  await page.locator(".manuscript pre").first().click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("import csv\nprint(sum(int(r['x']) for r in csv.DictReader(open('ventas.csv'))))\n1/0");
  await run(page);
  await expect(output(page)).toContainText("ZeroDivisionError", { timeout: 60_000 });
  await expect(output(page)).toContainText("30");
  await expect(output(page)).toContainText("Datos: ventas.csv");
});

test("pandas, statsmodels y un gráfico de Matplotlib", async ({ page }) => {
  test.skip(!packages, "Faltan las librerías: npm run python:paquetes");
  test.setTimeout(180_000);
  await newCode(page, `import numpy as np
import pandas as pd
import statsmodels.formula.api as smf
import matplotlib.pyplot as plt

rng = np.random.default_rng(1)
datos = pd.DataFrame({"x": rng.normal(size=200)})
datos["y"] = 1 + 2 * datos["x"] + rng.normal(size=200)
modelo = smf.ols("y ~ x", datos).fit(cov_type="HC1")
print("pendiente", round(modelo.params["x"], 1))
plt.scatter(datos.x, datos.y)
datos.head(3)`);
  await run(page);
  await expect(output(page)).toContainText("pendiente", { timeout: 150_000 });
  await expect(output(page).locator("table tr")).toHaveCount(4);
  const image = output(page).getByRole("img", { name: "Gráfico 1 generado por el código" });
  await expect(image).toBeVisible();
  expect(await image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(200);
});
