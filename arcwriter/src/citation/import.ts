import { isUsableCsl } from "@/domain/references";
import type { CslItem, Reference } from "@/domain/types";

export type ImportFormat = Extract<Reference["source"], "bibtex" | "ris" | "csl-json">;

export function detectFormat(text: string): ImportFormat | null {
  const t = text.trimStart();
  if (t.startsWith("@")) return "bibtex";
  if (/^TY {2}- /m.test(t)) return "ris";
  if (t.startsWith("[") || t.startsWith("{")) return "csl-json";
  return null;
}

export async function parseReferences(text: string): Promise<{ format: ImportFormat; items: CslItem[] }> {
  const format = detectFormat(text);
  if (!format) throw new Error("No reconozco el formato. Pega BibTeX, RIS o CSL JSON.");
  let items: CslItem[];
  try {
    if (format === "csl-json") {
      const data: unknown = JSON.parse(text);
      items = (Array.isArray(data) ? data : [data]) as CslItem[];
    } else {
      const { Cite } = await import("@citation-js/core");
      await import("@citation-js/plugin-bibtex");
      await import("@citation-js/plugin-ris");
      items = new Cite(text, { forceType: format === "bibtex" ? "@biblatex/text" : "@ris/file" }).data as CslItem[];
    }
  } catch {
    throw new Error(`El texto parece ${format.toUpperCase()}, pero está mal formado.`);
  }
  if (!items.length || !items.every(isUsableCsl)) {
    throw new Error("Cada registro necesita tipo y título, y los autores deben ser una lista.");
  }
  return { format, items };
}

export async function toBibtex(items: CslItem[]): Promise<string> {
  const { Cite } = await import("@citation-js/core");
  await import("@citation-js/plugin-bibtex");
  return new Cite(structuredClone(items)).format("bibtex") as string;
}
