"use client";
import { BookOpen, Download, LayoutDashboard, Maximize2, Minimize2, PanelLeft, PanelRight, Search, Settings, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { browserDrafts, createAutosaver, type SaveState } from "@/data/autosave";
import { getRepository, supabase } from "@/data/client";
import { dayKey } from "@/domain/activity";
import { toBackup } from "@/domain/backup";
import { makeNode, newId } from "@/domain/factory";
import { alive, duplicate, flatten, move, nextPosition, restore, trash, trashRoots, type Patch } from "@/domain/tree";
import { NODE_KINDS, type DocNode, type NodeKind, type Project } from "@/domain/types";
import { Binder, type BinderActions } from "./binder";
import { Dashboard } from "./dashboard";
import { download, slug } from "./download";
import Editor from "./editor/editor";
import { Inspector } from "./inspector";
import { MetaForm } from "./meta-form";
import { Palette } from "./palette";
import { Spine } from "./spine";
import { ThemeButton, useTheme } from "./theme";
import { Button, Dialog, IconButton } from "./ui";

type View = "manuscript" | "dashboard" | "settings" | "trash";
const SAVE_LABEL: Record<SaveState, string> = {
  saved: "Guardado", dirty: "Sin guardar", saving: "Guardando…", error: "No se pudo guardar. Reintentar", conflict: "Conflicto de versiones",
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

  const load = useCallback(async () => {
    const repo = getRepository();
    const p = await repo.getProject(projectId);
    if (!p || p.deletedAt) throw new Error("El proyecto no existe o no tienes acceso.");
    const list = await repo.listNodes(projectId);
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

  const flushAll = useCallback(() => Promise.all([...savers.current.values()].map((s) => s.flush())), []);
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

  /** Cambios de estructura: se ven al instante; si fallan, se recarga lo guardado. */
  async function persist(change: (list: DocNode[]) => DocNode[], write: () => Promise<void>) {
    setNodes(change);
    try {
      await write();
      setError("");
    } catch (e) {
      setError((e as Error).message);
      await load().catch(() => {});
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

  const select = (id: string) => { setSelected(id); setView("manuscript"); };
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
        repo: getRepository(), drafts: browserDrafts, node: target,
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
  const draft = node ? browserDrafts.get(node.id) : null;
  const initialContent = draft?.content ?? node?.content;
  useEffect(() => {
    if (!node) return;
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
    const list = await getRepository().listNodes(projectId);
    download(`${slug(project.title)}.arcwriter.json`, toBackup(project, list));
  }).catch((e: Error) => setError(e.message));

  const state = (node && states[node.id]) || (unsaved ? "dirty" : "saved");
  const paletteActions = [
    { label: "Nuevo capítulo", run: () => create("chapter", null) },
    { label: "Ver métricas", run: () => setView("dashboard") },
    { label: "Datos del proyecto", run: () => setView("settings") },
    { label: "Cambiar tema", run: cycle },
    { label: "Modo sin distracciones", run: () => { setFocus(true); setView("manuscript"); } },
    { label: "Exportar copia del proyecto", run: exportBackup },
  ];
  const nav = (v: View, label: string, Icon: typeof BookOpen) => (
    <button type="button" className="rail-btn" aria-current={view === v ? "page" : undefined} title={label} aria-label={label} onClick={() => setView(v)}>
      <Icon size={18} />
    </button>
  );
  const editorArea = node ? (
    <Editor key={`${node.id}:${generation}`} content={initialContent!} editable onChange={(c) => saverFor(node).change(c)} />
  ) : <p className="p-10 text-muted">Elige un elemento del manuscrito o crea uno con el botón +.</p>;

  return (
    <div className="flex h-dvh flex-col">
      {!focus && (
        <header className="topbar">
          <Link href="/" className="font-serif font-semibold whitespace-nowrap">ARCWriter Studio</Link>
          <span className="truncate text-muted max-md:hidden">{project.title}</span>
          <span className="flex-1" />
          <button type="button" role="status" className="save-state" data-state={state} onClick={() => void flushAll()}>{SAVE_LABEL[state]}</button>
          {!supabase && <span className="chip" title="Los datos viven solo en este navegador. Exporta copias con regularidad.">Modo local</span>}
          <span className="tabular-nums whitespace-nowrap">{totalWords.toLocaleString("es")} palabras</span>
          <IconButton label="Buscar (Ctrl+K)" onClick={() => setPalette(true)}><Search size={16} /></IconButton>
          <IconButton label="Exportar copia del proyecto" onClick={exportBackup}><Download size={16} /></IconButton>
          <ThemeButton />
        </header>
      )}
      {!focus && <Spine nodes={nodes} selected={selected} onSelect={select} />}
      {error && <p role="alert" className="border-b border-line px-4 py-1 text-danger">{error}</p>}
      <div className="flex min-h-0 flex-1">
        {!focus && (
          <nav className="rail" aria-label="Módulos">
            {nav("manuscript", "Manuscrito", BookOpen)}
            {nav("dashboard", "Métricas", LayoutDashboard)}
            {nav("settings", "Datos del proyecto", Settings)}
            {nav("trash", "Papelera", Trash2)}
          </nav>
        )}
        <main className="min-w-0 flex-1">
          {view === "manuscript" && (
            <Group orientation="horizontal" className="h-full">
              {!focus && panels.binder && (
                <>
                  <Panel id="binder" defaultSize="260px" minSize="180px" maxSize="45%" className="bg-desk">
                    <Binder nodes={nodes} selected={selected} actions={actions} editable />
                  </Panel>
                  <Separator className="separator" />
                </>
              )}
              <Panel id="editor" minSize="320px">
                <div className="flex h-full flex-col bg-page">
                  <div className="flex items-center gap-2 px-3 py-1.5">
                    {!focus && <IconButton label="Mostrar u ocultar el árbol (Ctrl+\)" onClick={() => setPanels((p) => ({ ...p, binder: !p.binder }))}><PanelLeft size={15} /></IconButton>}
                    <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{node?.title ?? "Sin documento"}</h1>
                    <IconButton label={focus ? "Salir del modo sin distracciones" : "Modo sin distracciones (Ctrl+Mayús+F)"} onClick={() => setFocus((f) => !f)}>
                      {focus ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                    </IconButton>
                    {!focus && <IconButton label="Mostrar u ocultar el inspector (Ctrl+.)" onClick={() => setPanels((p) => ({ ...p, inspector: !p.inspector }))}><PanelRight size={15} /></IconButton>}
                  </div>
                  <div className="min-h-0 flex-1">{editorArea}</div>
                </div>
              </Panel>
              {!focus && panels.inspector && node && (
                <>
                  <Separator className="separator" />
                  <Panel id="inspector" defaultSize="280px" minSize="220px" maxSize="45%" className="bg-desk">
                    <Inspector node={node} nodes={nodes} editable onPatch={(p) => patch([{ id: node.id, patch: p }])} />
                  </Panel>
                </>
              )}
            </Group>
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
