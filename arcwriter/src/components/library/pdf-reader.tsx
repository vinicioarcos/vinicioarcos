"use client";
import { Bookmark, ChevronLeft, ChevronRight, Highlighter, Minus, Plus, StickyNote } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { cleanQuote, foldSame, makeAnnotation, normalizeRects, searchPages, type Annotation, type Rect, type ResearchFile } from "@/domain/library";
import { Button, IconButton } from "../ui";
import { openPdf, pageText } from "./pdf";

type Pdf = Awaited<ReturnType<typeof openPdf>>;

export interface ReaderProps {
  file: ResearchFile;
  data: Blob;
  annotations: Annotation[];
  editable: boolean;
  onSave(list: Annotation[]): Promise<void>;
  /** null si no se puede insertar; `reason` explica por qué. */
  insert: { run(quote: string, page: string): Promise<void>; target: string } | null;
  reason: string;
  onDocument(doc: PDFDocumentProxy): void;
}

export default function PdfReader({ file, data, annotations, editable, onSave, insert, reason, onDocument }: ReaderProps) {
  const [pdf, setPdf] = useState<Pdf | null>(null);
  const [labels, setLabels] = useState<string[] | null>(null);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [selection, setSelection] = useState<{ quote: string; rects: Rect[] } | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<{ page: number; excerpt: string }[] | null>(null);
  const [drawn, setDrawn] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const texts = useRef<string[] | null>(null);
  const callback = useRef(onDocument);
  useEffect(() => { callback.current = onDocument; });

  useEffect(() => {
    let stale = false;
    let opened: Pdf | null = null;
    openPdf(data).then(async (result) => {
      opened = result;
      if (stale) return void result.task.destroy();
      setPdf(result);
      setLabels(await result.doc.getPageLabels().catch(() => null));
      callback.current(result.doc);
    }).catch(() => !stale && setError("No se pudo abrir el PDF. Puede estar dañado o protegido con contraseña."));
    return () => { stale = true; void opened?.task.destroy(); };
  }, [data]);

  useEffect(() => {
    if (!pdf) return;
    let stale = false;
    let render: { cancel(): void; promise: Promise<unknown> } | undefined;
    let layer: { cancel(): void } | undefined;
    void (async () => {
      const current = await pdf.doc.getPage(page);
      const viewport = current.getViewport({ scale });
      const el = canvas.current;
      if (stale || !el || !text.current || !sheet.current) return;
      const dpr = window.devicePixelRatio || 1;
      el.width = Math.floor(viewport.width * dpr);
      el.height = Math.floor(viewport.height * dpr);
      sheet.current.style.width = `${viewport.width}px`;
      sheet.current.style.height = `${viewport.height}px`;
      for (const [k, v] of [["--total-scale-factor", String(scale)], ["--scale-factor", String(scale)], ["--scale-round-x", "1px"], ["--scale-round-y", "1px"]]) {
        sheet.current.style.setProperty(k!, v!);
      }
      render = current.render({ canvas: el, viewport, transform: dpr === 1 ? undefined : [dpr, 0, 0, dpr, 0, 0] });
      text.current.replaceChildren();
      const textLayer = new pdf.pdfjs.TextLayer({ textContentSource: await current.getTextContent(), container: text.current, viewport });
      layer = textLayer;
      await Promise.all([render.promise, textLayer.render()]);
      if (!stale) setDrawn((n) => n + 1);
    })().catch((e: Error) => {
      if (!stale && e.name !== "RenderingCancelledException" && e.name !== "AbortException") setError("No se pudo dibujar la página.");
    });
    return () => { stale = true; render?.cancel(); layer?.cancel(); };
  }, [pdf, page, scale]);

  // Marca en la capa de texto los fragmentos que contienen lo buscado.
  useEffect(() => {
    const q = foldSame(query.trim());
    text.current?.querySelectorAll("span").forEach((s) => s.classList.toggle("found", !!hits && q.length > 1 && foldSame(s.textContent ?? "").includes(q)));
  }, [drawn, hits, query]);

  useEffect(() => {
    const read = () => {
      const sel = document.getSelection();
      const root = text.current;
      if (!sel || sel.isCollapsed || !root || !sel.rangeCount || !root.contains(sel.anchorNode) || !root.contains(sel.focusNode)) return setSelection(null);
      const range = sel.getRangeAt(0);
      const rects = normalizeRects([...range.getClientRects()], sheet.current!.getBoundingClientRect());
      const quote = cleanQuote(sel.toString()).slice(0, 10000);
      setSelection(quote && rects.length ? { quote, rects } : null);
    };
    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, []);

  const pages = pdf?.doc.numPages ?? 0;
  const go = (n: number) => { setSelection(null); setPage(Math.min(pages, Math.max(1, n))); };
  const label = (n: number) => labels?.[n - 1] ?? String(n);
  const marks = annotations.filter((a) => !a.deletedAt).sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0));
  const bookmark = marks.find((a) => a.kind === "bookmark" && a.page === page);

  const save = (list: Annotation[]) => onSave(list).then(() => setError(""), (e: Error) => setError(e.message));
  const patch = (a: Annotation, change: Partial<Annotation>) => save([{ ...a, ...change, updatedAt: new Date().toISOString() }]);

  function highlight() {
    if (!selection) return;
    void save([makeAnnotation(file.projectId, file.id, page, "highlight", selection)]);
    document.getSelection()?.removeAllRanges();
  }

  async function search() {
    if (!pdf) return;
    setStatus("Buscando…");
    texts.current ??= await Promise.all(Array.from({ length: pages }, (_, i) => pageText(pdf.doc, i + 1)));
    const found = searchPages(texts.current, query);
    setHits(found);
    setStatus(texts.current.every((t) => !t.trim())
      ? "Este PDF no tiene texto (parece escaneado). No hay reconocimiento óptico."
      : `${found.length} coincidencia(s)`);
    if (found[0]) go(found[0].page);
  }

  const copy = (quote: string, n: number) =>
    navigator.clipboard.writeText(`«${quote}» (p. ${label(n)})`).then(() => setStatus("Cita copiada."), () => setError("El navegador no permitió copiar."));

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="toolbar" role="toolbar" aria-label="Lector">
          <IconButton label="Página anterior" disabled={page <= 1} onClick={() => go(page - 1)}><ChevronLeft size={16} /></IconButton>
          <label className="flex items-center gap-1">Página
            <input className="input !w-16 !py-0.5" type="number" min={1} max={pages} value={page} onChange={(e) => go(Number(e.target.value) || 1)} />
            de {pages || "…"}{labels && label(page) !== String(page) ? ` (impresa: ${label(page)})` : ""}
          </label>
          <IconButton label="Página siguiente" disabled={page >= pages} onClick={() => go(page + 1)}><ChevronRight size={16} /></IconButton>
          <IconButton label="Alejar" onClick={() => setScale((s) => Math.max(0.5, s - 0.25))}><Minus size={15} /></IconButton>
          <IconButton label="Acercar" onClick={() => setScale((s) => Math.min(3, s + 0.25))}><Plus size={15} /></IconButton>
          {editable && (
            <>
              <Button disabled={!selection} onMouseDown={(e) => e.preventDefault()} onClick={highlight}><Highlighter size={15} /> Resaltar selección</Button>
              <IconButton label={bookmark ? "Quitar marcador" : "Marcar esta página"} aria-pressed={!!bookmark}
                onClick={() => void (bookmark ? patch(bookmark, { deletedAt: new Date().toISOString() }) : save([makeAnnotation(file.projectId, file.id, page, "bookmark")]))}>
                <Bookmark size={15} />
              </IconButton>
              <Button onClick={() => void save([makeAnnotation(file.projectId, file.id, page, "note")])}><StickyNote size={15} /> Nota en la página</Button>
            </>
          )}
        </div>
        {error && <p role="alert" className="px-4 py-1 text-danger">{error}</p>}
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {!pdf && !error && <p className="text-muted">Abriendo PDF…</p>}
          <div ref={sheet} className="pdf-page" data-page={page}>
            <canvas ref={canvas} />
            <div aria-hidden className="pdf-marks">
              {marks.filter((a) => a.page === page).flatMap((a) => a.rects.map((r, i) => (
                <span key={`${a.id}-${i}`} style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }} />
              )))}
            </div>
            <div ref={text} className="textLayer" />
          </div>
        </div>
      </div>
      <aside className="w-72 shrink-0 overflow-auto border-l border-line bg-desk p-3" aria-label="Anotaciones y búsqueda">
        <form className="mb-2 flex gap-1" onSubmit={(e) => { e.preventDefault(); void search(); }}>
          <input className="input" aria-label="Buscar en el PDF" placeholder="Buscar en el PDF" value={query} onChange={(e) => { setQuery(e.target.value); setHits(null); }} />
          <Button type="submit" variant="outline" disabled={!pdf}>Buscar</Button>
        </form>
        <p role="status" className="text-xs text-muted">{status}</p>
        <ul>
          {hits?.map((h, i) => (
            <li key={i}><button type="button" className="menu-item" onClick={() => go(h.page)}><span><b>p. {label(h.page)}</b> {h.excerpt}</span></button></li>
          ))}
        </ul>
        <h3 className="mt-3 mb-1 font-semibold">Anotaciones</h3>
        {reason && <p className="mb-2 text-xs text-muted">{reason}</p>}
        {!marks.length && <p className="text-muted">Selecciona texto y pulsa «Resaltar selección», o añade una nota o un marcador.</p>}
        <ul aria-label="Anotaciones">
          {marks.map((a) => (
            <li key={a.id} className="border-b border-line py-2">
              <button type="button" className="text-xs font-semibold text-accent" onClick={() => go(a.page)}>
                {a.kind === "bookmark" ? "Marcador" : a.kind === "note" ? "Nota" : "Resaltado"}, p. {label(a.page)}
              </button>
              {a.quote && <blockquote className="font-serif">«{a.quote}»</blockquote>}
              {a.kind !== "bookmark" && (
                <textarea key={a.comment} className="input mt-1" rows={2} aria-label={`Comentario en la página ${label(a.page)}`} placeholder="Comentario"
                  disabled={!editable} defaultValue={a.comment} onBlur={(e) => e.target.value !== a.comment && void patch(a, { comment: e.target.value })} />
              )}
              <div className="flex flex-wrap gap-1">
                {a.quote && <Button onClick={() => void copy(a.quote, a.page)}>Copiar cita</Button>}
                {a.quote && insert && (
                  <Button variant="outline" onClick={() => void insert.run(a.quote, label(a.page)).then(
                    () => setStatus(`Cita añadida al final de «${insert.target}».`), (e: Error) => setError(e.message))}>
                    Insertar en el manuscrito
                  </Button>
                )}
                {editable && <Button onClick={() => void patch(a, { deletedAt: new Date().toISOString() })}>Borrar</Button>}
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
