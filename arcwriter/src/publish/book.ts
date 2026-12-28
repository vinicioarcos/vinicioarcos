import type { JSONContent } from "@tiptap/core";
import { ACADEMIC_BLOCKS, type AcademicVariant } from "@/components/editor/academic-block";
import { compiled } from "@/domain/tree";
import type { DocNode, Project } from "@/domain/types";
import { fingerprint } from "@/python/result";

export interface Run { text: string; i?: boolean; b?: boolean; sup?: boolean; sub?: boolean; caps?: boolean }
export interface Section {
  id: string;
  title: string;
  /** -1 es una parte; 0, un capítulo o equivalente; mayor, sus apartados. */
  level: number;
  showTitle: boolean;
  content: JSONContent[];
}
export interface Book {
  id: string;
  title: string;
  subtitle: string;
  authors: string[];
  language: string;
  publisher: string;
  isbn: string;
  license: string;
  modified: string;
  sections: Section[];
  bibliography: Run[][];
  warnings: string[];
}
export interface Layout { page: "a4" | "letter" | "6x9"; fontSize: 11 | 12 }
export const PAGES = {
  a4: { label: "A4", width: 210, height: 297, margin: 25 },
  letter: { label: "Carta", width: 216, height: 279, margin: 25 },
  "6x9": { label: "Libro 6×9 pulgadas", width: 152, height: 229, margin: 18 },
} as const;

export const IMAGE = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/;
/** Caracteres que ningún XML admite; la salida de un programa puede traerlos. */
export const clean = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "");
export const SAFE_LINK = /^(https?:|mailto:)/i;

const cleanDeep = (value: unknown): unknown =>
  typeof value === "string" ? clean(value)
    : Array.isArray(value) ? value.map(cleanDeep)
      : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cleanDeep(v)]))
        : value;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) =>
  e[0] === "#" ? String.fromCodePoint(e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? all);

/** Convierte la entrada HTML del procesador de citas en texto con formato. */
export function parseRuns(html: string): Run[] {
  const runs: Run[] = [];
  const stack: Omit<Run, "text">[] = [{}];
  for (const [token] of html.trim().matchAll(/<[^>]*>|[^<]+/g)) {
    if (token[0] !== "<") {
      const text = decode(token).replace(/\s+/g, " ");
      if (text.trim() || (runs.length && !runs.at(-1)!.text.endsWith(" "))) runs.push({ ...stack.at(-1), text: clean(text) });
    } else if (token[1] === "/") {
      if (stack.length > 1) stack.pop();
    } else if (!token.endsWith("/>")) {
      const name = /^<(\w+)/.exec(token)?.[1]?.toLowerCase();
      const style = { ...stack.at(-1) };
      if (name === "i" || name === "em" || /font-style:\s*italic/.test(token)) style.i = true;
      if (name === "b" || name === "strong") style.b = true;
      if (name === "sup") style.sup = true;
      if (name === "sub") style.sub = true;
      if (/small-caps/.test(token)) style.caps = true;
      stack.push(style);
    }
  }
  if (runs.length) runs.at(-1)!.text = runs.at(-1)!.text.trimEnd();
  return runs;
}

const UNNUMBERED_TITLES = new Set(["cover", "dedication"]);

/** Muchos textos empiezan repitiendo su título como encabezado: no se imprime dos veces. */
function withoutRepeatedTitle(node: DocNode): JSONContent[] {
  const content = node.content.content ?? [];
  const first = content[0];
  const text = first?.type === "heading" ? (first.content ?? []).map((c) => c.text ?? "").join("") : null;
  return text?.trim() === node.title.trim() ? content.slice(1) : content;
}

