import type { JSONContent } from "@tiptap/core";
import { format, loadAssets } from "@/citation/engine";
import { download, slug } from "@/components/download";
import { manuscriptCitations } from "@/domain/citations";
import type { DocNode, Project, Reference } from "@/domain/types";
import { buildBook, type Book, type Layout } from "./book";

export const FORMATS = {
  pdf: "PDF (imprimir)",
  docx: "Word (.docx)",
  epub: "EPUB",
  latex: "LaTeX (.zip)",
} as const;
export type Format = keyof typeof FORMATS;

/** Word y LaTeX no admiten WebP ni GIF: se convierten a PNG (de un GIF, el primer cuadro). */
async function toPng(src: string): Promise<string> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  return canvas.toDataURL("image/png");
}

async function portable(node: JSONContent): Promise<JSONContent> {
  if (node.type === "image" && /^data:image\/(webp|gif);/.test(String(node.attrs?.src))) {
    return { ...node, attrs: { ...node.attrs, src: await toPng(String(node.attrs!.src)) } };
  }
  return node.content ? { ...node, content: await Promise.all(node.content.map(portable)) } : node;
}

async function assemble(project: Project, nodes: DocNode[], references: Reference[]): Promise<Book> {
  const citations = manuscriptCitations(nodes);
  const items = new Map(references.filter((r) => !r.deletedAt).map((r) => [r.id, r.csl]));
  const out = await format(await loadAssets(project.meta.citationStyle, project.meta.language), project.meta.language, items, citations);
  const ready = await Promise.all(nodes.map(async (n) => ({ ...n, content: await portable(n.content) })));
  return buildBook(project, ready, new Map(citations.map((c, i) => [c.cid, out.labels[i]!])), out.bibliography);
}

let frame: HTMLIFrameElement | null = null;
async function print(html: string) {
  frame?.remove();
  frame = document.createElement("iframe");
  frame.title = "Vista de impresión";
  // Sin allow-scripts: el documento solo se muestra y se imprime.
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  Object.assign(frame.style, { position: "fixed", width: "0", height: "0", border: "0" });
  const loaded = new Promise((resolve) => { frame!.onload = resolve; });
  frame.srcdoc = html;
  document.body.append(frame);
  await loaded;
  await Promise.all([...frame.contentDocument!.images].map((i) => i.decode().catch(() => undefined)));
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
}

/** Genera y entrega el archivo; devuelve los avisos que el autor debe revisar. */
export async function publish(
  target: Format, layout: Layout, project: Project, nodes: DocNode[], references: Reference[],
): Promise<string[]> {
  const book = await assemble(project, nodes, references);
  const name = slug(project.title);
  const save = (data: Uint8Array, ext: string, type: string) => download(`${name}.${ext}`, data as Uint8Array<ArrayBuffer>, type);
  if (target === "pdf") {
    const { printDocument } = await import("./html");
    const out = printDocument(book, layout);
    await print(out.html);
    return out.warnings;
  }
  if (target === "epub") {
    const out = (await import("./epub")).toEpub(book);
    save(out.data, "epub", "application/epub+zip");
    return out.warnings;
  }
  if (target === "latex") {
    const out = (await import("./latex")).toLatex(book, layout);
    save(out.data, "latex.zip", "application/zip");
    return out.warnings;
  }
  const out = await (await import("./docx")).toDocx(book, layout);
  save(out.data, "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  return out.warnings;
}
