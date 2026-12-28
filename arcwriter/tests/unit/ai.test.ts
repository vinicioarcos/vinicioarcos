import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { costOf } from "@/ai/agents";
import { requestSchema } from "@/ai/protocol";
import { chunk, fit, rank } from "@/ai/retrieve";
import { capture, replaceSelection } from "@/ai/selection";
import { createCitationStore } from "@/components/editor/citation";
import { baseExtensions } from "@/components/editor/extensions";

const schema = getSchema(baseExtensions(() => {}, { store: createCitationStore(), onClick: () => {} }));
const cite = { type: "citation", attrs: { cid: "c1", items: [{ id: "r1" }] } };
const p = (...content: object[]) => ({ type: "paragraph", content });
const t = (text: string) => ({ type: "text", text });

function select(doc: object[], from: string, to: string) {
  const node = schema.nodeFromJSON({ type: "doc", content: doc });
  const find = (needle: string, end: boolean) => {
    let found = -1;
    node.descendants((n, pos) => {
      const at = n.isText ? n.text!.indexOf(needle) : -1;
      if (at >= 0 && found < 0) found = pos + at + (end ? needle.length : 0);
    });
    return found;
  };
  const state = EditorState.create({ doc: node });
  return state.apply(state.tr.setSelection(TextSelection.create(node, find(from, false), find(to, true))));
}

describe("sustitución de la selección", () => {
  it("conserva la cita y no toca el resto del párrafo", () => {
    const state = select([p(t("Antes. el salario sube "), cite, t(" con la educación. Después."))], "el salario", "educación");
    const captured = capture(state)!;
    expect(captured.text).toBe("el salario sube ⟦1⟧ con la educación");
    const next = replaceSelection(state, captured, "La educación eleva el salario ⟦1⟧").doc.toJSON();
    expect(next.content).toEqual([expect.objectContaining({ content: [
      t("Antes. La educación eleva el salario "), expect.objectContaining({ type: "citation" }), t(". Después."),
    ] })]);
    expect(() => replaceSelection(state, captured, "sin la cita")).toThrow(/cita o ecuación/);
    expect(() => replaceSelection(state, captured, "⟦1⟧ dos ⟦1⟧")).toThrow(/cita o ecuación/);
  });
  it("sustituye varios párrafos y rechaza si el texto cambió", () => {
    const state = select([p(t("uno dos")), p(t("tres cuatro"))], "dos", "tres");
    const captured = capture(state)!;
    expect(captured.replaceable).toBe(true);
    const next = replaceSelection(state, captured, "DOS\n\nTRES").doc;
    expect(next.content.content.map((n) => n.textContent)).toEqual(["uno DOS", "TRES cuatro"]);
    const changed = state.apply(state.tr.insertText("X", captured.from + 1));
    expect(() => replaceSelection(changed, captured, "a\n\nb")).toThrow(/cambió/);
  });
  it("no ofrece sustituir a través de un título", () => {
    const state = select([{ type: "heading", attrs: { level: 2 }, content: [t("Título")] }, p(t("cuerpo"))], "tulo", "cue");
    expect(capture(state)!.replaceable).toBe(false);
  });
});

describe("contexto y coste", () => {
  it("fragmenta, ordena por relevancia y respeta el presupuesto", () => {
    const parts = chunk("n", "Doc", `${"a".repeat(1000)}\n${"b".repeat(1000)}`);
    expect(parts.map((f) => f.title)).toEqual(["Doc (1)", "Doc (2)"]);
    const all = [...chunk("1", "Precios", "La inflación de precios"), ...chunk("2", "Salarios", "Educación y salarios de los trabajadores")];
    expect(rank(all, "salario y educacion")[0]!.title).toBe("Salarios");
    expect(fit(all, 30)).toHaveLength(1);
  });
  it("estima el coste y limita la petición", () => {
    expect(costOf("claude-opus-5-6", 1_000_000, 100_000)).toBeCloseTo(6);
    expect(costOf("modelo-desconocido", 1_000_000, 0)).toBe(10);
    const big = Array.from({ length: 11 }, () => ({ title: "x", text: "a".repeat(20_000) }));
    expect(requestSchema.safeParse({ agent: "escritor", model: "claude-opus-5-6", instruction: "x", sources: big }).success).toBe(false);
    expect(requestSchema.safeParse({ agent: "escritor", model: "otro-modelo", instruction: "x" }).success).toBe(false);
  });
});
