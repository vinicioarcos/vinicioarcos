"use client";
import { BookOpen, BookUp, BrainCircuit, CalendarRange, Download, FolderOpen, LayoutDashboard, Library, Maximize2, Minimize2, PanelLeft, PanelRight, Search, Settings, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { format, loadAssets } from "@/citation/engine";
import { Publish } from "@/components/publish";
import { Share } from "@/components/share";
import { applyContent, browserOutbox, openSession, supabaseTransport, type Session } from "@/collab/session";
import { Group, Panel, Separator } from "react-resizable-panels";
import { browserDrafts, createAutosaver, type SaveState } from "@/data/autosave";
import { getRepository, supabase } from "@/data/client";
import { dayKey } from "@/domain/activity";
import { toBackup, toZip } from "@/domain/backup";
import { extension, isLink, quoteBlock } from "@/domain/library";
import { citationsIn, manuscriptCitations, type Citation } from "@/domain/citations";
import { makeNode, newId } from "@/domain/factory";
import { alive, duplicate, flatten, move, nextPosition, restore, trash, trashRoots, type Patch } from "@/domain/tree";
import { NODE_KINDS, type DocNode, type DocVersion, type NodeKind, type Project, type Reference } from "@/domain/types";
import { countWords } from "@/domain/words";
import { Binder, type BinderActions } from "./binder";
import { Dashboard } from "./dashboard";
import { download, slug } from "./download";
import { createCitationStore, safeHtml } from "./editor/citation";
import Editor from "./editor/editor";
import { Assistant } from "./ai/assistant";
import { History } from "./history";
import { Knowledge } from "./knowledge";
import { makeEntry, type KnowledgeEntry } from "@/domain/knowledge";
import type { Editor as TiptapEditor } from "@tiptap/core";
import { Library as ResearchLibrary } from "./library/library";
import { Planning } from "./planning";
import { References } from "./references";
import { Inspector } from "./inspector";
import { MetaForm } from "./meta-form";
import { Palette } from "./palette";
import { Spine } from "./spine";
import { ThemeButton, useTheme } from "./theme";
import { Button, Dialog, IconButton } from "./ui";

type View = "manuscript" | "planning" | "library" | "knowledge" | "references" | "dashboard" | "settings" | "trash";
const SAVE_LABEL: Record<SaveState, string> = {
  saved: "Guardado", dirty: "Sin guardar", saving: "Guardando…", error: "No se pudo guardar. Reintentar", conflict: "Conflicto de versiones",
};

const NARROW = "(max-width: 767px)";
const watchNarrow = (change: () => void) => {
  const query = matchMedia(NARROW);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

export function Workspace({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [nodes, setNodes] = useState<DocNode[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>("manuscript");
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [states, setStates] = useState<Record<string, SaveState>>({});
  const [conflict, setConflict] = useState<{ current: DocNode; mine: DocNode["content"] } | null>(null);
  const [generation, setGeneration] = useState(0);
  const [panels, setPanels] = useState(() => ({
    binder: true,
    inspector: typeof window === "undefined" || !matchMedia("(max-width: 900px)").matches,
  }));
  const [focus, setFocus] = useState(false);
  const [palette, setPalette] = useState(false);
  const { cycle } = useTheme();
  const savers = useRef(new Map<string, ReturnType<typeof createAutosaver>>());
  const counts = useRef(new Map<string, number>());
  const lastEdit = useRef(0);
  const lastAuto = useRef(new Map<string, number>());
  const [references, setReferences] = useState<Reference[]>([]);
  const [liveCitations, setLiveCitations] = useState(() => new Map<string, Citation[]>());
  const [citationStore] = useState(createCitationStore);
  const [bibliography, setBibliography] = useState<string[]>([]);
  const [versionTick, setVersionTick] = useState(0);
  const [knowledge, setKnowledge] = useState<KnowledgeEntry[]>([]);
  const editorRef = useRef<TiptapEditor | null>(null);
  const [publishing, setPublishing] = useState(false);
  // En pantallas estrechas solo cabe un panel: árbol, texto o inspector.
  const narrow = useSyncExternalStore(watchNarrow, () => matchMedia(NARROW).matches, () => false);
  const [drawer, setDrawer] = useState<"binder" | "inspector" | null>(null);
  const [sharing, setSharing] = useState(false);
  /** Con cuentas, cada documento se edita como documento compartido. */
  const sessions = useRef(new Map<string, Session>());
  const [live, setLive] = useState<{ id: string; session: Session } | null>(null);
  const writing = useRef(0);
  const onEditor = useCallback((editor: TiptapEditor | null) => { editorRef.current = editor; }, []);

  const load = useCallback(async () => {
    const repo = getRepository();
    const p = await repo.getProject(projectId);
    if (!p || p.deletedAt) throw new Error("El proyecto no existe o no tienes acceso.");
    const list = await repo.listNodes(projectId);
    setReferences(await repo.listReferences(projectId));
    setKnowledge(await repo.listKnowledge(projectId));
    setProject(p);
    setNodes(list);
    setSelected((s) => s ?? flatten(list)[0]?.node.id ?? null);
  }, [projectId]);
  useEffect(() => { void Promise.resolve().then(load).catch((e: Error) => setLoadError(e.message)); }, [load]);

  const unsaved = Object.values(states).some((s) => s !== "saved");
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (unsaved) e.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const flushAll = useCallback(async () => {
    await Promise.all([...sessions.current.values()].map((s) => s.flush()));
    await Promise.all([...savers.current.values()].map((s) => s.flush()));
  }, []);
  useEffect(() => () => void flushAll(), [flushAll]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocus(false);
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "k") setPalette((o) => !o);
      else if (key === "s") void flushAll();
      else if (key === "\\") setPanels((p) => ({ ...p, binder: !p.binder }));
      else if (key === ".") setPanels((p) => ({ ...p, inspector: !p.inspector }));
      else if (key === "f" && e.shiftKey) setFocus((f) => !f);
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [flushAll]);

  const node = nodes.find((n) => n.id === selected && !n.deletedAt) ?? null;
  const totalWords = useMemo(() => alive(nodes).reduce((s, n) => s + n.wordCount, 0), [nodes]);

  const citations = useMemo(() => manuscriptCitations(nodes, liveCitations), [nodes, liveCitations]);
  // Solo se reprocesa cuando cambia qué se cita, el orden, la biblioteca o el estilo.
  const citationKey = JSON.stringify(citations.map((c) => [c.cid, c.items]));
  const style = project?.meta.citationStyle;
  const language = project?.meta.language;
  useEffect(() => {
    if (!style || !language) return;
    let stale = false;
    const items = new Map(references.filter((r) => !r.deletedAt).map((r) => [r.id, r.csl]));
    loadAssets(style, language)
      .then((assets) => format(assets, language, items, citations))
      .then((out) => {
        if (stale) return;
        citationStore.set(new Map(citations.map((c, i) => [c.cid, out.labels[i]!])), out.bibliography);
        setBibliography(out.bibliography);
      })
      .catch((e: Error) => !stale && setError(`No se pudieron formatear las citas: ${e.message}`));
    return () => { stale = true; };
    // `citations` queda representado por citationKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citationKey, references, style, language, citationStore]);

  const openShared = useCallback((target: DocNode) => openSession(
    supabaseTransport(supabase!, projectId, target.id), target.content, browserOutbox(target.id),
    (s) => { if (s !== "saved") setStates((all) => ({ ...all, [target.id]: s })); },
  ), [projectId]);

  const openId = node?.id;
  useEffect(() => {
    if (!supabase || !openId) return;
    const target = nodes.find((n) => n.id === openId)!;
    let cancelled = false;
    let opened: Session | undefined;
    const map = sessions.current;
    void openShared(target).then((session) => {
      if (cancelled) return void session.close();
      opened = session;
      map.set(openId, session);
      setLive({ id: openId, session });
    }).catch((e: Error) => setError(`No se pudo abrir el documento compartido: ${e.message}`));
    return () => {
      cancelled = true;
      if (!opened) return;
      map.delete(openId);
      void opened.close();
    };
    // Solo al cambiar de documento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, openShared]);

  // Lo que otras personas cambian en la estructura (capítulos, títulos, estados).
  useEffect(() => {
    if (!supabase) return;
    const refresh = () => {
      if (writing.current) return;
      void getRepository().listNodes(projectId).then((list) => { if (!writing.current) setNodes(list); }).catch(() => {});
    };
    const timer = setInterval(refresh, 8000);
    addEventListener("focus", refresh);
    return () => { clearInterval(timer); removeEventListener("focus", refresh); };
  }, [projectId]);

  async function saveReferences(refs: Reference[]) {
    await getRepository().putReferences(refs);
    setReferences((list) => [...list.filter((r) => !refs.some((n) => n.id === r.id)), ...refs]);
  }

  /** Archivos de datos de la biblioteca que el código menciona por su nombre. */
  const dataFiles = useCallback(async (code: string) => {
    const repo = getRepository();
    const files = (await repo.listFiles(projectId))
      .filter((f) => !f.deletedAt && !isLink(f) && ["csv", "tsv", "txt", "json"].includes(extension(f.name)) && code.includes(f.name));
    return Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await (await repo.getFileData(f)).arrayBuffer()) })));
  }, [projectId]);

  async function saveKnowledge(entry: KnowledgeEntry) {
    await getRepository().putKnowledge([entry]);
    setKnowledge((list) => [...list.filter((k) => k.id !== entry.id), entry]);
  }

  async function addVersion(target: DocNode, origin: DocVersion["origin"], label = "") {
    await getRepository().addVersions([{
      id: newId(), projectId, nodeId: target.id, content: target.content, wordCount: countWords(target.content),
      label, origin, createdAt: new Date().toISOString(),
    }]);
    setVersionTick((t) => t + 1);
  }

  const storedNode = async (id: string) => {
    await flushAll();
    if (browserDrafts.get(id)) throw new Error("Hay cambios sin guardar. Guárdalos antes de continuar.");
    const found = (await getRepository().listNodes(projectId)).find((n) => n.id === id);
    if (!found) throw new Error("El documento ya no existe.");
    return found;
  };

  /** Sustituye el texto guardado desde fuera del editor, sin pisar cambios. */
  async function replaceContent(current: DocNode, content: DocNode["content"]) {
    const words = countWords(content);
    const result = await getRepository().saveContent(current.id, content, words, current.revision);
    if (!result.ok) throw new Error("El documento cambió entretanto. Vuelve a intentarlo.");
    savers.current.delete(current.id);
    setLiveCitations((m) => { const next = new Map(m); next.delete(current.id); return next; });
    setNodes((list) => list.map((n) => (n.id === current.id ? { ...n, content, wordCount: words, revision: result.revision } : n)));
    setGeneration((g) => g + 1);
  }

  /** Cambia el texto desde fuera del editor. En compartido se combina con lo que otros escriben. */
  async function changeContent(current: DocNode, change: (content: DocNode["content"]) => DocNode["content"]) {
    if (!supabase) return replaceContent(current, change(current.content));
    const open = sessions.current.get(current.id);
    const session = open ?? await openShared(current);
    await session.pull();
    applyContent(session.doc, change(session.content()));
    await session.flush();
    const content = session.content();
    const saved = await saveLatest(current.id, content, countWords(content), current.revision);
    if (!open) await session.close();
    if (saved.ok) setNodes((list) => list.map((n) => (n.id === current.id ? { ...n, content, wordCount: countWords(content), revision: saved.revision } : n)));
    savers.current.delete(current.id);
  }

  /** La instantánea guardada siempre es la más reciente: si otro guardó antes, se repite sobre su revisión. */
  async function saveLatest(id: string, content: DocNode["content"], words: number, revision: number) {
    const repo = getRepository();
    const session = sessions.current.get(id);
    await session?.flush();
    await session?.pull();
    const merged = session?.content() ?? content;
    let result = await repo.saveContent(id, merged, session ? countWords(merged) : words, revision);
    for (let i = 0; !result.ok && i < 5; i++) result = await repo.saveContent(id, merged, countWords(merged), result.current.revision);
    return result;
  }

  async function restoreVersion(version: DocVersion) {
    const current = await storedNode(version.nodeId);
    await addVersion(current, "restore");
    await changeContent(current, () => version.content);
  }

  async function insertQuote(nodeId: string, quote: string, referenceId: string, page: string) {
    const current = await storedNode(nodeId);
    await addVersion(current, "auto");
    await changeContent(current, (doc) => ({ ...doc, content: [...(doc.content ?? []), quoteBlock(quote, referenceId, page)] }));
  }

  function edit(target: DocNode, content: DocNode["content"], remote = false) {
    if (remote) {
      setLiveCitations((m) => new Map(m).set(target.id, citationsIn(content, target.id)));
      return;
    }
    // Antes del primer cambio (y luego cada 10 min) se conserva el texto guardado.
    if (Date.now() - (lastAuto.current.get(target.id) ?? 0) > 600_000 && target.wordCount > 0) {
      lastAuto.current.set(target.id, Date.now());
      void addVersion(target, "auto").catch((e: Error) => setError(`No se pudo guardar la versión automática: ${e.message}`));
    }
    saverFor(target).change(content);
    const found = citationsIn(content, target.id);
    const before = liveCitations.get(target.id) ?? citationsIn(target.content, target.id);
    if (JSON.stringify(found) !== JSON.stringify(before)) setLiveCitations((m) => new Map(m).set(target.id, found));
  }

  /** Cambios de estructura: se ven al instante; si fallan, se recarga lo guardado. */
  async function persist(change: (list: DocNode[]) => DocNode[], write: () => Promise<void>) {
    setNodes(change);
    writing.current++;
    try {
      await write();
      setError("");
    } catch (e) {
      setError((e as Error).message);
      await load().catch(() => {});
    } finally {
      writing.current--;
    }
  }
  const patch = (patches: Patch[]) => {
    if (!patches.length) return;
    const map = new Map(patches.map((p) => [p.id, p.patch]));
    void persist((list) => list.map((n) => (map.has(n.id) ? { ...n, ...map.get(n.id) } : n)), () => getRepository().updateNodes(patches));
  };
  const insert = (added: DocNode[]) => {
    void persist((list) => [...list, ...added], () => getRepository().insertNodes(added));
    if (added[0]) { setSelected(added[0].id); setView("manuscript"); }
  };

  const select = (id: string) => { setSelected(id); setView("manuscript"); setDrawer(null); };
  const create = (kind: NodeKind, parentId: string | null) =>
    insert([makeNode(projectId, kind, NODE_KINDS[kind], nextPosition(nodes, parentId), { parentId })]);
  const actions: BinderActions = {
    select, create,
    rename: (id, title) => patch([{ id, patch: { title: title.slice(0, 300) } }]),
    // Se copia lo guardado tras vaciar la cola, no el estado de este render.
    duplicate: (id) => void flushAll()
      .then(() => getRepository().listNodes(projectId))
      .then((list) => insert(duplicate(list, id, newId, new Date().toISOString())))
      .catch((e: Error) => setError(e.message)),
    remove: (id) => patch(trash(nodes, id, new Date().toISOString())),
    move: (id, target, place) => patch(move(nodes, id, target, place)),
  };

  function saverFor(target: DocNode) {
    let saver = savers.current.get(target.id);
    if (!saver) {
      counts.current.set(target.id, target.wordCount);
      saver = createAutosaver({
        // En compartido, los cambios sin enviar los guarda la bandeja de salida de la sesión.
        repo: supabase ? { saveContent: saveLatest } : getRepository(),
        drafts: supabase ? { get: () => null, set: () => {}, remove: () => {} } : browserDrafts, node: target,
        onState: (s) => setStates((all) => ({ ...all, [target.id]: s })),
        onSaved: (content, wordCount, revision) => {
          setNodes((list) => list.map((n) => (n.id === target.id ? { ...n, content, wordCount, revision } : n)));
          const delta = wordCount - (counts.current.get(target.id) ?? wordCount);
          counts.current.set(target.id, wordCount);
          const now = Date.now();
          const seconds = Math.min(60, Math.round((now - (lastEdit.current || now)) / 1000));
          lastEdit.current = now;
          if (delta || seconds) void getRepository().addWriting(projectId, dayKey(), delta, seconds).catch(() => {});
        },
        onConflict: (current, mine) => setConflict({ current, mine }),
      });
      savers.current.set(target.id, saver);
    }
    return saver;
  }

  // Recuperación: un borrador local que no llegó a guardarse tiene prioridad.
  const draft = node && !supabase ? browserDrafts.get(node.id) : null;
  const initialContent = draft?.content ?? node?.content;
  useEffect(() => {
    if (!node || supabase) return;
    const pending = browserDrafts.get(node.id);
    if (!pending || savers.current.has(node.id)) return;
    if (JSON.stringify(pending.content) === JSON.stringify(node.content)) browserDrafts.remove(node.id);
    else if (pending.baseRevision === node.revision) saverFor(node).change(pending.content);
    else queueMicrotask(() => setConflict({ current: node, mine: pending.content }));
    // Solo al abrir un documento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node?.id]);

  async function resolveConflict(keepMine: boolean) {
    if (!conflict) return;
    const { current, mine } = conflict;
    savers.current.delete(current.id);
    browserDrafts.remove(current.id);
    setLiveCitations(new Map());
    setNodes((list) => list.map((n) => (n.id === current.id ? current : n)));
    setStates((all) => ({ ...all, [current.id]: "saved" }));
    setConflict(null);
    if (keepMine) {
      const saver = saverFor(current);
      saver.change(mine);
      await saver.flush();
      setNodes((list) => list.map((n) => (n.id === current.id ? { ...n, content: mine } : n)));
    }
    setGeneration((g) => g + 1);
  }

  if (loadError) return <main className="p-10"><p role="alert">{loadError}</p><Link className="link" href="/">Volver a mis proyectos</Link></main>;
  if (!project) return <p className="p-10 text-muted">Cargando proyecto…</p>;

  const exportBackup = () => void flushAll().then(async () => {
    const repo = getRepository();
    const list = await repo.listNodes(projectId);
    const files = await repo.listFiles(projectId);
    const json = toBackup(project, list, await repo.listReferences(projectId), await repo.listProjectVersions(projectId),
      { files, annotations: await repo.listAnnotations(projectId), knowledge: await repo.listKnowledge(projectId) });
    // Con archivos, la copia es un ZIP que los incluye.
    const stored = files.filter((f) => !isLink(f));
    if (!stored.length) return download(`${slug(project.title)}.arcwriter.json`, json);
    const data = new Map<string, Uint8Array>();
    for (const f of stored) data.set(f.id, new Uint8Array(await (await repo.getFileData(f)).arrayBuffer()));
    download(`${slug(project.title)}.arcwriter.zip`, toZip(json, data) as Uint8Array<ArrayBuffer>, "application/zip");
  }).catch((e: Error) => setError(e.message));

  const bookSource = async () => {
    await flushAll();
    const repo = getRepository();
    return { project, nodes: await repo.listNodes(projectId), references: await repo.listReferences(projectId) };
  };

  const state = (node && states[node.id]) || (unsaved ? "dirty" : "saved");
  const paletteActions = [
    { label: "Nuevo capítulo", run: () => create("chapter", null) },
    { label: "Ver planificación", run: () => setView("planning") },
    { label: "Ver conocimiento", run: () => setView("knowledge") },
    { label: "Ver biblioteca", run: () => setView("library") },
    { label: "Ver referencias", run: () => setView("references") },
    { label: "Ver métricas", run: () => setView("dashboard") },
    { label: "Datos del proyecto", run: () => setView("settings") },
    { label: "Cambiar tema", run: cycle },
    { label: "Modo sin distracciones", run: () => { setFocus(true); setView("manuscript"); } },
    { label: "Publicar el libro (PDF, Word, EPUB, LaTeX)", run: () => setPublishing(true) },
    { label: "Exportar copia del proyecto", run: exportBackup },
  ];
  const nav = (v: View, label: string, Icon: typeof BookOpen) => (
    <button type="button" className="rail-btn" aria-current={view === v ? "page" : undefined} title={label} aria-label={label} onClick={() => setView(v)}>
      <Icon size={18} />
    </button>
  );
  const shared = supabase && live?.id === node?.id ? live?.session.doc : undefined;
  const editorArea = node && supabase && !shared ? <p role="status" className="p-10 text-muted">Abriendo documento…</p> : node ? (
    <Editor key={`${node.id}:${generation}`} content={initialContent!} editable shared={shared} onChange={(c, remote) => edit(node, c, remote)}
      citations={citationStore} references={references} onReady={onEditor} dataFiles={dataFiles} />
  ) : <p className="p-10 text-muted">Elige un elemento del manuscrito o crea uno con el botón +.</p>;

  const binderPanel = <Binder nodes={nodes} selected={selected} actions={actions} editable />;
  const inspectorPanel = node && (
    <Inspector node={node} nodes={nodes} editable onPatch={(p) => patch([{ id: node.id, patch: p }])}
      history={<History key={node.id} node={node} editable refresh={versionTick} onRestore={restoreVersion}
        onSnapshot={async (label) => addVersion(await storedNode(node.id), "manual", label)} />}
      assistant={<Assistant key={node.id} projectId={projectId} node={node} nodes={alive(nodes)} language={project.meta.language}
        references={references} knowledge={knowledge} getEditor={() => editorRef.current}
        onBeforeApply={async () => addVersion(await storedNode(node.id), "ai")}
        onKeep={(title, body) => saveKnowledge(makeEntry(projectId, "note", title, body, ["ia"]))} />} />
  );
  const textPanel = (
    <div className="flex h-full flex-col bg-page">
      <div className="flex items-center gap-2 px-3 py-1.5">
        {!focus && <IconButton label="Mostrar u ocultar el árbol (Ctrl+\)" onClick={() => (narrow ? setDrawer("binder") : setPanels((p) => ({ ...p, binder: !p.binder })))}><PanelLeft size={15} /></IconButton>}
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{node?.title ?? "Sin documento"}</h1>
        <IconButton label={focus ? "Salir del modo sin distracciones" : "Modo sin distracciones (Ctrl+Mayús+F)"} onClick={() => setFocus((f) => !f)}>
          {focus ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </IconButton>
        {!focus && <IconButton label="Mostrar u ocultar el inspector (Ctrl+.)" onClick={() => (narrow ? setDrawer("inspector") : setPanels((p) => ({ ...p, inspector: !p.inspector })))}><PanelRight size={15} /></IconButton>}
      </div>
      <div className="min-h-0 flex-1">{editorArea}</div>
    </div>
  );

  return (
    <div className="flex h-dvh flex-col">
      {!focus && (
        <header className="topbar">
          <Link href="/" className="font-serif font-semibold whitespace-nowrap">ARCWriter Studio</Link>
          <span className="truncate text-muted max-md:hidden">{project.title}</span>
          <span className="flex-1" />
          <button type="button" className="save-state" data-state={state} onClick={() => void flushAll()}><span role="status">{SAVE_LABEL[state]}</span></button>
          {!supabase && <span className="chip" title="Los datos viven solo en este navegador. Exporta copias con regularidad.">Modo local</span>}
          <span className="tabular-nums whitespace-nowrap">{totalWords.toLocaleString("es")} palabras</span>
          <IconButton label="Buscar (Ctrl+K)" onClick={() => setPalette(true)}><Search size={16} /></IconButton>
          {supabase && <IconButton label="Compartir" onClick={() => setSharing(true)}><Users size={16} /></IconButton>}
          <IconButton label="Publicar el libro" onClick={() => setPublishing(true)}><BookUp size={16} /></IconButton>
          <IconButton label="Exportar copia del proyecto" onClick={exportBackup}><Download size={16} /></IconButton>
          <ThemeButton />
        </header>
      )}
      {sharing && <Share projectId={projectId} onClose={() => setSharing(false)} />}
      <Publish open={publishing} onClose={() => setPublishing(false)} load={bookSource} />
      {!focus && <Spine nodes={nodes} selected={selected} onSelect={select} />}
      {error && <p role="alert" className="border-b border-line px-4 py-1 text-danger">{error}</p>}
      <div className="flex min-h-0 flex-1">
        {!focus && (
          <nav className="rail" aria-label="Módulos">
            {nav("manuscript", "Manuscrito", BookOpen)}
            {nav("planning", "Planificación", CalendarRange)}
            {nav("library", "Biblioteca", FolderOpen)}
            {nav("references", "Referencias", Library)}
            {nav("knowledge", "Conocimiento", BrainCircuit)}
            {nav("dashboard", "Métricas", LayoutDashboard)}
            {nav("settings", "Datos del proyecto", Settings)}
            {nav("trash", "Papelera", Trash2)}
          </nav>
        )}
        <main className="min-w-0 flex-1">
          {view === "manuscript" && narrow && (
            <div className="flex h-full flex-col">
              {drawer && <Button variant="outline" className="m-2" onClick={() => setDrawer(null)}>Volver al texto</Button>}
              {drawer === "binder" && <div className="min-h-0 flex-1 overflow-auto bg-desk">{binderPanel}</div>}
              {drawer === "inspector" && <div className="min-h-0 flex-1 overflow-auto bg-desk">{inspectorPanel}</div>}
              {/* El texto sigue montado para no perder el cursor ni el historial de deshacer. */}
              <div className={drawer ? "hidden" : "min-h-0 flex-1"}>{textPanel}</div>
            </div>
          )}
          {view === "manuscript" && !narrow && (
            <Group orientation="horizontal" className="h-full">
              {!focus && panels.binder && (
                <>
                  <Panel id="binder" defaultSize="260px" minSize="180px" maxSize="45%" className="bg-desk">
                    {binderPanel}
                  </Panel>
                  <Separator className="separator" />
                </>
              )}
              <Panel id="editor" minSize="320px">
                {textPanel}
              </Panel>
              {!focus && panels.inspector && node && (
                <>
                  <Separator className="separator" />
                  <Panel id="inspector" defaultSize="280px" minSize="220px" maxSize="45%" className="bg-desk">
                    {inspectorPanel}
                  </Panel>
                </>
              )}
            </Group>
          )}
          {view === "planning" && (
            <Planning nodes={nodes} onOpen={select} onPatch={(id, p) => patch([{ id, patch: p }])}
              onMove={(id, target, place) => patch(move(nodes, id, target, place))} />
          )}
          {view === "library" && (
            <ResearchLibrary projectId={projectId} references={references} onSaveReferences={saveReferences}
              target={node && { id: node.id, title: node.title }} onInsertQuote={insertQuote} />
          )}
          {view === "knowledge" && <Knowledge projectId={projectId} entries={knowledge} onSave={saveKnowledge} />}
          {view === "references" && (
            <References projectId={projectId} title={project.title} references={references} citations={citations} nodes={alive(nodes)} onSave={saveReferences}
              bibliography={bibliography.length > 0 && (
                <section className="mt-4">
                  <h3 className="mb-2 text-sm font-semibold">Bibliografía citada, estilo {project.meta.citationStyle}</h3>
                  <div className="bibliography font-serif" ref={(el) => el?.replaceChildren(...bibliography.map(safeHtml))} />
                  <p className="mt-3 text-xs text-muted">Formato: citeproc-js, © Frank Bennett. Estilos y locales CSL: citationstyles.org (CC BY-SA 3.0).</p>
                </section>
              )} />
          )}
          {view === "dashboard" && <Dashboard project={project} nodes={nodes} onSelect={select} />}
          {view === "settings" && (
            <div className="h-full overflow-auto"><div className="mx-auto max-w-2xl p-6">
              <h2 className="mb-4 font-serif text-2xl font-semibold">Datos del proyecto</h2>
              <MetaForm initial={project} submitLabel="Guardar cambios" onSubmit={async (title, meta) => {
                await getRepository().updateProject(project.id, { title, meta });
                setProject({ ...project, title, meta });
              }} />
            </div></div>
          )}
          {view === "trash" && (
            <div className="h-full overflow-auto"><div className="mx-auto max-w-2xl p-6">
              <h2 className="mb-4 font-serif text-2xl font-semibold">Papelera</h2>
              {trashRoots(nodes).length === 0 && <p className="text-muted">La papelera está vacía. Lo que elimines del manuscrito aparecerá aquí.</p>}
              <ul>
                {trashRoots(nodes).map((n) => (
                  <li key={n.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
                    <span>{n.title} <span className="text-xs text-muted">eliminado el {new Date(n.deletedAt!).toLocaleString("es")}</span></span>
                    <Button variant="outline" onClick={() => patch(restore(nodes, n.id))}>Restaurar</Button>
                  </li>
                ))}
              </ul>
            </div></div>
          )}
        </main>
      </div>
      <Palette open={palette} onClose={() => setPalette(false)} nodes={alive(nodes)} actions={paletteActions} onSelect={select} />
      <Dialog open={!!conflict} onClose={() => {}} title="El documento cambió en otro lugar">
        <p className="mb-4">Otra pestaña o persona guardó «{conflict?.current.title}». Elige qué versión conservar. Antes puedes descargar la tuya.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => conflict && download("mi-version.json", JSON.stringify(conflict.mine, null, 2))}>Descargar mi versión</Button>
          <Button variant="outline" onClick={() => void resolveConflict(false)}>Usar la versión guardada</Button>
          <Button variant="primary" onClick={() => void resolveConflict(true)}>Reemplazar con la mía</Button>
        </div>
      </Dialog>
    </div>
  );
}
