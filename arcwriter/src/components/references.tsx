"use client";
import { useState } from "react";
import { lookupDoi, searchWorks } from "@/citation/crossref";
import { parseReferences, toBibtex } from "@/citation/import";
import type { Citation } from "@/domain/citations";
import { CSL_TYPES, dedupe, describe, duplicateIds, isDoi, makeReference } from "@/domain/references";
import type { CslItem, DocNode, Reference } from "@/domain/types";
import { download, slug } from "./download";
import { Button, Dialog, Field } from "./ui";

const SOURCE: Record<Reference["source"], string> = {
  manual: "Escrita a mano", bibtex: "Importada de BibTeX", ris: "Importada de RIS",
  "csl-json": "Importada de CSL JSON", crossref: "Datos de Crossref",
};
type Filter = "all" | "cited" | "uncited" | "duplicates" | "deleted";

export function References({ projectId, title, references, citations, nodes, bibliography, onSave }: {
  projectId: string; title: string; references: Reference[]; citations: Citation[]; nodes: DocNode[];
  bibliography: React.ReactNode; onSave(refs: Reference[]): Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [dialog, setDialog] = useState<"import" | "crossref" | null>(null);
  const [editing, setEditing] = useState<Reference | "new" | null>(null);
  const [message, setMessage] = useState("");

  const live = references.filter((r) => !r.deletedAt);
  const citedIn = new Map<string, Set<string>>();
  for (const c of citations) for (const i of c.items) {
    const node = nodes.find((n) => n.id === c.nodeId);
    if (node) citedIn.set(i.id, (citedIn.get(i.id) ?? new Set()).add(node.title));
  }
  const dupes = duplicateIds(references);
  const orphans = citations.filter((c) => c.items.some((i) => !live.some((r) => r.id === i.id))).length;
  const shown = (filter === "deleted" ? references.filter((r) => r.deletedAt) : live)
    .filter((r) => filter !== "cited" || citedIn.has(r.id))
    .filter((r) => filter !== "uncited" || !citedIn.has(r.id))
    .filter((r) => filter !== "duplicates" || dupes.has(r.id))
    .filter((r) => `${describe(r.csl)} ${r.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => describe(a.csl).localeCompare(describe(b.csl), "es"));

  async function add(items: CslItem[], source: Reference["source"]) {
    const { fresh, repeated } = dedupe(references, items.map((i) => makeReference(projectId, i, source)));
    await onSave(fresh);
    setMessage(`${fresh.length} añadidas${repeated.length ? `, ${repeated.length} omitidas porque ya estaban` : ""}.`);
  }
  const touch = (r: Reference, patch: Partial<Reference>) =>
    onSave([{ ...r, ...patch, updatedAt: new Date().toISOString() }]).catch((e: Error) => setMessage(e.message));

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-3xl p-6 grid gap-4">
        <h2 className="font-serif text-2xl font-semibold">Referencias</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setDialog("import")}>Importar</Button>
          <Button variant="outline" onClick={() => setDialog("crossref")}>Buscar en Crossref</Button>
          <Button variant="outline" onClick={() => setEditing("new")}>Añadir a mano</Button>
          <Button variant="outline" disabled={!live.length} onClick={() =>
            void toBibtex(live.map((r) => r.csl)).then((t) => download(`${slug(title)}.bib`, t, "text/plain"))}>Exportar BibTeX</Button>
          <Button variant="outline" disabled={!live.length} onClick={() =>
            download(`${slug(title)}.csl.json`, JSON.stringify(live.map((r) => r.csl), null, 2))}>Exportar CSL JSON</Button>
        </div>
        <p role="status" className="text-muted">{message}</p>
        {orphans > 0 && <p role="alert" className="text-danger">Hay {orphans} cita(s) que apuntan a una referencia eliminada. Restáurala o quita la cita.</p>}
        <div className="flex gap-2">
          <input className="input" aria-label="Filtrar la biblioteca" placeholder="Filtrar por autor, título o etiqueta" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select className="input !w-auto" aria-label="Mostrar" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            <option value="all">Todas ({live.length})</option>
            <option value="cited">Citadas</option>
            <option value="uncited">Sin citar</option>
            <option value="duplicates">Posibles duplicados ({dupes.size})</option>
            <option value="deleted">Eliminadas</option>
          </select>
        </div>
        {!live.length && filter !== "deleted" && <p className="text-muted">Todavía no hay referencias. Importa un archivo BibTeX o RIS, o añade una a mano.</p>}
        <ul aria-label="Biblioteca">
          {shown.map((r) => (
            <li key={r.id} className="border-b border-line py-3">
              <p className="font-serif text-base">{describe(r.csl)}</p>
              <p className="text-xs text-muted">
                {CSL_TYPES[r.csl.type] ?? r.csl.type}. {SOURCE[r.source]}. {citedIn.has(r.id) ? `Citada en: ${[...citedIn.get(r.id)!].join(", ")}` : "Sin citar"}
                {r.tags.length > 0 && `. Etiquetas: ${r.tags.join(", ")}`}
              </p>
              {r.csl.DOI && isDoi(r.csl.DOI) && <a className="link text-xs" href={`https://doi.org/${r.csl.DOI}`} target="_blank" rel="noreferrer">{r.csl.DOI}</a>}
              <div className="mt-1 flex gap-1">
                {r.deletedAt ? <Button variant="outline" onClick={() => void touch(r, { deletedAt: null })}>Restaurar</Button> : (
                  <>
                    <Button onClick={() => setEditing(r)} aria-label={`Editar ${r.csl.title}`}>Editar</Button>
                    <Button onClick={() => void touch(r, { deletedAt: new Date().toISOString() })} aria-label={`Eliminar ${r.csl.title}`}>Eliminar</Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
        {bibliography}
      </div>
      {dialog === "import" && <ImportDialog onClose={() => setDialog(null)} onAdd={add} />}
      {dialog === "crossref" && <CrossrefDialog onClose={() => setDialog(null)} onAdd={add} />}
      {editing && (
        <EditDialog reference={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSave={async (csl, tags, notes) => {
            if (editing === "new") {
              const ref = { ...makeReference(projectId, csl, "manual", tags), notes };
              await onSave([ref]);
              setMessage("Referencia añadida.");
            } else {
              await onSave([{ ...editing, csl, tags, notes, updatedAt: new Date().toISOString(),
                // Si se cambian los datos bibliográficos, ya no son los del registro consultado.
                source: JSON.stringify(csl) === JSON.stringify(editing.csl) ? editing.source : "manual" }]);
              setMessage("Referencia guardada.");
            }
            setEditing(null);
          }} />
      )}
    </div>
  );
}

function ImportDialog({ onClose, onAdd }: { onClose(): void; onAdd(items: CslItem[], source: Reference["source"]): Promise<void> }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  async function submit() {
    try {
      const { format, items } = await parseReferences(text);
      await onAdd(items, format);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog open onClose={onClose} title="Importar referencias">
      <div className="grid gap-3">
        <Field label="Archivo .bib, .ris o .json">
          <input type="file" accept=".bib,.ris,.json,text/plain,application/json" onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (f.size > 5 * 1024 * 1024) return setError("El archivo supera los 5 MB.");
            void f.text().then(setText);
          }} />
        </Field>
        <Field label="O pega aquí BibTeX, RIS o CSL JSON">
          <textarea className="input font-mono" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <Button variant="primary" disabled={!text.trim()} onClick={() => void submit()}>Importar referencias</Button>
      </div>
    </Dialog>
  );
}

function CrossrefDialog({ onClose, onAdd }: { onClose(): void; onAdd(items: CslItem[], source: Reference["source"]): Promise<void> }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CslItem[] | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setStatus("");
    try { await task(); } catch (e) { setStatus((e as Error).message); }
    setBusy(false);
  }
  return (
    <Dialog open onClose={onClose} title="Buscar en Crossref">
      <form className="flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        void run(async () => setResults(isDoi(query) ? [await lookupDoi(query)] : await searchWorks(query)));
      }}>
        <input className="input" autoFocus aria-label="DOI, título o autor" placeholder="DOI, título o autor" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button type="submit" variant="primary" disabled={busy || !query.trim()}>{busy ? "Buscando…" : "Buscar"}</Button>
      </form>
      <p className="mt-2 text-xs text-muted">La consulta se envía a api.crossref.org. No se envía tu manuscrito. Comprueba que el resultado sea la obra que buscas.</p>
      {status && <p role="status" className="mt-2">{status}</p>}
      {results?.length === 0 && <p className="mt-2 text-muted">Sin resultados.</p>}
      <ul className="mt-2">
        {results?.map((item, i) => (
          <li key={i} className="flex items-start gap-3 border-b border-line py-2">
            <span className="min-w-0 flex-1">{describe(item)}<span className="block text-xs text-muted">{String(item["container-title"] ?? item.publisher ?? "")} {item.DOI}</span></span>
            <Button variant="outline" disabled={busy} onClick={() => void run(async () => { await onAdd([item], "crossref"); setStatus(`«${item.title}» procesada.`); })}>Añadir</Button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function EditDialog({ reference, onClose, onSave }: {
  reference: Reference | null; onClose(): void; onSave(csl: CslItem, tags: string[], notes: string): Promise<void>;
}) {
  const csl = reference?.csl ?? { type: "article-journal" };
  const [error, setError] = useState("");
  const text = (key: string) => String(csl[key] ?? "");
  const authors = (csl.author ?? []).map((a) => a.literal ?? [a.family, a.given].filter(Boolean).join(", ")).join("\n");
  const fields: [string, string][] = [
    ["container-title", "Revista o libro contenedor"], ["publisher", "Editorial"], ["volume", "Volumen"],
    ["issue", "Número"], ["page", "Páginas"], ["edition", "Edición"], ["DOI", "DOI"], ["URL", "URL"],
  ];
  return (
    <Dialog open onClose={onClose} title={reference ? "Editar referencia" : "Nueva referencia"}>
      <form className="grid grid-cols-2 gap-3" onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const value = (k: string) => String(data.get(k) ?? "").trim();
        const next: CslItem = { ...csl, type: value("type"), title: value("title") };
        for (const [key] of fields) {
          if (value(key)) next[key] = value(key);
          else delete next[key];
        }
        const people = value("authors").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
          const [family, given] = l.split(",").map((s) => s.trim());
          return given ? { family: family!, given } : { literal: l };
        });
        if (people.length) next.author = people;
        else delete next.author;
        const year = value("year");
        // Si el año no cambia se conservan mes y día.
        if (year !== String(csl.issued?.["date-parts"]?.[0]?.[0] ?? "")) {
          if (year) next.issued = { "date-parts": [[Number(year)]] };
          else delete next.issued;
        }
        onSave(next, value("tags").split(",").map((t) => t.trim()).filter(Boolean), value("notes")).catch((err: Error) => setError(err.message));
      }}>
        <Field label="Tipo">
          <select className="input" name="type" defaultValue={csl.type}>
            {Object.entries({ ...CSL_TYPES, ...(CSL_TYPES[csl.type] ? {} : { [csl.type]: csl.type }) }).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Año"><input className="input" name="year" inputMode="numeric" pattern="\d{4}" defaultValue={String(csl.issued?.["date-parts"]?.[0]?.[0] ?? "")} /></Field>
        <Field label="Título de la obra" wide><input className="input" name="title" required defaultValue={csl.title} /></Field>
        <Field label="Autores, uno por línea: Apellidos, Nombre" wide><textarea className="input" name="authors" rows={3} defaultValue={authors} /></Field>
        {fields.map(([key, label]) => <Field key={key} label={label}><input className="input" name={key} defaultValue={text(key)} /></Field>)}
        <Field label="Etiquetas o colecciones, separadas por comas" wide><input className="input" name="tags" defaultValue={reference?.tags.join(", ")} /></Field>
        <Field label="Notas" wide><textarea className="input" name="notes" rows={2} defaultValue={reference?.notes} /></Field>
        {error && <p role="alert" className="col-span-full text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="col-span-full">Guardar referencia</Button>
      </form>
    </Dialog>
  );
}
