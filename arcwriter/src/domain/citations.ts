import type { JSONContent } from "@tiptap/core";
import { flatten } from "./tree";
import type { DocNode } from "./types";

export interface CiteItem {
  id: string;
  locator?: string;
}
export interface Citation {
  cid: string;
  nodeId: string;
  items: CiteItem[];
}

export function citationsIn(doc: JSONContent, nodeId: string): Citation[] {
  if (doc.type === "citation") {
    const items = (doc.attrs?.items ?? []) as CiteItem[];
    return items.length ? [{ cid: String(doc.attrs?.cid), nodeId, items }] : [];
  }
  return (doc.content ?? []).flatMap((c) => citationsIn(c, nodeId));
}

/** Todas las citas en orden de lectura: los estilos numéricos dependen de él. */
export function manuscriptCitations(nodes: DocNode[], live: Map<string, Citation[]> = new Map()): Citation[] {
  return flatten(nodes)
    .filter(({ node }) => node.includeInCompile)
    .flatMap(({ node }) => live.get(node.id) ?? citationsIn(node.content, node.id));
}

/** Texto para comparar versiones: incluye código, ecuaciones y citas, que el conteo ignora. */
export function comparableText(doc: JSONContent): string {
  switch (doc.type) {
    case "text": return doc.text ?? "";
    case "inlineMath": return `$${doc.attrs?.latex}$`;
    case "blockMath": return `$$${doc.attrs?.latex}$$\n`;
    case "image": return `[imagen: ${doc.attrs?.alt ?? "sin texto alternativo"}]\n`;
    case "citation": return `[cita: ${((doc.attrs?.items ?? []) as CiteItem[]).map((i) => i.id.slice(0, 8) + (i.locator ? ` p. ${i.locator}` : "")).join("; ")}]`;
    case "bibliography": return "[bibliografía]\n";
    case "hardBreak": return "\n";
    case "horizontalRule": return "---\n";
    case "codeOutput": {
      const run = (doc.attrs?.run ?? {}) as { stdout?: string; value?: string; error?: string; figures?: string[] };
      return `[resultado]\n${run.stdout ?? ""}${run.value ?? ""}${run.error ?? ""}\n[gráficos: ${run.figures?.length ?? 0}]\n`;
    }
  }
  const inner = (doc.content ?? []).map(comparableText).join("");
  return ["paragraph", "heading", "codeBlock", "tableCell", "tableHeader"].includes(doc.type ?? "") ? `${inner}\n` : inner;
}
