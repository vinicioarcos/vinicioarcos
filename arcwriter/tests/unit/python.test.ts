import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { createCitationStore } from "@/components/editor/citation";
import { staleOutputs } from "@/components/editor/code-output";
import { baseExtensions } from "@/components/editor/extensions";
import { comparableText } from "@/domain/citations";
import { sandboxDocument } from "@/python/sandbox";
import { fingerprint } from "@/python/result";

const schema = getSchema(baseExtensions(() => {}, { store: createCitationStore(), onClick: () => {} }));
const code = (text: string) => ({ type: "codeBlock", attrs: { language: "python" }, content: [{ type: "text", text }] });
const output = (source: string) => ({ type: "codeOutput", attrs: { run: { hash: fingerprint(source) } } });

describe("resultados reproducibles", () => {
  it("marca como desactualizado el resultado de otro código o sin código encima", () => {
    const doc = (content: object[]) => schema.nodeFromJSON({ type: "doc", content });
    expect(staleOutputs(doc([code("print(1)"), output("print(1)")]))).toEqual([]);
    expect(staleOutputs(doc([code("print(2)"), output("print(1)")]))).toHaveLength(1);
    expect(staleOutputs(doc([output("print(1)")]))).toHaveLength(1);
  });
  it("el entorno aislado solo puede descargar el motor", () => {
    const html = sandboxDocument("http://localhost:3000/proyecto/1");
    expect(html).toContain("connect-src http://localhost:3000/pyodide/;");
    expect(html).toContain("default-src 'none'");
  });
  it("la comparación de versiones ve los cambios de resultado", () => {
    expect(comparableText({ type: "codeOutput", attrs: { run: { stdout: "0.08\n", figures: ["x"] } } })).toContain("0.08");
  });
});
