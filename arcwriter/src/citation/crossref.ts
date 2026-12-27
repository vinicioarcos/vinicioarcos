import { cleanDoi, isDoi } from "@/domain/references";
import type { CslItem } from "@/domain/types";

const API = "https://api.crossref.org/works";

const TYPES: Record<string, string> = {
  "journal-article": "article-journal", "book-chapter": "chapter", "proceedings-article": "paper-conference",
  book: "book", monograph: "book", "edited-book": "book", "reference-book": "book", report: "report",
  dissertation: "thesis", "posted-content": "article", dataset: "dataset",
};

const first = (v: unknown): string | undefined => {
  const x = Array.isArray(v) ? v[0] : v;
  return typeof x === "string" && x ? x : undefined;
};
/** Crossref devuelve algunos textos con marcas HTML o JATS. */
const clean = (v: unknown) => first(v)?.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** Copia solo campos conocidos: la respuesta externa es un dato, no se guarda entera. */
export function fromCrossref(work: Record<string, unknown>): CslItem {
  const item: CslItem = {
    type: TYPES[String(work.type)] ?? String(work.type ?? "article-journal"),
    title: clean(work.title) ?? "Sin título",
  };
  const people = (v: unknown) => Array.isArray(v)
    ? v.map((a: { family?: string; given?: string; name?: string; literal?: string }) =>
        a.family ? { family: a.family, ...(a.given ? { given: a.given } : {}) } : { literal: a.name ?? a.literal ?? "" })
    : undefined;
  if (people(work.author)?.length) item.author = people(work.author);
  if (people(work.editor)?.length) item.editor = people(work.editor);
  const issued = work.issued as CslItem["issued"];
  if (issued?.["date-parts"]?.[0]?.[0]) item.issued = issued;
  for (const key of ["container-title", "publisher", "volume", "issue", "page", "DOI", "URL", "ISBN"]) {
    const value = clean(work[key]);
    if (value) item[key] = value;
  }
  return item;
}

async function get(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  } catch {
    throw new Error("No se pudo conectar con Crossref.");
  }
  if (response.status === 404) throw new Error("Crossref no tiene registro de ese DOI.");
  if (response.status === 429) throw new Error("Crossref pide esperar antes de otra consulta.");
  if (!response.ok) throw new Error(`Crossref respondió con un error (${response.status}).`);
  return response.json();
}

export async function lookupDoi(value: string): Promise<CslItem> {
  if (!isDoi(value)) throw new Error("Un DOI empieza por 10. y lleva una barra.");
  const data = (await get(`${API}/${encodeURIComponent(cleanDoi(value))}`)) as { message: Record<string, unknown> };
  return fromCrossref(data.message);
}

export async function searchWorks(query: string): Promise<CslItem[]> {
  const data = (await get(`${API}?rows=8&query.bibliographic=${encodeURIComponent(query)}`)) as {
    message: { items: Record<string, unknown>[] };
  };
  return data.message.items.map(fromCrossref);
}
