"use client";
import { Tabs } from "radix-ui";
import { NODE_KINDS, STATUSES, type DocNode, type NodeKind, type NodePatch, type NodeStatus } from "@/domain/types";
import { subtreeWords } from "@/domain/tree";
import { estimatedPages, plainText } from "@/domain/words";
import { Field } from "./ui";

export function Inspector({ node, nodes, editable, onPatch, history, assistant }:
  { node: DocNode; nodes: DocNode[]; editable: boolean; onPatch(patch: NodePatch): void; history: React.ReactNode; assistant: React.ReactNode }) {
  const text = plainText(node.content);
  const total = subtreeWords(nodes, node.id);
  const stats: [string, string | number][] = [
    ["Palabras propias", node.wordCount],
    ["Con subsecciones", total],
    ["Caracteres", text.replace(/\n/g, "").length],
    ["Párrafos con texto", text.split("\n").filter((l) => l.trim()).length],
    ["Páginas estimadas", estimatedPages(total)],
    ["Lectura", `${Math.ceil(total / 220)} min`],
  ];
  // defaultValue + key: el campo no salta al teclear y se guarda al salir.
  const text_ = (field: "synopsis" | "notes", label: string) => (
    <Field label={label}>
      <textarea key={node.id} className="input" rows={14} disabled={!editable} defaultValue={node[field]}
        onBlur={(e) => e.target.value !== node[field] && onPatch({ [field]: e.target.value })} />
    </Field>
  );
  return (
    <Tabs.Root defaultValue="props" className="flex h-full flex-col" aria-label="Inspector">
      <Tabs.List className="tabs" aria-label="Secciones del inspector">
        {[["props", "Propiedades"], ["synopsis", "Sinopsis"], ["notes", "Notas"], ["stats", "Cifras"], ["history", "Historial"], ["ai", "Asistente"]].map(([v, l]) => (
          <Tabs.Trigger key={v} value={v!} className="tab">{l}</Tabs.Trigger>
        ))}
      </Tabs.List>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {/* Siempre montado: cambiar de pestaña no descarta una propuesta. */}
        <Tabs.Content value="ai" forceMount className="data-[state=inactive]:hidden">{assistant}</Tabs.Content>
        <Tabs.Content value="props" className="grid gap-3">
          <Field label="Tipo">
            <select className="input" disabled={!editable} value={node.kind} onChange={(e) => onPatch({ kind: e.target.value as NodeKind })}>
              {Object.entries(NODE_KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Estado editorial">
            <select className="input" disabled={!editable} value={node.status} onChange={(e) => onPatch({ status: e.target.value as NodeStatus })}>
              {Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Meta de palabras">
            <input key={node.id} type="number" min={0} step={100} className="input" disabled={!editable} defaultValue={node.targetWords}
              onBlur={(e) => onPatch({ targetWords: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
          </Field>
          {node.targetWords > 0 && (
            <div>
              <progress max={node.targetWords} value={Math.min(total, node.targetWords)} aria-label="Avance hacia la meta" />
              <p className="text-xs text-muted">{total.toLocaleString("es")} de {node.targetWords.toLocaleString("es")} palabras</p>
            </div>
          )}
        </Tabs.Content>
        <Tabs.Content value="history">{history}</Tabs.Content>
        <Tabs.Content value="synopsis">{text_("synopsis", "Sinopsis")}</Tabs.Content>
        <Tabs.Content value="notes">{text_("notes", "Notas privadas (no se compilan)")}</Tabs.Content>
        <Tabs.Content value="stats">
          <dl className="grid grid-cols-[1fr_auto] gap-y-2 text-sm">
            {stats.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="text-right tabular-nums">{v.toLocaleString("es")}</dd></div>)}
          </dl>
        </Tabs.Content>
      </div>
    </Tabs.Root>
  );
}
