"use client";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useCallback, useEffect, useRef, useState } from "react";
import { getRepository } from "@/data/client";
import {
  extension, FILE_TYPES, fileProblem, isLink, isText, makeFile, makeLink, sizeLabel, type Annotation, type ResearchFile,
} from "@/domain/library";
import { dedupe, describe, makeReference } from "@/domain/references";
import type { CslItem, Reference } from "@/domain/types";
import { Button, Dialog, Field } from "../ui";
import { Identify } from "./identify";
import PdfReader from "./pdf-reader";

export interface LibraryProps {
  projectId: string;
  references: Reference[];
  onSaveReferences(refs: Reference[]): Promise<void>;
  /** Documento donde se insertan las citas textuales. */
  target: { id: string; title: string } | null;
  onInsertQuote(nodeId: string, quote: string, referenceId: string, page: string): Promise<void>;
}

export function Library({ projectId, references, onSaveReferences, target, onInsertQuote }: LibraryProps) {
  const [files, setFiles] = useState<ResearchFile[] | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [open, setOpen] = useState<{ file: ResearchFile; data: Blob } | null>(null);
  const [query, setQuery] = useState("");
  const [trash, setTrash] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState(false);
  const [purge, setPurge] = useState<ResearchFile | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [identify, setIdentify] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const repo = getRepository();
    setAnnotations(await repo.listAnnotations(projectId));
    setFiles(await repo.listFiles(projectId));
  }, [projectId]);
  useEffect(() => { void Promise.resolve().then(load).catch((e: Error) => setError(e.message)); }, [load]);

  const run = async (task: () => Promise<void>) => {
    setError("");
    try { await task(); } catch (e) { setError((e as Error).message); }
  };

  async function upload(list: File[]) {
    setBusy(true);
    const problems: string[] = [];
    let added = 0;
    for (const f of list) {
      try {
        const problem = fileProblem(f.name, f.size, new Uint8Array(await f.slice(0, 1024).arrayBuffer()));
        if (problem) throw new Error(problem);
        const record = makeFile(projectId, f.name, f.size);
        await getRepository().addFile(record, new Blob([f], { type: record.mime }));
        added++;
      } catch (e) {
        problems.push(`${f.name}: ${(e as Error).message}`);
      }
    }
    await load().catch((e: Error) => problems.push(e.message));
    setStatus(`${added} archivo(s) añadidos.`);
    setError(problems.join(" "));
    setBusy(false);
  }

  async function change(file: ResearchFile, patch: Partial<ResearchFile>) {
    const next = { ...file, ...patch, updatedAt: new Date().toISOString() };
    await run(async () => {
      await getRepository().updateFile(next);
      setFiles((list) => list!.map((f) => (f.id === next.id ? next : f)));
      setOpen((o) => (o?.file.id === next.id ? { ...o, file: next } : o));
    });
  }

  async function saveAnnotations(list: Annotation[]) {
    await getRepository().putAnnotations(list);
    setAnnotations((all) => [...all.filter((a) => !list.some((n) => n.id === a.id)), ...list]);
  }

  const show = (file: ResearchFile) => run(async () => {
    setDoc(null);
    setOpen({ file, data: await getRepository().getFileData(file) });
  });
  const save = (file: ResearchFile) => run(async () => {
    const url = URL.createObjectURL(await getRepository().getFileData(file));
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const refs = references.filter((r) => !r.deletedAt);
  const linker = (file: ResearchFile) => (
    <select className="input !w-64 max-w-full !py-0.5" aria-label={`Referencia de ${file.name}`} value={file.referenceId ?? ""}
      onChange={(e) => void change(file, { referenceId: e.target.value || null })}>
      <option value="">Sin referencia vinculada</option>
      {refs.map((r) => <option key={r.id} value={r.id}>{describe(r.csl).slice(0, 90)}</option>)}
    </select>
  );

  if (open) {
    const { file, data } = open;
    const reference = refs.find((r) => r.id === file.referenceId);
    const header = (
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-1.5">
        <Button onClick={() => setOpen(null)}>Volver a la biblioteca</Button>
        <h2 className="min-w-0 flex-1 truncate font-semibold">{file.name}</h2>
        {linker(file)}
        {doc && !reference && <Button variant="outline" onClick={() => setIdentify(true)}>Crear referencia</Button>}
        <Button onClick={() => void save(file)}>Descargar</Button>
      </div>
    );
    return (
      <div className="flex h-full flex-col bg-page">
        {header}
        {error && <p role="alert" className="px-4 py-1 text-danger">{error}</p>}
        {file.mime === "application/pdf" ? (
          <PdfReader file={file} data={data} annotations={annotations.filter((a) => a.fileId === file.id)} editable
            onSave={saveAnnotations} onDocument={setDoc}
            insert={reference && target ? { target: target.title, run: (quote, page) => onInsertQuote(target.id, quote, reference.id, page) } : null}
            reason={!reference ? "Para insertar citas en el manuscrito, vincula este archivo a una referencia." : !target ? "Selecciona antes un documento del manuscrito." : `Las citas se insertan al final de «${target.title}».`} />
        ) : <Preview file={file} data={data} />}
        {identify && doc && (
          <Identify doc={doc} fileName={file.name} onClose={() => setIdentify(false)} onAdd={async (csl: CslItem, source) => {
            const candidate = makeReference(projectId, csl, source);
            const { fresh } = dedupe(references, [candidate]);
            // Si ya existe la obra, se vincula la existente en lugar de duplicarla.
            const existing = fresh.length ? null : refs.find((r) => dedupe([r], [candidate]).repeated.length);
            if (fresh.length) await onSaveReferences(fresh);
            await change(file, { referenceId: existing?.id ?? candidate.id });
            setIdentify(false);
          }} />
        )}
      </div>
    );
  }

  const shown = (files ?? []).filter((f) => !!f.deletedAt === trash)
    .filter((f) => `${f.name} ${f.tags.join(" ")} ${f.notes}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const deleted = (files ?? []).filter((f) => f.deletedAt).length;

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto grid max-w-3xl gap-4 p-6">
        <h2 className="font-serif text-2xl font-semibold">Biblioteca</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Subiendo…" : "Subir archivos"}</Button>
          <Button variant="outline" onClick={() => setLinking(true)}>Guardar un enlace</Button>
          <Button variant="outline" aria-pressed={trash} onClick={() => setTrash(!trash)}>{trash ? "Ver biblioteca" : `Eliminados (${deleted})`}</Button>
          <input ref={input} type="file" multiple hidden aria-label="Archivos para la biblioteca" accept={Object.keys(FILE_TYPES).map((e) => `.${e}`).join(",")}
            onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ""; void upload(list); }} />
        </div>
        <p className="text-xs text-muted">PDF, imágenes, datos, scripts, notebooks y documentos de oficina, hasta 20 MB cada uno.</p>
        <p role="status" className="text-muted">{status}</p>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <input className="input" aria-label="Filtrar archivos" placeholder="Filtrar por nombre, etiqueta o nota" value={query} onChange={(e) => setQuery(e.target.value)} />
        {files === null && !error && <p className="text-muted">Cargando…</p>}
        {files && !shown.length && <p className="text-muted">{trash ? "No hay archivos eliminados." : "No hay archivos todavía. Sube un PDF para leerlo y anotarlo aquí."}</p>}
        <ul aria-label="Archivos">
          {shown.map((f) => {
            const marks = annotations.filter((a) => a.fileId === f.id && !a.deletedAt).length;
            const viewable = f.mime === "application/pdf" || f.mime.startsWith("image/") || isText(f.mime);
            return (
              <li key={f.id} className="grid gap-1 border-b border-line py-3">
                <p className="text-base font-semibold break-all">
                  {isLink(f) ? <a className="link" href={f.url} target="_blank" rel="noreferrer noopener">{f.name}</a> : f.name}
                </p>
                <p className="text-xs text-muted">
                  {isLink(f) ? "Enlace web" : `${extension(f.name).toUpperCase()}, ${sizeLabel(f.size)}`}{marks ? `, ${marks} anotación(es)` : ""}
                </p>
                {trash ? (
                  <div className="flex gap-1">
                    <Button variant="outline" onClick={() => void change(f, { deletedAt: null })}>Restaurar</Button>
                    <Button variant="danger" onClick={() => setPurge(f)}>Borrar definitivamente</Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1">
                    {!isLink(f) && viewable && <Button variant="outline" onClick={() => void show(f)} aria-label={`Abrir ${f.name}`}>Abrir</Button>}
                    {!isLink(f) && <Button onClick={() => void save(f)} aria-label={`Descargar ${f.name}`}>Descargar</Button>}
                    {linker(f)}
                    <input key={f.tags.join()} className="input !w-44 !py-0.5" aria-label={`Etiquetas de ${f.name}`} placeholder="Etiquetas, con comas" defaultValue={f.tags.join(", ")}
                      onBlur={(e) => { const tags = e.target.value.split(",").map((t) => t.trim()).filter(Boolean); if (tags.join() !== f.tags.join()) void change(f, { tags }); }} />
                    <Button onClick={() => void change(f, { deletedAt: new Date().toISOString() })} aria-label={`Eliminar ${f.name}`}>Eliminar</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <Dialog open={linking} onClose={() => setLinking(false)} title="Guardar un enlace">
        <form className="grid gap-3" onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void run(async () => {
            await getRepository().addFile(makeLink(projectId, String(data.get("url")).trim(), String(data.get("name"))), null);
            await load();
            setLinking(false);
          });
        }}>
          <Field label="Dirección"><input className="input" name="url" type="url" required placeholder="https://" /></Field>
          <Field label="Nombre"><input className="input" name="name" /></Field>
          <Button type="submit" variant="primary">Guardar enlace</Button>
          {error && <p role="alert" className="text-danger">{error}</p>}
        </form>
      </Dialog>
      <Dialog open={!!purge} onClose={() => setPurge(null)} title="Borrar definitivamente">
        <p className="mb-3">Se borrará «{purge?.name}» y sus anotaciones. No se puede deshacer.</p>
        <Button variant="danger" onClick={() => {
          const file = purge!;
          setPurge(null);
          void run(async () => { await getRepository().purgeFile(file); await load(); });
        }}>Borrar el archivo</Button>
      </Dialog>
    </div>
  );
}

/** Imágenes y texto. Nada se interpreta como HTML. */
function Preview({ file, data }: { file: ResearchFile; data: Blob }) {
  const [text, setText] = useState<string | null>(null);
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (file.mime.startsWith("image/")) {
      const url = URL.createObjectURL(data);
      image.current!.src = url;
      return () => URL.revokeObjectURL(url);
    }
    void data.slice(0, 200_000).text().then(setText);
  }, [file, data]);
  return (
    <div className="min-h-0 flex-1 overflow-auto p-4">
      {file.mime.startsWith("image/")
        // eslint-disable-next-line @next/next/no-img-element
        ? <img ref={image} alt={file.name} className="mx-auto max-w-full" />
        : <pre className="font-mono text-xs whitespace-pre-wrap">{text}</pre>}
      {data.size > 200_000 && !file.mime.startsWith("image/") && <p className="text-muted">Se muestran los primeros 200 KB.</p>}
    </div>
  );
}
