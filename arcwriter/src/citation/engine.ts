import type { Citation } from "@/domain/citations";
import type { CslItem } from "@/domain/types";

export const STYLES: Record<string, string> = {
  "APA 7": "apa", Chicago: "chicago", Harvard: "harvard", Vancouver: "vancouver", IEEE: "ieee", MLA: "mla",
};

export interface Formatted {
  /** Texto de cada cita, en el mismo orden de entrada. */
  labels: string[];
  /** Entradas de la bibliografía, en HTML generado por el procesador. Sanear antes de insertar. */
  bibliography: string[];
}

export interface CslAssets {
  style: string;
  locale: string;
}

export const localeFor = (language: string) => (language === "en" ? "en-US" : "es-ES");

/** citeproc-js (© Frank Bennett) aplica las reglas CSL; aquí no se formatea nada a mano. */
export async function format(
  assets: CslAssets, language: string, items: Map<string, CslItem>, citations: Citation[],
): Promise<Formatted> {
  const CSL = (await import("citeproc")).default;
  const engine = new CSL.Engine(
    { retrieveLocale: () => assets.locale, retrieveItem: (id: string) => items.get(id)! },
    assets.style, localeFor(language), true,
  );
  const known = citations.map((c) => c.items.filter((i) => items.has(i.id)));
  const input = known.flatMap((list, i) => list.length ? [{
    citationID: `c${i}`,
    citationItems: list.map(({ id, locator }) => (locator ? { id, locator, label: "page" } : { id })),
    properties: { noteIndex: 0 },
  }] : []);
  const out = new Map<string, string>(
    input.length ? engine.rebuildProcessorState(input, "text").map(([id, , text]) => [id, text]) : [],
  );
  engine.setOutputFormat("html");
  const bib = input.length ? engine.makeBibliography() : false;
  return {
    labels: citations.map((c, i) => {
      const missing = c.items.length - known[i]!.length;
      const text = out.get(`c${i}`) ?? "";
      return missing ? `${text}[referencia no disponible]` : text;
    }),
    bibliography: bib ? bib[1] : [],
  };
}

const cache = new Map<string, Promise<string>>();
const asset = (name: string) => {
  let hit = cache.get(name);
  if (!hit) {
    hit = fetch(`/csl/${name}`).then((r) => {
      if (!r.ok) throw new Error(`No se pudo cargar ${name}`);
      return r.text();
    });
    hit.catch(() => cache.delete(name));
    cache.set(name, hit);
  }
  return hit;
};

export async function loadAssets(styleName: string, language: string): Promise<CslAssets> {
  const [style, locale] = await Promise.all([
    asset(`${STYLES[styleName] ?? "apa"}.csl`), asset(`locales-${localeFor(language)}.xml`),
  ]);
  return { style, locale };
}
