"use client";
import { useState } from "react";
import { KNOWLEDGE_KINDS, makeEntry, type KnowledgeEntry, type KnowledgeKind } from "@/domain/knowledge";
import { Button, Dialog, Field } from "./ui";

export function Knowledge({ projectId, entries, onSave }: {
  projectId: string; entries: KnowledgeEntry[]; onSave(entry: KnowledgeEntry): Promise<void>;
}) {
  const [editing, setEditing] = useState<KnowledgeEntry | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const shown = entries.filter((e) => !e.deletedAt)
    .filter((e) => `${e.title} ${e.body} ${e.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => a.title.localeCompare(b.title, "es"));
  const current = editing === "new" ? null : editing;
  const save = (entry: KnowledgeEntry) => onSave(entry).then(() => { setError(""); setEditing(null); }, (e: Error) => setError(e.message));

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto grid max-w-3xl gap-4 p-6">
        <h2 className="font-serif text-2xl font-semibold">Base de conocimiento</h2>
        <p className="text-muted">Conceptos, definiciones, variables y hallazgos de tu investigación. El asistente puede usarlos como contexto.</p>
        <div><Button variant="primary" onClick={() => setEditing("new")}>Nueva entrada</Button></div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <input className="input" aria-label="Filtrar conocimiento" placeholder="Filtrar" value={query} onChange={(e) => setQuery(e.target.value)} />
        {!shown.length && <p className="text-muted">No hay entradas todavía.</p>}
        <ul aria-label="Entradas">
          {shown.map((e) => (
            <li key={e.id} className="border-b border-line py-3">
              <p className="font-semibold">{e.title} <span className="chip">{KNOWLEDGE_KINDS[e.kind]}</span></p>
              <p className="font-serif whitespace-pre-wrap">{e.body}</p>
              {e.tags.length > 0 && <p className="text-xs text-muted">{e.tags.join(", ")}</p>}
              <Button onClick={() => setEditing(e)} aria-label={`Editar ${e.title}`}>Editar</Button>
              <Button onClick={() => void save({ ...e, deletedAt: new Date().toISOString() })} aria-label={`Eliminar ${e.title}`}>Eliminar</Button>
            </li>
          ))}
        </ul>
      </div>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={current ? "Editar entrada" : "Nueva entrada"}>
        <form className="grid gap-3" onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const fresh = makeEntry(projectId, data.get("kind") as KnowledgeKind, String(data.get("title")), String(data.get("body")),
            String(data.get("tags")).split(",").map((t) => t.trim()).filter(Boolean));
          if (!fresh.title) return setError("Escribe un título.");
          void save(current ? { ...fresh, id: current.id, createdAt: current.createdAt, referenceId: current.referenceId } : fresh);
        }}>
          <Field label="Tipo de entrada">
            <select className="input" name="kind" defaultValue={current?.kind ?? "concept"}>
              {Object.entries(KNOWLEDGE_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Nombre"><input className="input" name="title" required defaultValue={current?.title} /></Field>
          <Field label="Contenido"><textarea className="input" name="body" rows={6} defaultValue={current?.body} /></Field>
          <Field label="Etiquetas, con comas"><input className="input" name="tags" defaultValue={current?.tags.join(", ")} /></Field>
          <Button type="submit" variant="primary">Guardar entrada</Button>
        </form>
      </Dialog>
    </div>
  );
}
