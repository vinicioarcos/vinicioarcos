"use client";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useState } from "react";
import { lookupDoi } from "@/citation/crossref";
import { findDoi } from "@/domain/library";
import { describe } from "@/domain/references";
import type { CslItem, Reference } from "@/domain/types";
import { Button, Dialog, Field } from "../ui";
import { pageText } from "./pdf";

/** Propone los datos bibliográficos de un PDF. La persona decide qué se guarda. */
export function Identify({ doc, fileName, onClose, onAdd }: {
  doc: PDFDocumentProxy; fileName: string; onClose(): void; onAdd(csl: CslItem, source: Reference["source"]): Promise<void>;
}) {
  const [doi, setDoi] = useState("");
  const [title, setTitle] = useState(fileName.replace(/\.pdf$/i, ""));
  const [author, setAuthor] = useState("");
  const [found, setFound] = useState<CslItem | null>(null);
  const [status, setStatus] = useState("Leyendo el PDF…");

  useEffect(() => {
    void (async () => {
      const meta = (await doc.getMetadata().catch(() => null))?.info as { Title?: string; Author?: string; Subject?: string } | undefined;
      const text = await Promise.all([1, 2].filter((n) => n <= doc.numPages).map((n) => pageText(doc, n)));
      const value = findDoi(`${meta?.Subject ?? ""}\n${text.join("\n")}`);
      setDoi(value ?? "");
      if (meta?.Title) setTitle(meta.Title);
      setAuthor(meta?.Author ?? "");
      setStatus(value ? "Encontré un DOI en las primeras páginas. Comprueba que sea el de esta obra y no el de una citada." : "No encontré un DOI. Revisa el título y el autor.");
    })().catch(() => setStatus("No se pudo leer el PDF."));
  }, [doc]);

  const run = (task: () => Promise<void>) => void task().catch((e: Error) => setStatus(e.message));

  return (
    <Dialog open onClose={onClose} title="Crear referencia desde el PDF">
      <div className="grid gap-3">
        <p role="status">{status}</p>
        <div className="flex items-end gap-2">
          <Field label="DOI"><input className="input !w-72" value={doi} onChange={(e) => { setDoi(e.target.value); setFound(null); }} /></Field>
          <Button variant="outline" disabled={!doi.trim()} onClick={() => run(async () => setFound(await lookupDoi(doi)))}>Consultar en Crossref</Button>
        </div>
        {found ? (
          <>
            <p className="font-serif">{describe(found)}</p>
            <Button variant="primary" onClick={() => run(() => onAdd(found, "crossref"))}>Añadir y vincular</Button>
          </>
        ) : (
          <form className="grid gap-3" onSubmit={(e) => {
            e.preventDefault();
            run(() => onAdd({ type: "article-journal", title: title.trim(), ...(author.trim() ? { author: [{ literal: author.trim() }] } : {}), ...(doi.trim() ? { DOI: doi.trim() } : {}) }, "manual"));
          }}>
            <Field label="Título de la obra"><input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Autor"><input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} /></Field>
            <p className="text-xs text-muted">Los metadatos de un PDF suelen estar incompletos: completa año y editorial después en Referencias.</p>
            <Button type="submit" variant="outline">Añadir a mano y vincular</Button>
          </form>
        )}
      </div>
    </Dialog>
  );
}
