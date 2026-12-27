/** Consulta el servicio real. Activar con CROSSREF_LIVE=1. */
import { describe, expect, it } from "vitest";
import { lookupDoi, searchWorks } from "@/citation/crossref";
import { isUsableCsl } from "@/domain/references";

describe.skipIf(!process.env.CROSSREF_LIVE)("Crossref real", () => {
  it("resuelve un DOI conocido", async () => {
    const item = await lookupDoi("https://doi.org/10.1038/nature14539");
    expect(item).toMatchObject({ type: "article-journal", title: "Deep learning", "container-title": "Nature" });
    expect(item.author?.[0]?.family).toBe("LeCun");
    expect(item.issued?.["date-parts"]?.[0]?.[0]).toBe(2015);
  });
  it("busca por texto y devuelve registros utilizables", async () => {
    const results = await searchWorks("Card Krueger minimum wages and employment New Jersey Pennsylvania");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every(isUsableCsl)).toBe(true);
  });
  it("explica que un DOI no existe", async () => {
    await expect(lookupDoi("10.5555/no-existe-arcwriter-000")).rejects.toThrow(/no tiene registro/);
  });
});
