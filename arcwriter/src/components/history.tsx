"use client";
import { diffWords } from "diff";
import { useCallback, useEffect, useState } from "react";
import { getRepository } from "@/data/client";
import { comparableText } from "@/domain/citations";
import { VERSION_ORIGINS, type DocNode, type DocVersion } from "@/domain/types";
import { Button, Dialog } from "./ui";

export function History({ node, editable, refresh, onSnapshot, onRestore }: {
  node: DocNode; editable: boolean; refresh: number;
  onSnapshot(label: string): Promise<void>; onRestore(version: DocVersion): Promise<void>;
}) {
  const [versions, setVersions] = useState<DocVersion[] | null>(null);
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<DocVersion | null>(null);
  const load = useCallback(
    () => getRepository().listVersions(node.id).then(setVersions, (e: Error) => setError(e.message)),
    [node.id],
  );
  useEffect(() => { void load(); }, [load, refresh]);
  const run = async (task: () => Promise<void>) => {
    setError("");
    try { await task(); await load(); } catch (e) { setError((e as Error).message); }
  };
  return (
    <div className="grid gap-3">
      {editable && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => onSnapshot(label.trim())).then(() => setLabel("")); }}>
          <input className="input" aria-label="Nombre de la instantánea" placeholder="Nombre (opcional)" maxLength={200} value={label} onChange={(e) => setLabel(e.target.value)} />
          <Button type="submit" variant="outline">Guardar versión</Button>
        </form>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {versions?.length === 0 && <p className="text-muted">Sin versiones todavía. Se crea una automática al empezar a editar un texto, y como mucho cada 10 minutos.</p>}
      <ul aria-label="Versiones">
        {versions?.map((v) => (
          <li key={v.id} className="border-b border-line py-2">
            <p>{v.label || VERSION_ORIGINS[v.origin]}</p>
            <p className="text-xs text-muted">{new Date(v.createdAt).toLocaleString("es")}, {v.wordCount} palabras</p>
            <Button onClick={() => setOpen(v)}>Comparar</Button>
          </li>
        ))}
      </ul>
      <Dialog open={!!open} onClose={() => setOpen(null)} title="Comparar con el texto actual">
        {open && (
          <>
            <p className="mb-2 text-xs text-muted">Tachado: estaba en la versión. Subrayado: añadido después. No compara formato ni el contenido de las imágenes.</p>
            <div className="diff" aria-label="Diferencias">
              {diffWords(comparableText(open.content), comparableText(node.content)).map((part, i) =>
                part.added ? <ins key={i}>{part.value}</ins> : part.removed ? <del key={i}>{part.value}</del> : <span key={i}>{part.value}</span>)}
            </div>
            {editable && (
              <Button variant="primary" className="mt-3" onClick={() => { const v = open; setOpen(null); void run(() => onRestore(v)); }}>
                Restaurar esta versión
              </Button>
            )}
            <p className="mt-1 text-xs text-muted">Antes de restaurar se guarda el texto actual como otra versión.</p>
          </>
        )}
      </Dialog>
    </div>
  );
}
