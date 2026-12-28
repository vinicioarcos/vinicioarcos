import { expect, test, type Page } from "@playwright/test";

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
});
test.afterEach(() => expect(errors).toEqual([]));

const editor = (page: Page) => page.getByRole("textbox", { name: "Texto del documento" });
const lastRequest = async () => (await fetch("http://localhost:3199/last")).json();

async function open(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Nuevo proyecto" }).click();
  await page.getByLabel("Título", { exact: true }).fill("Libro");
  await page.getByRole("button", { name: "Crear proyecto" }).click();
  await editor(page).click();
  await page.keyboard.type("La educacion sube salario.");
  await expect(page.locator(".save-state")).toHaveText("Guardado");
  await page.getByRole("tab", { name: "Asistente" }).click();
}

async function ask(page: Page, instruction: string) {
  await page.getByLabel("Qué necesitas").fill(instruction);
  await page.getByRole("button", { name: "Revisar lo que se enviará" }).click();
  await page.getByRole("button", { name: "Enviar a Claude" }).click();
}

test("proponer, rechazar, aceptar, versión previa, fuentes y gasto", async ({ page }) => {
  await open(page);
  await editor(page).locator("p").first().selectText();
  await ask(page, "Corrige el texto");
  const proposal = page.getByRole("region", { name: "Propuesta" });
  await expect(proposal.getByTestId("ai-text")).toHaveText("REVISADO: La educacion sube salario.");
  await expect(editor(page)).not.toContainText("REVISADO");

  const sent = await lastRequest();
  expect(sent.body).toMatchObject({ model: "claude-opus-5-6", stream: true, fallbacks: "default" });
  expect(sent.beta).toContain("server-side-fallback");

  await proposal.getByRole("button", { name: "Rechazar" }).click();
  await expect(editor(page)).not.toContainText("REVISADO");

  await editor(page).locator("p").first().selectText();
  await ask(page, "Corrige el texto");
  await page.getByRole("button", { name: "Sustituir selección" }).click();
  await expect(editor(page)).toHaveText("REVISADO: La educacion sube salario.");
  await expect(page.locator(".save-state")).toHaveText("Guardado");
  await page.reload();
  await expect(editor(page)).toContainText("REVISADO");
  await page.getByRole("tab", { name: "Historial" }).click();
  await expect(page.getByRole("list", { name: "Versiones" })).toContainText("Antes de aplicar IA");

  await page.getByRole("tab", { name: "Asistente" }).click();
  await page.getByRole("combobox", { name: "Asistente" }).selectOption("metodologo");
  await page.getByLabel("Contexto").selectOption("section");
  await ask(page, "Evalúa esta sección");
  await expect(page.getByRole("list", { name: "Fuentes" })).toContainText("REVISADO");
  await expect(page.getByText(/Gasto del mes: \$0\.0[1-9]/)).toBeVisible();
  await page.getByRole("button", { name: "Guardar como nota" }).click();
  await page.getByRole("navigation", { name: "Módulos" }).getByRole("button", { name: "Conocimiento", exact: true }).click();
  await expect(page.getByRole("list", { name: "Entradas" })).toContainText("Respuesta simulada");
});

test("una respuesta cortada no se puede aplicar", async ({ page }) => {
  await open(page);
  await ask(page, "respuesta cortada");
  await expect(page.getByRole("alert").filter({ hasText: "incompleta" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Insertar debajo" })).toHaveCount(0);
});

test("el servidor rechaza orígenes ajenos y peticiones no válidas", async ({ request }) => {
  const foreign = await request.post("/api/ai", { headers: { origin: "https://otro.example" }, data: {} });
  expect(foreign.status()).toBe(403);
  expect((await request.post("/api/ai", { data: { agent: "escritor" } })).status()).toBe(400);
});
