"use client";
import { DndContext, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragMoveEvent } from "@dnd-kit/core";
import { ChevronDown, ChevronRight, MoreHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import { childrenOf, type DropPlace } from "@/domain/tree";
import { NODE_KINDS, STATUSES, type DocNode, type NodeKind } from "@/domain/types";
import { IconButton, Menu, type MenuItem } from "./ui";

export interface BinderActions {
  select(id: string): void;
  create(kind: NodeKind, parentId: string | null): void;
  rename(id: string, title: string): void;
  duplicate(id: string): void;
  remove(id: string): void;
  move(id: string, targetId: string, place: DropPlace): void;
}

type Hover = { id: string; place: DropPlace } | null;

export function Binder({ nodes, selected, actions, editable }:
  { nodes: DocNode[]; selected: string | null; actions: BinderActions; editable: boolean }) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const [hover, setHover] = useState<Hover>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  function onDragMove({ over, active, activatorEvent, delta }: DragMoveEvent) {
    if (!over || over.id === active.id) return setHover(null);
    const y = (activatorEvent as PointerEvent).clientY + delta.y;
    const ratio = (y - over.rect.top) / over.rect.height;
    setHover({ id: String(over.id), place: ratio < 0.3 ? "before" : ratio > 0.7 ? "after" : "inside" });
  }

  function itemsFor(node: DocNode): MenuItem[] {
    const siblings = childrenOf(nodes, node.parentId);
    const i = siblings.findIndex((n) => n.id === node.id);
    const prev = siblings[i - 1];
    const next = siblings[i + 1];
    const parent = nodes.find((n) => n.id === node.parentId);
    const childKind: NodeKind = node.kind === "part" ? "chapter" : node.kind === "section" ? "subsection" : "section";
    return [
      { label: `Nuevo elemento dentro (${NODE_KINDS[childKind].toLowerCase()})`, run: () => actions.create(childKind, node.id) },
      { label: "Renombrar", run: () => setTimeout(() => setRenaming(node.id), 0) },
      { label: "Duplicar", run: () => actions.duplicate(node.id) },
      "separator",
      ...(prev ? [
        { label: "Subir", run: () => actions.move(node.id, prev.id, "before") },
        { label: `Anidar en «${prev.title}»`, run: () => actions.move(node.id, prev.id, "inside") },
      ] : []),
      ...(next ? [{ label: "Bajar", run: () => actions.move(node.id, next.id, "after") }] : []),
      ...(parent ? [{ label: "Sacar un nivel", run: () => actions.move(node.id, parent.id, "after") }] : []),
      "separator",
      { label: "Mover a la papelera", danger: true, run: () => actions.remove(node.id) },
    ];
  }

  const rows = (parentId: string | null, depth: number): React.ReactNode =>
    childrenOf(nodes, parentId).map((node) => {
      const kids = childrenOf(nodes, node.id).length > 0;
      const open = !closed.has(node.id);
      return (
        <li key={node.id} role="treeitem" aria-expanded={kids ? open : undefined} aria-selected={node.id === selected}>
          <Row node={node} depth={depth} selected={node.id === selected} drop={hover?.id === node.id ? hover.place : null} editable={editable}>
            {kids ? (
              <button type="button" className="shrink-0 text-muted" aria-label={open ? "Contraer" : "Expandir"}
                onClick={() => setClosed((s) => { const n = new Set(s); if (open) n.add(node.id); else n.delete(node.id); return n; })}>
                {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
            ) : <span className="w-3.5 shrink-0" />}
            <span className={`status-mark status-${node.status}`} title={STATUSES[node.status]} />
            {renaming === node.id ? (
              <input className="input !py-0 min-w-0 flex-1" autoFocus defaultValue={node.title} aria-label="Nuevo nombre"
                onFocus={(e) => e.target.select()}
                onBlur={(e) => { setRenaming(null); const v = e.target.value.trim(); if (v && v !== node.title) actions.rename(node.id, v); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") { e.currentTarget.value = node.title; e.currentTarget.blur(); }
                }} />
            ) : (
              <button type="button" className="min-w-0 flex-1 truncate text-left"
                onClick={() => actions.select(node.id)}
                onDoubleClick={() => editable && setRenaming(node.id)}
                onKeyDown={(e) => { if (e.key === "F2" && editable) setRenaming(node.id); }}>
                {node.title}
              </button>
            )}
            {editable && <Menu trigger={<button type="button" className="row-more" aria-label={`Acciones de ${node.title}`}><MoreHorizontal size={14} /></button>} items={itemsFor(node)} />}
          </Row>
          {kids && open && <ul role="group">{rows(node.id, depth + 1)}</ul>}
        </li>
      );
    });

  return (
    <nav className="flex h-full flex-col" aria-label="Manuscrito">
      <div className="flex items-center justify-between px-3 py-2">
        <h2 className="text-sm font-semibold">Manuscrito</h2>
        {editable && (
          <Menu trigger={<IconButton label="Añadir elemento"><Plus size={15} /></IconButton>}
            items={(Object.entries(NODE_KINDS) as [NodeKind, string][]).map(([kind, label]) => ({ label, run: () => actions.create(kind, null) }))} />
        )}
      </div>
      <DndContext id="binder" sensors={sensors} collisionDetection={pointerWithin} onDragMove={onDragMove}
        onDragCancel={() => setHover(null)}
        onDragEnd={({ active }) => { if (hover) actions.move(String(active.id), hover.id, hover.place); setHover(null); }}>
        <ul role="tree" aria-label="Estructura del manuscrito" className="min-h-0 flex-1 overflow-auto pb-6">{rows(null, 0)}</ul>
      </DndContext>
    </nav>
  );
}

function Row({ node, depth, selected, drop, editable, children }:
  { node: DocNode; depth: number; selected: boolean; drop: DropPlace | null; editable: boolean; children: React.ReactNode }) {
  const drag = useDraggable({ id: node.id, disabled: !editable });
  const target = useDroppable({ id: node.id });
  return (
    <div ref={(el) => { drag.setNodeRef(el); target.setNodeRef(el); }} {...drag.listeners}
      className="tree-row" data-selected={selected} data-drop={drop ?? undefined} data-dragging={drag.isDragging}
      style={{ paddingLeft: 8 + depth * 14 }}>
      {children}
    </div>
  );
}
