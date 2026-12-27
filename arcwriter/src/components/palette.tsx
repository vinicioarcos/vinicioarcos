"use client";
import { Command } from "cmdk";
import { useState } from "react";
import { flatten } from "@/domain/tree";
import type { DocNode } from "@/domain/types";
import { plainText } from "@/domain/words";
import { normalize } from "./editor/commands";

export function Palette({ open, onClose, nodes, actions, onSelect }: {
  open: boolean; onClose(): void; nodes: DocNode[];
  actions: { label: string; run(): void }[]; onSelect(id: string): void;
}) {
  const [query, setQuery] = useState("");
  const q = normalize(query.trim());
  const run = (fn: () => void) => () => { onClose(); setQuery(""); fn(); };
  const hits = !open ? [] : flatten(nodes).flatMap(({ node }) => {
    const body = plainText(node.content).replace(/\n/g, " ");
    const at = q.length > 1 ? normalize(body).indexOf(q) : -1;
    if (q && !normalize(node.title).includes(q) && at < 0) return [];
    return [{ node, excerpt: at >= 0 ? `…${body.slice(Math.max(0, at - 30), at + 60)}…` : "" }];
  });
  return (
    <Command.Dialog open={open} onOpenChange={(o) => !o && onClose()} label="Buscar y ejecutar" shouldFilter={false}
      overlayClassName="overlay" contentClassName="dialog palette">
      <Command.Input value={query} onValueChange={setQuery} className="input" placeholder="Buscar en el manuscrito o ejecutar una acción" />
      <Command.List className="mt-2 max-h-80 overflow-auto">
        <Command.Empty className="p-3 text-muted">Sin resultados.</Command.Empty>
        {actions.filter((a) => normalize(a.label).includes(q)).map((a) => (
          <Command.Item key={a.label} value={`a:${a.label}`} className="menu-item" onSelect={run(a.run)}>{a.label}</Command.Item>
        ))}
        {hits.map(({ node, excerpt }) => (
          <Command.Item key={node.id} value={node.id} className="menu-item" onSelect={run(() => onSelect(node.id))}>
            <span>{node.title}{excerpt && <span className="block truncate text-xs text-muted">{excerpt}</span>}</span>
          </Command.Item>
        ))}
      </Command.List>
    </Command.Dialog>
  );
}
