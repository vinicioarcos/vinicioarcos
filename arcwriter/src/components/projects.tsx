"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getRepository, supabase } from "@/data/client";
import { demoProject } from "@/demo/econometria";
import { fromBackup } from "@/domain/backup";
import { defaultMeta, makeProject, starterNodes } from "@/domain/factory";
import type { Project } from "@/domain/types";
import { MetaForm } from "./meta-form";
import { ThemeButton } from "./theme";
import { Button, Dialog } from "./ui";

export function Projects() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(() => getRepository().listProjects().then(setProjects, (e: Error) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await task(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  const open = async (data: ReturnType<typeof fromBackup>) => {
    const repo = getRepository();
    await repo.createProject(data.project, data.nodes);
    await repo.putReferences(data.references);
    await repo.addVersions(data.versions);
    router.push(`/proyecto/${data.project.id}`);
  };
  const setDeleted = (p: Project, deletedAt: string | null) =>
    run(async () => { await getRepository().updateProject(p.id, { deletedAt }); await load(); });

  const active = projects?.filter((p) => !p.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) ?? [];
  const deleted = projects?.filter((p) => p.deletedAt) ?? [];

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <header className="mb-8 flex items-center gap-3">
        <h1 className="flex-1 font-serif text-3xl font-semibold">Mis manuscritos</h1>
        <ThemeButton />
        {supabase && <Button onClick={() => void supabase!.auth.signOut()}>Cerrar sesión</Button>}
      </header>
      {!supabase && <p className="mb-6 text-sm text-muted">Modo local: no hay cuentas y los datos viven solo en este navegador. Exporta copias con regularidad.</p>}
      <div className="mb-6 flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy} onClick={() => setCreating(true)}>Nuevo proyecto</Button>
        <Button variant="outline" disabled={busy} onClick={() => void run(() => open({ ...demoProject(), versions: [] }))}>Crear el libro de demostración</Button>
        <Button variant="outline" disabled={busy} onClick={() => file.current?.click()}>Importar una copia</Button>
        <input ref={file} type="file" hidden accept="application/json,.json" aria-label="Archivo de copia" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          void run(async () => {
            if (f.size > 20 * 1024 * 1024) throw new Error("La copia supera los 20 MB.");
            let data;
            try { data = fromBackup(await f.text()); } catch { throw new Error("El archivo no es una copia válida de ARCWriter."); }
            await open(data);
          });
        }} />
      </div>
      {error && <p role="alert" className="mb-4 text-danger">{error}</p>}
      {projects === null && !error && <p className="text-muted">Cargando…</p>}
      {projects && active.length === 0 && <p className="text-muted">Aún no tienes manuscritos. Crea uno o abre el libro de demostración para probar el editor.</p>}
      <ul className="border-t border-line">
        {active.map((p) => (
          <li key={p.id} className="flex items-center gap-3 border-b border-line py-4">
            <Link href={`/proyecto/${p.id}`} className="min-w-0 flex-1">
              <span className="block font-serif text-lg font-semibold">{p.title}</span>
              <span className="text-sm text-muted">{p.meta.type}. Actualizado el {new Date(p.updatedAt).toLocaleDateString("es")}</span>
            </Link>
            <Button onClick={() => void setDeleted(p, new Date().toISOString())} aria-label={`Eliminar ${p.title}`}>Eliminar</Button>
          </li>
        ))}
      </ul>
      {deleted.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-muted">Proyectos eliminados ({deleted.length})</summary>
          <ul>
            {deleted.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2">
                <span>{p.title}</span><Button variant="outline" onClick={() => void setDeleted(p, null)}>Restaurar</Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} title="Nuevo proyecto">
        <MetaForm initial={{ title: "", meta: defaultMeta() }} submitLabel="Crear proyecto" onSubmit={async (title, meta) => {
          const project = makeProject(title, meta);
          await open({ project, nodes: starterNodes(project.id), references: [], versions: [] });
        }} />
      </Dialog>
    </main>
  );
}
