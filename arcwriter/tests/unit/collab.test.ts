import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { applyContent, openSession, type Outbox, type Transport } from "@/collab/session";
import { FIELD } from "@/collab/session";

const doc = (...texts: string[]): JSONContent => ({ type: "doc", content: texts.map((t) => ({ type: "paragraph", content: [{ type: "text", text: t }] })) });
const text = (c: JSONContent) => (c.content ?? []).map((p) => (p.content ?? []).map((t) => t.text).join("")).join("|");

function server() {
  const rows: { id: number; data: string; seed: boolean }[] = [];
  let offline = false;
  const transport: Transport = {
    pull: async (after) => rows.filter((r) => r.id > after),
    push: async (data, seed) => {
      if (offline) throw new Error("sin red");
      if (seed && rows.some((r) => r.seed)) return "duplicate";
      rows.push({ id: rows.length + 1, data, seed });
      return "ok";
    },
    subscribe: () => () => {},
  };
  return { transport, rows, setOffline: (v: boolean) => (offline = v) };
}
const memory = (): Outbox => { let list: string[] = []; return { read: () => list, write: (l) => (list = l) }; };
const paragraph = (s: { doc: Y.Doc }, i: number) => (s.doc.getXmlFragment(FIELD).get(i) as Y.XmlElement).get(0) as Y.XmlText;

describe("edición simultánea", () => {
  it("siembra una sola vez aunque dos abran a la vez", async () => {
    const s = server();
    const [a, b] = await Promise.all([openSession(s.transport, doc("Hola"), memory()), openSession(s.transport, doc("Hola"), memory())]);
    expect(s.rows).toHaveLength(1);
    expect([text(a.content()), text(b.content())]).toEqual(["Hola", "Hola"]);
  });

  it("combina cambios simultáneos sin perder ninguno", async () => {
    const s = server();
    const a = await openSession(s.transport, doc("uno", "dos"), memory());
    const b = await openSession(s.transport, doc("uno", "dos"), memory());
    paragraph(a, 0).insert(3, " de Ana");
    paragraph(b, 0).insert(0, "Beto: ");
    paragraph(b, 1).insert(3, " más");
    await a.flush(); await b.flush(); await a.pull(); await b.pull();
    expect(text(a.content())).toBe("Beto: uno de Ana|dos más");
    expect(b.content()).toEqual(a.content());
  });

  it("lo escrito sin red se conserva y se envía al volver, incluso tras cerrar", async () => {
    const s = server();
    const outbox = memory();
    const a = await openSession(s.transport, doc("base"), outbox);
    s.setOffline(true);
    paragraph(a, 0).insert(4, " sin red");
    await a.close();
    expect(outbox.read().length).toBeGreaterThan(0);
    s.setOffline(false);
    const again = await openSession(s.transport, doc("ignorado"), outbox);
    await again.flush();
    const other = await openSession(s.transport, doc("x"), memory());
    expect(text(other.content())).toBe("base sin red");
    expect(outbox.read()).toEqual([]);
  });

  it("restaurar un texto entra como un cambio más, no borra lo ajeno de otros párrafos", async () => {
    const s = server();
    const a = await openSession(s.transport, doc("uno", "dos"), memory());
    const b = await openSession(s.transport, doc("uno", "dos"), memory());
    paragraph(b, 0).insert(3, " de Beto");
    applyContent(a.doc, doc("uno", "dos restaurado"));
    await a.flush(); await b.flush(); await a.pull(); await b.pull();
    expect(text(a.content())).toBe("uno de Beto|dos restaurado");
    expect(b.content()).toEqual(a.content());
  });
});
