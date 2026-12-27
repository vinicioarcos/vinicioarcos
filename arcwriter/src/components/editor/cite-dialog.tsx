"use client";
import { useState } from "react";
import type { CiteItem } from "@/domain/citations";
import { describe } from "@/domain/references";
import type { Reference } from "@/domain/types";
import { Button, Dialog } from "../ui";
import { normalize } from "./commands";

export function CiteDialog({ initial, references, onClose, onSave }: {
  initial: CiteItem[]; references: Reference[]; onClose(): void; onSave(items: CiteItem[]): void;
}) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState("");
  const q = normalize(query);
  const found = references.filter((r) => !r.deletedAt && normalize(`${describe(r.csl)} ${r.tags.join(" ")}`).includes(q));
  const toggle = (id: string) =>
    setItems((list) => (list.some((i) => i.id === id) ? list.filter((i) => i.id !== id) : [...list, { id }]));
  return (
    <Dialog open onClose={onClose} title="Cita bibliográfica">
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); onSave(items); }}>
        <input className="input" autoFocus aria-label="Buscar referencia" placeholder="Buscar por autor, año, título o etiqueta"
          value={query} onChange={(e) => setQuery(e.target.value)} />
        {!references.some((r) => !r.deletedAt) && <p className="text-muted">Tu biblioteca está vacía. Añade referencias en el módulo Referencias.</p>}
        <ul className="max-h-56 overflow-auto">
          {found.map((r) => {
            const chosen = items.find((i) => i.id === r.id);
            return (
              <li key={r.id} className="flex items-center gap-2 py-1">
                <input type="checkbox" id={`c-${r.id}`} checked={!!chosen} onChange={() => toggle(r.id)} />
                <label htmlFor={`c-${r.id}`} className="min-w-0 flex-1">{describe(r.csl)}</label>
                {chosen && (
                  <input className="input !w-24" aria-label={`Páginas de ${r.csl.title}`} placeholder="Páginas" value={chosen.locator ?? ""}
                    onChange={(e) => setItems((list) => list.map((i) => (i.id === r.id ? { id: i.id, ...(e.target.value ? { locator: e.target.value } : {}) } : i)))} />
                )}
              </li>
            );
          })}
        </ul>
        <Button type="submit" variant="primary">{items.length ? "Guardar cita" : "Quitar cita"}</Button>
      </form>
    </Dialog>
  );
}
