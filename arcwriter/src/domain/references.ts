import { newId } from "./factory";
import type { CslItem, Reference } from "./types";

export const CSL_TYPES: Record<string, string> = {
  "article-journal": "Artículo de revista", book: "Libro", chapter: "Capítulo de libro",
  "paper-conference": "Ponencia", report: "Informe", thesis: "Tesis", dataset: "Base de datos",
  webpage: "Página web", article: "Preprint o artículo",
};

const record = (v: unknown) => typeof v === "object" && v !== null && !Array.isArray(v);

/** Forma mínima que la interfaz y el procesador dan por supuesta en datos importados. */
export function isUsableCsl(item: unknown): item is CslItem {
  if (!record(item)) return false;
  const i = item as Record<string, unknown>;
  const people = (v: unknown) => v === undefined || (Array.isArray(v) && v.every((p) => record(p) &&
    ["family", "given", "literal"].every((k) => (p as Record<string, unknown>)[k] === undefined || typeof (p as Record<string, unknown>)[k] === "string")));
  const parts = record(i.issued) ? (i.issued as Record<string, unknown>)["date-parts"] : undefined;
  return typeof i.type === "string" && typeof i.title === "string" && people(i.author) && people(i.editor) &&
    (i.issued === undefined || record(i.issued)) && (parts === undefined || (Array.isArray(parts) && parts.every(Array.isArray))) &&
    (i.DOI === undefined || typeof i.DOI === "string");
}

export function makeReference(projectId: string, csl: CslItem, source: Reference["source"], tags: string[] = []): Reference {
  const now = new Date().toISOString();
  const id = newId();
  // _graph es metadato interno de citation-js; el id propio evita choques entre importaciones.
  const rest = { ...csl };
  delete rest._graph;
  return { id, projectId, csl: { ...rest, id }, tags, notes: "", source, createdAt: now, updatedAt: now, deletedAt: null };
}

export const yearOf = (csl: CslItem) => String(csl.issued?.["date-parts"]?.[0]?.[0] ?? "s. f.");

export function authorsShort(csl: CslItem): string {
  const names = (csl.author ?? []).map((a) => a.family ?? a.literal ?? "").filter(Boolean);
  if (!names.length) return "Sin autor";
  return names.length > 2 ? `${names[0]} et al.` : names.join(" y ");
}

export const describe = (csl: CslItem) => `${authorsShort(csl)} (${yearOf(csl)}). ${csl.title ?? "Sin título"}`;

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export function cleanDoi(value: string): string {
  return value.trim().replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, "");
}
export const isDoi = (value: string) => /^10\.\d{4,9}\/\S+$/.test(cleanDoi(value));

/** Claves con las que dos registros se consideran el mismo trabajo. */
export function duplicateKeys(csl: CslItem): string[] {
  const keys: string[] = [];
  if (csl.DOI) keys.push(`doi:${cleanDoi(csl.DOI).toLowerCase()}`);
  if (csl.title) keys.push(`t:${fold(csl.title)}|${yearOf(csl)}|${csl.type}`);
  return keys;
}

/** Separa lo nuevo de lo que ya existe (o se repite dentro de la misma importación). */
export function dedupe(existing: Reference[], incoming: Reference[]): { fresh: Reference[]; repeated: Reference[] } {
  const seen = new Set(existing.filter((r) => !r.deletedAt).flatMap((r) => duplicateKeys(r.csl)));
  const fresh: Reference[] = [];
  const repeated: Reference[] = [];
  for (const ref of incoming) {
    const keys = duplicateKeys(ref.csl);
    if (keys.some((k) => seen.has(k))) repeated.push(ref);
    else { fresh.push(ref); keys.forEach((k) => seen.add(k)); }
  }
  return { fresh, repeated };
}

/** Grupos de duplicados ya presentes en la biblioteca. */
export function duplicateIds(refs: Reference[]): Set<string> {
  const first = new Map<string, string>();
  const out = new Set<string>();
  for (const ref of refs.filter((r) => !r.deletedAt)) {
    for (const key of duplicateKeys(ref.csl)) {
      const other = first.get(key);
      if (other && other !== ref.id) { out.add(ref.id); out.add(other); }
      else first.set(key, ref.id);
    }
  }
  return out;
}
