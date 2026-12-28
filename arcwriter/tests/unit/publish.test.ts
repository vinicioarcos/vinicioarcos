import { describe, expect, it } from "vitest";
import { manuscriptCitations } from "@/domain/citations";
import { makeNode, makeProject } from "@/domain/factory";
import { buildBook, parseRuns } from "@/publish/book";
import { toLatex, unsafeMath } from "@/publish/latex";

const project = makeProject("Libro");
const doc = (...content: object[]) => ({ content: { type: "doc", content: content as never[] } });
const math = (latex: string) => ({ type: "blockMath", attrs: { latex } });

describe("publicación", () => {
  it("excluir un elemento excluye su contenido y sus citas", () => {
    const parent = makeNode(project.id, "chapter", "Fuera", 1, { includeInCompile: false });
    const child = makeNode(project.id, "section", "Hija", 1, {
      parentId: parent.id,
      ...doc({ type: "paragraph", content: [{ type: "citation", attrs: { cid: "c", items: [{ id: "r" }] } }] }),
    });
    expect(buildBook(project, [parent, child], new Map(), []).sections).toEqual([]);
    expect(manuscriptCitations([parent, child])).toEqual([]);
  });
  it("no deja pasar órdenes de TeX que leen o escriben archivos", () => {
    for (const latex of ["\\input{/etc/passwd}", "\\immediate\\write18{ls}", "\\csname input\\endcsname", "^^5cinput"]) {
      const out = toLatex(buildBook(project, [makeNode(project.id, "chapter", "Uno", 1, doc(math(latex)))], new Map(), []), { page: "a4", fontSize: 11 });
      expect(out.source).not.toContain("\\begin{equation}");
      expect(out.warnings).toHaveLength(1);
    }
  });
  it("avisa de resultados desactualizados y citas sin referencia", () => {
    const node = makeNode(project.id, "chapter", "Uno", 1, doc(
      { type: "codeBlock", content: [{ type: "text", text: "print(2)" }] },
      { type: "codeOutput", attrs: { run: { hash: "00000000", stdout: "1" } } },
      { type: "paragraph", content: [{ type: "citation", attrs: { cid: "x", items: [{ id: "no" }] } }] },
    ));
    expect(buildBook(project, [node], new Map(), []).warnings).toHaveLength(2);
  });
  it("lee el formato de la bibliografía", () => {
    expect(parseRuns('<div class="csl-entry">Pérez &#38; Co. <i>Título</i>.</div>')).toEqual([
      { text: "Pérez & Co. " }, { text: "Título", i: true }, { text: "." },
    ]);
  });
});

describe("ecuaciones al exportar a LaTeX", () => {
  it("admite matemáticas y rechaza lo que lee archivos", () => {
    for (const ok of [String.raw`\hat{\beta} = (X^{\top}X)^{-1}X^{\top}y`, String.raw`\begin{aligned} y &= x \\ z &= 1 \end{aligned}`, String.raw`\left\{ a \mid b \right\}\, \text{si } n \to \infty`]) {
      expect(unsafeMath(ok), ok).toBe(false);
    }
    for (const bad of [String.raw`\InputIfFileExists{/etc/passwd}{}{}`, String.raw`\VerbatimInput{/etc/passwd}`, String.raw`\begin{filecontents}{x}\end{filecontents}`,
      String.raw`\\\input{x}`, String.raw`\makeatletter\@@input x`, String.raw`\csname input\endcsname`, "^^5cinput", String.raw`\begin {verbatim}x`]) {
      expect(unsafeMath(bad), bad).toBe(true);
    }
  });
});

