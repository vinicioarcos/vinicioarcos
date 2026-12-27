import "fake-indexeddb/auto";
import Dexie from "dexie";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromCrossref } from "@/citation/crossref";
import { format, localeFor, STYLES } from "@/citation/engine";
import { detectFormat, parseReferences, toBibtex } from "@/citation/import";
import { LocalDb, localRepository } from "@/data/local";
import { demoProject } from "@/demo/econometria";
import { fromBackup, toBackup } from "@/domain/backup";
import { comparableText, manuscriptCitations } from "@/domain/citations";
import { newId } from "@/domain/factory";
import { cleanDoi, dedupe, duplicateIds, isDoi, makeReference } from "@/domain/references";
import { timelineRange } from "@/domain/timeline";
import type { CslItem } from "@/domain/types";

const asset = (name: string) => readFileSync(new URL(`../../public/csl/${name}`, import.meta.url), "utf8");
const assets = (style: string, language = "es") => ({ style: asset(`${style}.csl`), locale: asset(`locales-${localeFor(language)}.xml`) });
const book: CslItem = { type: "book", title: "Introductory econometrics", publisher: "Cengage", issued: { "date-parts": [[2020]] }, author: [{ family: "Wooldridge", given: "Jeffrey M." }] };
const article: CslItem = { type: "article-journal", title: "Un estudio", "container-title": "Revista", volume: "3", page: "1-9", issued: { "date-parts": [[2019]] }, author: [{ family: "Álvarez", given: "Ana" }], DOI: "10.1234/abc" };
const items = new Map([["w", { ...book, id: "w" }], ["a", { ...article, id: "a" }]]);
const cite = (cid: string, ...list: { id: string; locator?: string }[]) => ({ cid, nodeId: "n", items: list });

describe("procesador CSL", () => {
  it("APA 7: cita con página y bibliografía ordenada", async () => {
    const out = await format(assets("apa"), "es", items, [cite("1", { id: "w", locator: "45" }), cite("2", { id: "a" })]);
    expect(out.labels[0]).toBe("(Wooldridge, 2020, p. 45)");
    expect(out.labels[1]).toBe("(Álvarez, 2019)");
    expect(out.bibliography).toHaveLength(2);
    expect(out.bibliography[0]).toContain("Álvarez");
    expect(out.bibliography[1]).toContain("<i>Introductory econometrics</i>");
  });
  it("IEEE numera por orden de aparición", async () => {
    const out = await format(assets("ieee"), "es", items, [cite("1", { id: "w" }), cite("2", { id: "a" }), cite("3", { id: "w" })]);
    expect(out.labels).toEqual(["[1]", "[2]", "[1]"]);
  });
  it.each(Object.entries(STYLES))("%s produce citas y bibliografía en ambos idiomas", async (_name, style) => {
    for (const language of ["es", "en"]) {
      const out = await format(assets(style, language), language, items, [cite("1", { id: "w" })]);
      expect(out.labels[0]).not.toBe("");
      expect(out.bibliography).toHaveLength(1);
    }
  });
  it("señala la referencia que falta y deja fuera lo no citado", async () => {
    const out = await format(assets("apa"), "es", items, [cite("1", { id: "borrada" }), cite("2", { id: "w" })]);
    expect(out.labels[0]).toContain("no disponible");
    expect(out.bibliography).toHaveLength(1);
  });
});

