import { describe, expect, it } from "vitest";
import { fromZip, toBackup, toZip } from "@/domain/backup";
import { makeProject, starterNodes } from "@/domain/factory";
import {
  cleanQuote, fileProblem, findDoi, makeAnnotation, makeFile, makeLink, normalizeRects, quoteBlock, searchPages,
} from "@/domain/library";
import { makeReference } from "@/domain/references";

const bytes = (s: string) => new TextEncoder().encode(s);

describe("biblioteca", () => {
  it("valida tipo, tamaño y firma del PDF", () => {
    expect(fileProblem("a.exe", 10, bytes("x"))).toMatch(/No se admite/);
    expect(fileProblem("a.pdf", 21 * 1024 * 1024, bytes("%PDF-1.7"))).toMatch(/20 MB/);
    expect(fileProblem("a.pdf", 10, bytes("<html>"))).toMatch(/no es un PDF/);
    expect(fileProblem("A.PDF", 10, bytes("%PDF-1.7"))).toBeNull();
    expect(() => makeLink("p", "javascript:alert(1)", "")).toThrow();
  });
  it("normaliza rectángulos, une líneas y limpia la cita", () => {
    const page = { left: 100, top: 100, width: 200, height: 400 };
    expect(normalizeRects([
      { left: 120, top: 140, width: 40, height: 20 }, { left: 160, top: 141, width: 40, height: 20 },
      { left: 120, top: 180, width: 0, height: 20 },
    ], page)).toEqual([{ x: 0.1, y: 0.1, w: expect.closeTo(0.4), h: expect.closeTo(0.0525) }]);
    expect(cleanQuote("la econo-\nmetría\n aplicada ")).toBe("la econometría aplicada");
  });
  it("busca sin distinguir tildes y detecta un DOI", () => {
    expect(searchPages(["nada", "La Inflación subió"], "inflacion")).toEqual([{ page: 2, excerpt: "…La Inflación subió…" }]);
    expect(findDoi("Véase https://doi.org/10.1038/nature14539.")).toBe("10.1038/nature14539");
    expect(findDoi("sin identificador")).toBeNull();
  });
  it("la cita textual lleva referencia y página", () => {
    const node = quoteBlock("texto", "r1", "45").content![0]!.content![1]!;
    expect(node.attrs!.items).toEqual([{ id: "r1", locator: "45" }]);
  });
  it("la copia ZIP conserva archivos y anotaciones con identificadores nuevos", () => {
    const project = makeProject("Libro");
    const nodes = starterNodes(project.id);
    const ref = makeReference(project.id, { type: "book", title: "Obra" }, "manual");
    const data = bytes("%PDF-1.4 prueba");
    const file = { ...makeFile(project.id, "a.pdf", data.length), referenceId: ref.id };
    const note = makeAnnotation(project.id, file.id, 2, "note", { comment: "ojo" });
    const json = toBackup(project, nodes, [ref], [], { files: [file], annotations: [note] });
    const copy = fromZip(toZip(json, new Map([[file.id, data]])));
    const restored = copy.files[0]!;
    expect(restored.file.id).not.toBe(file.id);
    expect(restored.file.referenceId).toBe(copy.references[0]!.id);
    expect(restored.data).toEqual(data);
    expect(copy.annotations[0]).toMatchObject({ fileId: restored.file.id, comment: "ojo", page: 2 });
    expect(() => fromZip(toZip(json, new Map()))).toThrow(/Falta el archivo/);
    expect(() => fromZip(toZip(json, new Map([[file.id, bytes("<script>")]])))).toThrow(/no es válido/);
  });
});
