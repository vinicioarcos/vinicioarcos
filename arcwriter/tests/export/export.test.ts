/**
 * Abre cada formato con su herramienta real. Requiere xelatex, LibreOffice, pdftotext,
 * Chromium (Playwright) y EPUBCHECK_JAR. Si falta una, la prueba falla: no se omite.
 */
import { chromium } from "@playwright/test";
import type { JSONContent } from "@tiptap/core";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { unzipSync } from "fflate";
import { beforeAll, describe, expect, it } from "vitest";
import { format } from "@/citation/engine";
import { demoProject } from "@/demo/econometria";
import { makeNode } from "@/domain/factory";
import { manuscriptCitations } from "@/domain/citations";
import { fingerprint } from "@/python/result";
import { buildBook, type Book } from "@/publish/book";
import { toDocx } from "@/publish/docx";
import { toEpub } from "@/publish/epub";
import { printDocument } from "@/publish/html";
import { toLatex } from "@/publish/latex";

const dir = mkdtempSync(join(tmpdir(), "arcwriter-export-"));
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4zwAE/xkgFAAb8gP91pbyKwAAAABJRU5ErkJggg==";
const t = (text: string, ...marks: { type: string; attrs?: Record<string, string> }[]) => ({ type: "text", text, ...(marks.length ? { marks } : {}) });
const p = (...content: JSONContent[]) => ({ type: "paragraph", content });
const item = (...content: JSONContent[]) => ({ type: "listItem", content });
const cell = (type: string, text: string, colspan = 1) => ({ type, attrs: { colspan, rowspan: 1 }, content: [p(t(text))] });
const code = "print('α ≤ β & 100%')";

const DIFFICULT: JSONContent = { type: "doc", content: [
  p(t("Símbolos: & % $ # _ { } ~ ^ \\ < > \" α β Σ ≤ → Ñandú")),
  p(t("negrita ", { type: "bold" }), t("cursiva ", { type: "italic" }), t("tachado ", { type: "strike" }),
    t("subrayado ", { type: "underline" }), t("a_b ", { type: "code" }), t("marcado ", { type: "highlight" }),
    t("enlace", { type: "link", attrs: { href: "https://example.org/a%20b?x=1&y=2#z" } })),
  { type: "heading", attrs: { level: 2 }, content: [t("Apartado interno")] },
  { type: "bulletList", content: [item(p(t("uno")), { type: "orderedList", attrs: { start: 1 }, content: [item(p(t("anidado")))] }), item(p(t("[dos]")))] },
  { type: "blockquote", content: [p(t("Una cita textual."))] },
  { type: "table", content: [
    { type: "tableRow", content: [cell("tableHeader", "Variable"), cell("tableHeader", "Coeficiente")] },
    { type: "tableRow", content: [cell("tableCell", "Nota que ocupa dos columnas", 2)] },
  ] },
  { type: "image", attrs: { src: PNG, alt: "Cuadro de prueba" } },
  p(t("En línea "), { type: "inlineMath", attrs: { latex: "\\mathbb{E}[u \\mid x] = 0" } }),
  { type: "blockMath", attrs: { latex: "\\hat{\\beta} = (X'X)^{-1}X'y" } },
  { type: "blockMath", attrs: { latex: "\\begin{aligned} y_i &= \\beta_0 + u_i \\\\ \\sum_{i=1}^{n} u_i &= 0 \\end{aligned}" } },
  { type: "codeBlock", attrs: { language: "python" }, content: [t(code)] },
  { type: "codeOutput", attrs: { run: { hash: fingerprint(code), stdout: "α ≤ β\u001b[0m\n", value: "", error: "", figures: [PNG], table: { columns: ["", "x_1"], rows: [["0", "1.5"]] } } } },
] };