describe("importación y duplicados", () => {
  const bib = "@book{w, author={Wooldridge, Jeffrey M.}, title={Introductory econometrics}, year={2020}, publisher={Cengage}}";
  const ris = "TY  - JOUR\nAU  - Álvarez, Ana\nTI  - Un estudio\nPY  - 2019\nDO  - 10.1234/abc\nER  - \n";
  it("lee BibTeX, RIS y CSL JSON", async () => {
    expect((await parseReferences(bib)).items[0]).toMatchObject({ type: "book", title: "Introductory econometrics" });
    expect((await parseReferences(ris)).items[0]).toMatchObject({ type: "article-journal", DOI: "10.1234/abc" });
    expect((await parseReferences(JSON.stringify([book]))).format).toBe("csl-json");
    expect(await toBibtex([{ ...book, id: "w" }])).toContain("@book");
  });
  it("rechaza texto que no es bibliografía", async () => {
    expect(detectFormat("hola")).toBeNull();
    await expect(parseReferences("hola")).rejects.toThrow(/formato/);
    await expect(parseReferences("[{}]")).rejects.toThrow(/título/);
    await expect(parseReferences('[{"type":"book","title":"x","author":"Ana"}]')).rejects.toThrow(/lista/);
  });
  it("detecta repetidos por DOI o por título y año", () => {
    const a = makeReference("p", article, "manual");
    const again = makeReference("p", { ...article, title: "Otro título", DOI: "10.1234/ABC" }, "ris");
    const same = makeReference("p", { ...book, title: "Introductory Econometrics!" }, "bibtex");
    const result = dedupe([a, makeReference("p", book, "manual")], [again, same]);
    expect(result.repeated).toHaveLength(2);
    expect(duplicateIds([a, again]).size).toBe(2);
    expect(a.csl.id).toBe(a.id);
  });
  it("normaliza DOI", () => {
    expect(cleanDoi("https://doi.org/10.1234/x")).toBe("10.1234/x");
    expect(isDoi("doi: 10.1234/x")).toBe(true);
    expect(isDoi("econometría")).toBe(false);
  });
  it("convierte un registro con la forma de Crossref", () => {
    expect(fromCrossref({ type: "journal-article", title: ["Un <i>estudio</i>"], author: [{ family: "Álvarez", given: "Ana" }], "container-title": ["Revista"], issued: { "date-parts": [[2019]] }, DOI: "10.1234/abc", extra: "x" }))
      .toEqual({ type: "article-journal", title: "Un estudio", author: [{ family: "Álvarez", given: "Ana" }], "container-title": "Revista", issued: { "date-parts": [[2019]] }, DOI: "10.1234/abc" });
  });
});

describe("manuscrito, copias y versiones", () => {
  it("la demostración cita en orden de lectura solo obras de su biblioteca", () => {
    const { nodes, references } = demoProject();
    const cited = manuscriptCitations(nodes).flatMap((c) => c.items.map((i) => i.id));
    expect(cited).toHaveLength(6);
    expect(cited.every((id) => references.some((r) => r.id === id))).toBe(true);
  });
  it("al importar una copia las citas siguen apuntando a sus referencias", async () => {
    const { project, nodes, references } = demoProject();
    const version = { id: newId(), projectId: project.id, nodeId: nodes[0]!.id, content: nodes[0]!.content, wordCount: 1, label: "v", origin: "manual" as const, createdAt: new Date().toISOString() };
    const back = fromBackup(toBackup(project, nodes, references, [version]));
    const ids = manuscriptCitations(back.nodes).flatMap((c) => c.items.map((i) => i.id));
    expect(ids.every((id) => back.references.some((r) => r.id === id && r.csl.id === id))).toBe(true);
    expect(back.versions[0]!.nodeId).toBe(back.nodes[0]!.id);
    const repo = localRepository(new LocalDb(`test-${newId()}`));
    await repo.createProject(back.project, back.nodes);
    await repo.putReferences(back.references);
    await repo.addVersions(back.versions);
    expect(await repo.listReferences(back.project.id)).toHaveLength(5);
    expect(await repo.listVersions(back.nodes[0]!.id)).toHaveLength(1);
  });
  it("acepta copias de la versión 1", () => {
    const { project, nodes } = demoProject();
    const old = JSON.parse(toBackup(project, nodes)) as { version: number; references?: unknown; versions?: unknown; nodes: Record<string, unknown>[] };
    old.version = 1;
    delete old.references;
    delete old.versions;
    old.nodes.forEach((n) => { delete n.assignee; delete n.startDate; delete n.dueDate; });
    expect(fromBackup(JSON.stringify(old)).nodes[0]!.dueDate).toBe("");
  });
  it("el texto comparable incluye ecuaciones y código", () => {
    expect(comparableText({ type: "doc", content: [{ type: "blockMath", attrs: { latex: "x^2" } }, { type: "codeBlock", content: [{ type: "text", text: "a = 1" }] }] })).toBe("$$x^2$$\na = 1\n");
  });
  it("los datos locales de la fase 1 sobreviven a la actualización", async () => {
    const name = `test-${newId()}`;
    const old = new Dexie(name);
    old.version(1).stores({ projects: "id", nodes: "id, projectId", writing: "[projectId+day], projectId" });
    await old.table("nodes").add({ id: "n1", projectId: "p", title: "Antiguo" });
    old.close();
    expect(await localRepository(new LocalDb(name)).listNodes("p")).toMatchObject([{ title: "Antiguo", assignee: "", startDate: "", dueDate: "" }]);
  });
  it("calcula el rango del cronograma", () => {
    expect(timelineRange([{ startDate: "2026-03-01", dueDate: "2026-03-10" }, { startDate: "", dueDate: "2026-04-01" }])).toEqual({ from: "2026-03-01", to: "2026-04-01", days: 32 });
    expect(timelineRange([])).toBeNull();
  });
});