/** Reúne el manuscrito y deja resueltos citas, numeraciones y avisos para todos los formatos. */
export function buildBook(
  project: Project, nodes: DocNode[], labels: Map<string, string>, bibliography: string[],
): Book {
  const warnings = new Set<string>();
  const counters = new Map<string, number>();
  const next = (key: string) => { counters.set(key, (counters.get(key) ?? 0) + 1); return counters.get(key)!; };
  let hasBibliography = false;
  let cites = false;

  const walk = (list: JSONContent[], where: string): JSONContent[] => list.flatMap((node, index): JSONContent[] => {
    const attrs = { ...node.attrs };
    if (node.type === "citation") {
      cites = true;
      const label = labels.get(String(attrs.cid));
      if (!label || label.includes("[referencia no disponible]")) warnings.add(`Hay una cita sin referencia en «${where}».`);
      return [{ type: "text", text: clean(label || "[cita]"), marks: node.marks }];
    }
    if (node.type === "bibliography") hasBibliography = true;
    if (node.type === "blockMath") attrs.number = next("equation");
    if (node.type === "academicBlock") {
      const variant = attrs.variant as AcademicVariant;
      attrs.label = `${ACADEMIC_BLOCKS[variant] ?? "Nota"} ${["definicion", "teorema", "hipotesis", "ejemplo", "ejercicio"].includes(variant) ? next(variant) : ""}`.trim();
    }
    if (node.type === "image" && !IMAGE.test(String(attrs.src))) {
      warnings.add(`Una imagen de «${where}» no está incrustada en PNG o JPEG y se omitió.`);
      return [{ type: "paragraph", content: [{ type: "text", text: `[Imagen omitida: ${clean(String(attrs.alt || "sin descripción"))}]` }] }];
    }
    if (node.type === "codeOutput") {
      const run = attrs.run as { hash?: string; error?: string } | null;
      const code = list[index - 1];
      if (run) attrs.run = cleanDeep(run);
      if (!run || run.error) {
        warnings.add(`Se omitió un resultado con error en «${where}».`);
        return [];
      }
      if (code?.type !== "codeBlock" || fingerprint((code.content ?? []).map((c) => c.text ?? "").join("")) !== run.hash) {
        warnings.add(`En «${where}» hay un resultado que no corresponde al código actual: vuelve a ejecutarlo.`);
      }
    }
    return [{
      ...node,
      ...(node.attrs ? { attrs } : {}),
      ...(node.text ? { text: clean(node.text) } : {}),
      ...(node.content ? { content: walk(node.content, where) } : {}),
    }];
  });

  const parts: number[] = [];
  const sections = compiled(nodes).map(({ node, depth }): Section => {
    while (parts.length && parts.at(-1)! >= depth) parts.pop();
    let level = depth - parts.length;
    if (node.kind === "part") { level = -1; parts.push(depth); }
    return {
      id: node.id,
      title: clean(node.title),
      level,
      showTitle: !UNNUMBERED_TITLES.has(node.kind),
      content: walk(withoutRepeatedTitle(node), node.title),
    };
  });
  const entries = bibliography.map(parseRuns);
  if (cites && !hasBibliography) {
    sections.push({ id: "bibliografia", title: "Referencias", level: 0, showTitle: true, content: [{ type: "bibliography" }] });
  }
  return {
    id: project.id,
    title: clean(project.title),
    subtitle: clean(project.meta.subtitle),
    authors: project.meta.authors.map((a) => clean(a.name)).filter(Boolean),
    language: project.meta.language || "es",
    publisher: clean(project.meta.publisher),
    isbn: clean(project.meta.isbn),
    license: clean(project.meta.license),
    modified: project.updatedAt,
    sections,
    bibliography: entries,
    warnings: [...warnings],
  };
}

/** Ancho y alto de un PNG o JPEG, leídos de su cabecera. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes[0] === 0x89 && bytes.length > 24) return { width: view.getUint32(16), height: view.getUint32(20) };
  for (let i = 2; i + 9 < bytes.length;) {
    const marker = bytes[i + 1]!;
    if (bytes[i] !== 0xff) break;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: view.getUint16(i + 5), width: view.getUint16(i + 7) };
    }
    i += 2 + view.getUint16(i + 2);
  }
  return { width: 480, height: 320 };
}

export const base64Bytes = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