let book: Book;
beforeAll(async () => {
  const { project, nodes, references } = demoProject();
  nodes.push(makeNode(project.id, "chapter", "Pruebas & símbolos_difíciles", 99, { content: DIFFICULT }));
  const citations = manuscriptCitations(nodes);
  const assets = { style: readFileSync("public/csl/apa.csl", "utf8"), locale: readFileSync("public/csl/locales-es-ES.xml", "utf8") };
  const out = await format(assets, "es", new Map(references.map((r) => [r.id, r.csl])), citations);
  book = buildBook(project, nodes, new Map(citations.map((c, i) => [c.cid, out.labels[i]!])), out.bibliography);
});

const run = (command: string, args: string[]) => execFileSync(command, args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 32e6 });
const pdfText = (file: string) => run("pdftotext", [file, "-"]).replace(/\s+/g, " ");

describe("cada formato abre en su herramienta", () => {
  it("el libro de prueba no tiene avisos", () => expect(book.warnings).toEqual([]));

  it("LaTeX compila con XeLaTeX", () => {
    const { data, warnings } = toLatex(book, { page: "6x9", fontSize: 11 });
    expect(warnings).toEqual([]);
    for (const [name, bytes] of Object.entries(unzipSync(data))) {
      mkdirSync(dirname(join(dir, "tex", name)), { recursive: true });
      writeFileSync(join(dir, "tex", name), bytes);
    }
    const tex = (args: string[]) => execFileSync("xelatex", args, { cwd: join(dir, "tex"), stdio: "pipe" });
    for (let i = 0; i < 2; i++) tex(["-interaction=nonstopmode", "-halt-on-error", "-no-shell-escape", "main.tex"]);
    const log = readFileSync(join(dir, "tex", "main.log"), "utf8");
    expect(log).not.toContain("Missing character");
    const text = pdfText("tex/main.pdf");
    for (const expected of ["Econometría Aplicada", "Ñandú", "Apartado interno", "Wooldridge", "Coeficiente"]) expect(text).toContain(expected);
  }, 180_000);

  it("EPUB pasa EPUBCheck sin errores ni advertencias", () => {
    const { data, warnings } = toEpub(book);
    expect(warnings).toEqual([]);
    writeFileSync(join(dir, "libro.epub"), data);
    const jar = process.env.EPUBCHECK_JAR;
    expect(jar, "define EPUBCHECK_JAR").toBeTruthy();
    expect(() => run("java", ["-jar", jar!, "--failonwarnings", "libro.epub"])).not.toThrow();
  }, 120_000);

  it("Word abre en LibreOffice con su contenido y ecuaciones", async () => {
    const { data, warnings } = await toDocx(book, { page: "a4", fontSize: 12 });
    expect(warnings).toEqual([]);
    writeFileSync(join(dir, "libro.docx"), data);
    const xml = new TextDecoder().decode(unzipSync(data)["word/document.xml"]!);
    expect(xml).toContain("<m:oMath");
    run("soffice", ["--headless", "--convert-to", "pdf", "libro.docx"]);
    const text = pdfText("libro.pdf");
    for (const expected of ["Econometría Aplicada", "Ñandú", "Apartado interno", "Wooldridge", "Coeficiente", "α ≤ β"]) expect(text).toContain(expected);
    // Las ecuaciones se ven (necesita libreoffice-math) y sin símbolos rotos.
    expect(text).toContain("∑");
    for (const broken of ["∨", "∧", "y ¿", "u¿"]) expect(text).not.toContain(broken);
  }, 120_000);

  it("el documento de impresión produce un PDF", async () => {
    const { html, warnings } = printDocument(book, { page: "a4", fontSize: 11 });
    expect(warnings).toEqual([]);
    const browser = await chromium.launch();
    const page = await browser.newPage();
    await page.setContent(html);
    writeFileSync(join(dir, "impreso.pdf"), await page.pdf({ preferCSSPageSize: true }));
    await browser.close();
    const text = pdfText("impreso.pdf");
    for (const expected of ["Econometría Aplicada", "Contenido", "Ñandú", "Wooldridge", "(1)"]) expect(text).toContain(expected);
    console.log("Archivos en", dir);
  }, 120_000);
});
