import "fake-indexeddb/auto";
import { getSchema } from "@tiptap/core";
import { describe, expect, it, vi } from "vitest";
import { baseExtensions } from "@/components/editor/extensions";
import { editorCommands, filterCommands } from "@/components/editor/commands";
import { createAutosaver, type Draft, type SaveState } from "@/data/autosave";
import { LocalDb, localRepository } from "@/data/local";
import { demoProject } from "@/demo/econometria";
import { dayKey, streak } from "@/domain/activity";
import { fromBackup, toBackup } from "@/domain/backup";
import { makeNode, makeProject, newId, starterNodes } from "@/domain/factory";
import { childrenOf, duplicate, flatten, move, restore, trash, trashRoots, type Patch } from "@/domain/tree";
import type { DocNode } from "@/domain/types";
import { countWords } from "@/domain/words";

const apply = (nodes: DocNode[], patches: Patch[]) =>
  nodes.map((n) => ({ ...n, ...patches.find((p) => p.id === n.id)?.patch }));
const titles = (nodes: DocNode[]) => flatten(nodes).map(({ node, depth }) => `${"-".repeat(depth)}${node.title}`);
const make = () => ["A", "B", "C"].map((t, i) => makeNode("p", "chapter", t, i + 1));
const text = (s: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: s }] }] });

describe("árbol del manuscrito", () => {
  it("reordena y anida", () => {
    let n = make();
    n = apply(n, move(n, n[2]!.id, n[0]!.id, "before"));
    expect(titles(n)).toEqual(["C", "A", "B"]);
    n = apply(n, move(n, n[1]!.id, n[0]!.id, "inside"));
    expect(titles(n)).toEqual(["C", "A", "-B"]);
  });
  it("rechaza anidar un elemento en su descendiente", () => {
    let n = make();
    n = apply(n, move(n, n[1]!.id, n[0]!.id, "inside"));
    expect(move(n, n[0]!.id, n[1]!.id, "inside")).toEqual([]);
    expect(move(n, n[0]!.id, n[0]!.id, "after")).toEqual([]);
  });
  it("renumera cuando no queda hueco entre posiciones", () => {
    let n = make();
    n[1]!.position = 1 + 1e-9;
    n = apply(n, move(n, n[2]!.id, n[1]!.id, "before"));
    expect(titles(n)).toEqual(["A", "C", "B"]);
    expect(childrenOf(n, null).map((x) => x.position)).toEqual([1, 2, 3]);
  });
  it("duplica con hijos e identificadores nuevos", () => {
    let n = make();
    n = apply(n, move(n, n[1]!.id, n[0]!.id, "inside"));
    const copy = duplicate(n, n[0]!.id, newId, new Date().toISOString());
    expect(titles([...n, ...copy])).toEqual(["A", "-B", "A (copia)", "-B", "C"]);
    expect(new Set([...n, ...copy].map((x) => x.id)).size).toBe(5);
  });
  it("la papelera restaura solo lo eliminado junto", () => {
    let n = make();
    n = apply(n, move(n, n[1]!.id, n[0]!.id, "inside"));
    n = apply(n, move(n, n[2]!.id, n[0]!.id, "inside"));
    n = apply(n, trash(n, n[2]!.id, "2026-01-01T00:00:00.000Z"));
    n = apply(n, trash(n, n[0]!.id, "2026-02-01T00:00:00.000Z"));
    expect(trashRoots(n).map((x) => x.title).sort()).toEqual(["A", "C"]);
    n = apply(n, restore(n, n[0]!.id));
    expect(titles(n)).toEqual(["A", "-B"]);
  });
  it("restaura en la raíz si el padre sigue eliminado", () => {
    let n = make();
    n = apply(n, move(n, n[1]!.id, n[0]!.id, "inside"));
    n = apply(n, trash(n, n[1]!.id, "2026-01-01T00:00:00.000Z"));
    n = apply(n, trash(n, n[0]!.id, "2026-02-01T00:00:00.000Z"));
    n = apply(n, restore(n, n[1]!.id));
    expect(titles(n)).toEqual(["C", "B"]);
  });
});

