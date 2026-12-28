"use client";
import type { Editor as TiptapEditor, JSONContent } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Bold, Highlighter, Italic, Link2, List, ListOrdered, Play, Plus, Square, Quote, Redo2, TextQuote, Undo2 } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import katex from "katex";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import type { Doc } from "yjs";
import { Button, Dialog, IconButton, Menu } from "../ui";
import { editorCommands } from "./commands";
import type { CitationStore } from "./citation";
import { CiteDialog } from "./cite-dialog";
import { baseExtensions } from "./extensions";
import type { CiteItem } from "@/domain/citations";
import type { Reference } from "@/domain/types";
import { slashMenu } from "./slash";
import { runBlock } from "./run-code";
import type { PyFile } from "@/python/runner";

type MathEdit = { kind: "inline" | "block"; latex: string; pos?: number };
const MAX_IMAGE = 2 * 1024 * 1024;

export default function Editor({ content, editable, onChange, citations, references, onReady, dataFiles, shared }: {
  content: JSONContent; editable: boolean; onChange(content: JSONContent, remote: boolean): void;
  /** Documento de Yjs cuando varias personas pueden editar. */
  shared?: Doc;
  citations: CitationStore; references: Reference[]; onReady(editor: TiptapEditor | null): void;
  dataFiles(code: string): Promise<PyFile[]>;
}) {
  const [cite, setCite] = useState<{ items: CiteItem[]; pos?: number } | null>(null);
  const [math, setMath] = useState<MathEdit | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const fileId = useId();
  const commands = useMemo(() => editorCommands({
    math: (kind) => setMath({ kind, latex: "" }),
    image: () => document.getElementById(fileId)?.click(),
    cite: () => setCite({ items: [] }),
  }), [fileId]);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    // Con documento compartido, el texto viene de él.
    ...(shared ? {} : { content }),
    extensions: [
      ...baseExtensions(
        (kind, node, pos) => setMath({ kind, latex: node.attrs.latex, pos }),
        { store: citations, onClick: (items, pos) => setCite({ items, pos }) },
        shared,
      ),
      slashMenu(commands),
    ],
    editorProps: { attributes: { class: "manuscript", "aria-label": "Texto del documento", spellcheck: "true" } },
    onUpdate: ({ editor, transaction }) => onChange(editor.getJSON(), Boolean(transaction.getMeta(ySyncPluginKey)?.isChangeOrigin)),
  });

  useEffect(() => {
    onReady(editor);
    return () => onReady(null);
  }, [editor, onReady]);

  const active = useEditorState({
    editor,
    selector: ({ editor }) => editor && ({
      bold: editor.isActive("bold"), italic: editor.isActive("italic"), highlight: editor.isActive("highlight"),
      bullet: editor.isActive("bulletList"), ordered: editor.isActive("orderedList"),
      quote: editor.isActive("blockquote"), table: editor.isActive("table"), link: editor.isActive("link"),
      code: editor.isActive("codeBlock") ? (editor.getAttributes("codeBlock").language as string) || "python" : null,
    }),
  });
  const [running, setRunning] = useState("");
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  async function run() {
    if (!editor || running) return;
    setNotice("");
    setRunning("Cargando Python…");
    abort.current = new AbortController();
    try {
      setNotice(await runBlock(editor, dataFiles, abort.current.signal, () => setRunning("Ejecutando…")));
    } catch (e) {
      setNotice(`No se pudo ejecutar: ${(e as Error).message}`);
    }
    setRunning("");
  }

  if (!editor) return <p className="p-8 text-muted">Abriendo documento…</p>;
  const chain = () => editor.chain().focus();

  function saveMath() {
    if (!math) return;
    const latex = math.latex.trim();
    const { kind, pos } = math;
    setMath(null);
    const c = chain();
    if (pos === undefined) {
      if (!latex) return;
      if (kind === "block") c.insertBlockMath({ latex }).run();
      else c.insertInlineMath({ latex }).run();
    } else if (latex) {
      if (kind === "block") c.updateBlockMath({ latex, pos }).run();
      else c.updateInlineMath({ latex, pos }).run();
    } else if (kind === "block") c.deleteBlockMath({ pos }).run();
    else c.deleteInlineMath({ pos }).run();
  }

  function saveCite(items: CiteItem[]) {
    const pos = cite?.pos;
    setCite(null);
    if (pos === undefined) {
      if (items.length) chain().insertContent({ type: "citation", attrs: { cid: crypto.randomUUID(), items } }).run();
      return;
    }
    const node = editor!.state.doc.nodeAt(pos);
    if (node?.type.name !== "citation") return;
    if (items.length) editor!.view.dispatch(editor!.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, items }));
    else chain().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
  }

  function addImage(f: File | undefined) {
    if (!f) return;
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(f.type) || f.size > MAX_IMAGE) {
      setNotice("Usa una imagen PNG, JPG, WebP o GIF de hasta 2 MB.");
      return;
    }
    setNotice("");
    const reader = new FileReader();
    reader.onload = () => chain().setImage({ src: String(reader.result), alt: f.name }).run();
    reader.readAsDataURL(f);
  }

  const tool = (label: string, icon: React.ReactNode, on: boolean | undefined, run: () => void) => (
    <IconButton key={label} label={label} aria-pressed={on} onClick={run}>{icon}</IconButton>
  );

  return (
    <div className="flex h-full min-h-0 flex-col" onKeyDownCapture={(e) => {
      if (editable && e.key === "Enter" && (e.ctrlKey || e.metaKey) && active?.code === "python") {
        e.preventDefault();
        e.stopPropagation();
        void run();
      }
    }}>
      {editable && (
        <div className="toolbar" role="toolbar" aria-label="Formato">
          <Menu
            trigger={<Button><Plus size={15} /> Insertar</Button>}
            items={commands.map((c) => ({ label: c.title, run: () => c.run(editor) }))}
          />
          {tool("Negrita", <Bold size={15} />, active?.bold, () => chain().toggleBold().run())}
          {tool("Cursiva", <Italic size={15} />, active?.italic, () => chain().toggleItalic().run())}
          {tool("Resaltar", <Highlighter size={15} />, active?.highlight, () => chain().toggleHighlight().run())}
          {tool("Lista con viñetas", <List size={15} />, active?.bullet, () => chain().toggleBulletList().run())}
          {tool("Lista numerada", <ListOrdered size={15} />, active?.ordered, () => chain().toggleOrderedList().run())}
          {tool("Cita textual", <Quote size={15} />, active?.quote, () => chain().toggleBlockquote().run())}
          {tool("Enlace", <Link2 size={15} />, active?.link, () => setLink(editor.getAttributes("link").href ?? "https://"))}
          {tool("Insertar cita", <TextQuote size={15} />, undefined, () => setCite({ items: [] }))}
          {tool("Deshacer", <Undo2 size={15} />, undefined, () => chain().undo().run())}
          {tool("Rehacer", <Redo2 size={15} />, undefined, () => chain().redo().run())}
          {active?.table && (
            <Menu
              trigger={<Button variant="outline">Tabla</Button>}
              items={[
                { label: "Añadir fila debajo", run: () => chain().addRowAfter().run() },
                { label: "Añadir columna a la derecha", run: () => chain().addColumnAfter().run() },
                { label: "Eliminar fila", run: () => chain().deleteRow().run() },
                { label: "Eliminar columna", run: () => chain().deleteColumn().run() },
                "separator",
                { label: "Eliminar tabla", danger: true, run: () => chain().deleteTable().run() },
              ]}
            />
          )}
          {active?.code && (
            <label className="flex items-center gap-2 text-xs text-muted">
              Lenguaje
              <select className="input !w-auto !py-0.5" value={active.code}
                onChange={(e) => chain().updateAttributes("codeBlock", { language: e.target.value }).run()}>
                {["python", "r", "julia", "stata", "sql", "latex", "markdown"].map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
          )}
          {active?.code === "python" && !running && <Button variant="outline" onMouseDown={(e) => e.preventDefault()} onClick={() => void run()}><Play size={14} /> Ejecutar (Ctrl+Intro)</Button>}
          {active?.code && active.code !== "python" && <span className="text-xs text-muted">solo edición, no se ejecuta</span>}
          {running && (
            <>
              <span role="status" className="text-xs text-muted">{running}</span>
              <Button onClick={() => abort.current?.abort()}><Square size={13} /> Detener</Button>
            </>
          )}
        </div>
      )}
      {notice && <p role="alert" className="px-6 py-1 text-sm text-danger">{notice}</p>}
      <div className="min-h-0 flex-1 overflow-auto"><EditorContent editor={editor} /></div>
      <input id={fileId} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => { addImage(e.target.files?.[0]); e.target.value = ""; }} />

      {cite && <CiteDialog initial={cite.items} references={references} onClose={() => setCite(null)} onSave={saveCite} />}
      <Dialog open={!!math} onClose={() => setMath(null)} title="Ecuación LaTeX">
        {math && (
          <form onSubmit={(e) => { e.preventDefault(); saveMath(); }} className="grid gap-3">
            <textarea className="input font-mono" rows={3} autoFocus aria-label="Código LaTeX" value={math.latex}
              onChange={(e) => setMath({ ...math, latex: e.target.value })} placeholder={"y_i = \\beta_0 + \\beta_1 x_i + u_i"} />
            {/* KaTeX escapa la entrada y trust está desactivado. */}
            <div className="min-h-10 overflow-auto" aria-label="Vista previa"
              dangerouslySetInnerHTML={{ __html: katex.renderToString(math.latex, { throwOnError: false, trust: false, displayMode: math.kind === "block" }) }} />
            <Button type="submit" variant="primary">{math.pos === undefined ? "Insertar ecuación" : "Guardar ecuación"}</Button>
          </form>
        )}
      </Dialog>
      <Dialog open={link !== null} onClose={() => setLink(null)} title="Enlace">
        <form className="grid gap-3" onSubmit={(e) => {
          e.preventDefault();
          const href = (link ?? "").trim();
          setLink(null);
          if (/^(https?:\/\/|mailto:)./i.test(href)) chain().extendMarkRange("link").setLink({ href }).run();
          else if (!href) chain().extendMarkRange("link").unsetLink().run();
          else setNotice("El enlace debe empezar por http://, https:// o mailto:.");
        }}>
          <input className="input" autoFocus aria-label="Dirección" value={link ?? ""} onChange={(e) => setLink(e.target.value)} />
          <p className="text-xs text-muted">Deja el campo vacío para quitar el enlace.</p>
          <Button type="submit" variant="primary">Guardar enlace</Button>
        </form>
      </Dialog>
    </div>
  );
}
