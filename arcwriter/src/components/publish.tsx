"use client";
import { useState } from "react";
import { PAGES, type Layout } from "@/publish/book";
import { FORMATS, publish, type Format } from "@/publish/browser";
import type { DocNode, Project, Reference } from "@/domain/types";
import { Button, Dialog, Field } from "./ui";

export function Publish({ open, onClose, load }: {
  open: boolean;
  onClose(): void;
  /** Guarda lo pendiente y devuelve el manuscrito tal como está almacenado. */
  load(): Promise<{ project: Project; nodes: DocNode[]; references: Reference[] }>;
}) {
  const [layout, setLayout] = useState<Layout>({ page: "a4", fontSize: 11 });
  const [busy, setBusy] = useState<Format | null>(null);
  const [result, setResult] = useState<{ format: Format; warnings: string[] } | null>(null);
  const [error, setError] = useState("");

  async function run(target: Format) {
    setBusy(target);
    setError("");
    setResult(null);
    try {
      const { project, nodes, references } = await load();
      setResult({ format: target, warnings: await publish(target, layout, project, nodes, references) });
    } catch (e) {
      setError(`No se pudo generar: ${(e as Error).message}`);
    }
    setBusy(null);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Publicar el libro">
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tamaño de página">
            <select className="input" value={layout.page} onChange={(e) => setLayout({ ...layout, page: e.target.value as Layout["page"] })}>
              {Object.entries(PAGES).map(([key, p]) => <option key={key} value={key}>{p.label}</option>)}
            </select>
          </Field>
          <Field label="Tamaño de letra">
            <select className="input" value={layout.fontSize} onChange={(e) => setLayout({ ...layout, fontSize: Number(e.target.value) as Layout["fontSize"] })}>
              <option value={11}>11 puntos</option>
              <option value={12}>12 puntos</option>
            </select>
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(FORMATS) as Format[]).map((key) => (
            <Button key={key} variant="outline" disabled={busy !== null} onClick={() => void run(key)}>{FORMATS[key]}</Button>
          ))}
        </div>
        <p className="text-xs text-muted">Se incluyen los elementos marcados para compilar. El tamaño de página no se aplica a EPUB. Para el PDF, elige «Guardar como PDF» en el diálogo de impresión.</p>
        {busy && <p role="status">Generando {FORMATS[busy]}…</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
        {result && (
          <div role="status">
            <p>{result.format === "pdf" ? "Se abrió el diálogo de impresión." : `${FORMATS[result.format]} descargado.`}</p>
            {result.warnings.length > 0 && (
              <ul aria-label="Avisos" className="list-disc pl-5 text-danger">
                {result.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
