import type { JSONContent } from "@tiptap/core";
import { newId } from "./factory";

export const MAX_FILE = 20 * 1024 * 1024;

/** Extensión → tipo MIME. El tipo se decide aquí, no se confía en el que declare el navegador. */
export const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  csv: "text/csv", txt: "text/plain", md: "text/markdown", bib: "text/plain", ris: "text/plain", json: "application/json",
  py: "text/x-python", r: "text/plain", jl: "text/plain", do: "text/plain", sql: "text/plain", tex: "text/plain",
  ipynb: "application/x-ipynb+json",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xls: "application/vnd.ms-excel",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export interface ResearchFile {
  id: string;
  projectId: string;
  name: string;
  /** "text/uri-list" para un enlace web, que no tiene archivo. */
  mime: string;
  size: number;
  url: string;
  referenceId: string | null;
  tags: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Rect { x: number; y: number; w: number; h: number }

export interface Annotation {
  id: string;
  projectId: string;
  fileId: string;
  page: number;
  kind: "highlight" | "note" | "bookmark";
  /** Fracciones del ancho y alto de la página: independientes del zoom. */
  rects: Rect[];
  quote: string;
  comment: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export const extension = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
export const isLink = (f: ResearchFile) => f.mime === "text/uri-list";
export const isText = (mime: string) => mime.startsWith("text/") && mime !== "text/uri-list" || mime.endsWith("json");
export const sizeLabel = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export function fileProblem(name: string, size: number, head: Uint8Array): string | null {
  const ext = extension(name);
  if (!FILE_TYPES[ext]) return `No se admite el tipo «.${ext}».`;
  if (size > MAX_FILE) return "El archivo supera los 20 MB.";
  if (size === 0) return "El archivo está vacío.";
  if (ext === "pdf" && !new TextDecoder("latin1").decode(head.subarray(0, 1024)).includes("%PDF-")) return "El archivo no es un PDF.";
  return null;
}

const base = (projectId: string) => {
  const now = new Date().toISOString();
  return { id: newId(), projectId, referenceId: null, tags: [], notes: "", createdAt: now, updatedAt: now, deletedAt: null };
};

export function makeFile(projectId: string, name: string, size: number): ResearchFile {
  return { ...base(projectId), name: name.slice(0, 200), mime: FILE_TYPES[extension(name)]!, size, url: "" };
}

export function makeLink(projectId: string, url: string, name: string): ResearchFile {
  if (!/^https?:\/\/\S+$/i.test(url)) throw new Error("El enlace debe empezar por http:// o https://.");
  return { ...base(projectId), name: (name.trim() || url).slice(0, 200), mime: "text/uri-list", size: 0, url };
}

export function makeAnnotation(
  projectId: string, fileId: string, page: number, kind: Annotation["kind"], extra: Partial<Annotation> = {},
): Annotation {
  const now = new Date().toISOString();
  return { id: newId(), projectId, fileId, page, kind, rects: [], quote: "", comment: "", createdAt: now, updatedAt: now, deletedAt: null, ...extra };
}

/** Convierte los rectángulos de una selección en fracciones de página y une los de una misma línea. */
export function normalizeRects(
  rects: { left: number; top: number; width: number; height: number }[],
  page: { left: number; top: number; width: number; height: number },
): Rect[] {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const out: Rect[] = [];
  for (const r of [...rects].sort((a, b) => a.top - b.top || a.left - b.left)) {
    const x = clamp((r.left - page.left) / page.width);
    const y = clamp((r.top - page.top) / page.height);
    const w = clamp((r.left + r.width - page.left) / page.width) - x;
    const h = clamp((r.top + r.height - page.top) / page.height) - y;
    if (w <= 0.001 || h <= 0.001) continue;
    const line = out.find((o) => Math.abs(o.y - y) < h / 2 && x <= o.x + o.w + 0.02 && x + w >= o.x - 0.02);
    if (line) {
      const right = Math.max(line.x + line.w, x + w);
      const bottom = Math.max(line.y + line.h, y + h);
      line.x = Math.min(line.x, x);
      line.y = Math.min(line.y, y);
      line.w = right - line.x;
      line.h = bottom - line.y;
    } else out.push({ x, y, w, h });
  }
  return out;
}

/** Une las líneas de una selección y deshace la división de palabras con guion al final de línea. */
export const cleanQuote = (text: string) => text.replace(/(\p{Ll})-\n(\p{Ll})/gu, "$1$2").replace(/\s+/g, " ").trim();

/** Minúsculas y sin tildes, conservando la longitud para poder recortar el texto original. */
export const foldSame = (s: string) =>
  Array.from({ length: s.length }, (_, i) => s[i]!.normalize("NFD")[0]!.toLowerCase()[0]!).join("");

export function searchPages(pages: string[], query: string, limit = 200): { page: number; excerpt: string }[] {
  const q = foldSame(query.trim());
  const out: { page: number; excerpt: string }[] = [];
  if (q.length < 2) return out;
  for (const [i, text] of pages.entries()) {
    const hay = foldSame(text);
    for (let at = hay.indexOf(q); at >= 0 && out.length < limit; at = hay.indexOf(q, at + q.length)) {
      out.push({ page: i + 1, excerpt: `…${text.slice(Math.max(0, at - 40), at + q.length + 50).replace(/\s+/g, " ")}…` });
    }
  }
  return out;
}

export function findDoi(text: string): string | null {
  const found = /10\.\d{4,9}\/[-._;()/:a-z0-9]+/i.exec(text)?.[0];
  return found ? found.replace(/[.,;:)]+$/, "") : null;
}

export function quoteBlock(quote: string, referenceId: string, page: string): JSONContent {
  return {
    type: "blockquote",
    content: [{
      type: "paragraph",
      content: [
        { type: "text", text: `«${quote}» ` },
        { type: "citation", attrs: { cid: newId(), items: [{ id: referenceId, ...(page ? { locator: page } : {}) }] } },
      ],
    }],
  };
}