describe("conteo y actividad", () => {
  it("cuenta prosa en español sin código", () => {
    expect(countWords(text("¿Qué año? El coeficiente es 0,085."))).toBe(6);
    expect(countWords({ type: "doc", content: [{ type: "codeBlock", content: [{ type: "text", text: "a = 1" }] }] })).toBe(0);
  });
  it("calcula la racha", () => {
    const today = new Date(2026, 0, 3);
    const days = new Map([[dayKey(new Date(2026, 0, 1)), 5], [dayKey(new Date(2026, 0, 2)), 5]]);
    expect(streak(days, today)).toBe(2);
    expect(streak(days, new Date(2026, 0, 5))).toBe(0);
  });
});

describe("copias de seguridad", () => {
  it("ida y vuelta con identificadores nuevos", () => {
    const project = makeProject("P");
    const nodes = starterNodes(project.id);
    nodes[1]!.parentId = nodes[0]!.id;
    const back = fromBackup(toBackup(project, nodes));
    expect(back.project.id).not.toBe(project.id);
    expect(back.nodes[1]!.parentId).toBe(back.nodes[0]!.id);
    expect(back.nodes.every((n) => n.projectId === back.project.id)).toBe(true);
  });
  it("rechaza jerarquías circulares y formatos ajenos", () => {
    const project = makeProject("P");
    const nodes = starterNodes(project.id);
    nodes[0]!.parentId = nodes[1]!.id;
    nodes[1]!.parentId = nodes[0]!.id;
    expect(() => fromBackup(toBackup(project, nodes))).toThrow(/jerarquía/);
    expect(() => fromBackup('{"format":"otro"}')).toThrow();
  });
});

describe("autoguardado", () => {
  async function setup() {
    const repo = localRepository(new LocalDb(`test-${newId()}`));
    const project = makeProject("P");
    const nodes = starterNodes(project.id);
    await repo.createProject(project, nodes);
    const drafts = new Map<string, Draft>();
    const states: SaveState[] = [];
    const onConflict = vi.fn();
    const saver = createAutosaver({
      repo, node: nodes[0]!, delay: 5, onConflict, onSaved: () => {}, onState: (s) => states.push(s),
      drafts: { get: (id) => drafts.get(id) ?? null, set: (id, d) => void drafts.set(id, d), remove: (id) => void drafts.delete(id) },
    });
    const stored = async () => (await repo.listNodes(project.id)).find((n) => n.id === nodes[0]!.id)!;
    return { repo, saver, drafts, states, onConflict, stored, id: nodes[0]!.id };
  }
  it("guarda la última versión y borra el borrador", async () => {
    const s = await setup();
    s.saver.change(text("uno"));
    s.saver.change(text("uno dos"));
    await s.saver.flush();
    expect((await s.stored()).wordCount).toBe(2);
    expect(s.drafts.size).toBe(0);
    s.saver.change(text("uno dos tres"));
    await s.saver.flush();
    expect((await s.stored()).revision).toBe(3);
    expect(s.states.at(-1)).toBe("saved");
  });
  it("no pisa cambios ajenos y conserva el borrador", async () => {
    const s = await setup();
    await s.repo.saveContent(s.id, text("de otra pestaña"), 3, 1);
    s.saver.change(text("mío"));
    await s.saver.flush();
    expect(s.onConflict).toHaveBeenCalledOnce();
    expect((await s.stored()).content).toEqual(text("de otra pestaña"));
    expect(s.drafts.get(s.id)?.content).toEqual(text("mío"));
  });
});

describe("editor y demostración", () => {
  it("todo el libro de demostración es válido para el esquema del editor", () => {
    const schema = getSchema(baseExtensions());
    const { nodes } = demoProject();
    expect(nodes).toHaveLength(12);
    for (const node of nodes) expect(() => schema.nodeFromJSON(node.content).check()).not.toThrow();
  });
  it("filtra comandos ignorando tildes", () => {
    const commands = editorCommands({ math: () => {}, image: () => {}, cite: () => {} });
    expect(filterCommands(commands, "definicion").map((c) => c.title)).toContain("Definición");
  });
});
