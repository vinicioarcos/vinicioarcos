"use client";
import { DndContext, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Tabs } from "radix-ui";
import { useState } from "react";
import { dayKey } from "@/domain/activity";
import { daysBetween, timelineRange } from "@/domain/timeline";
import { childrenOf, flatten, subtreeWords, type DropPlace } from "@/domain/tree";
import { STATUSES, type DocNode, type NodePatch, type NodeStatus } from "@/domain/types";
import { IconButton } from "./ui";

interface Props {
  nodes: DocNode[];
  onPatch(id: string, patch: NodePatch): void;
  onMove(id: string, targetId: string, place: DropPlace): void;
  onOpen(id: string): void;
}

export function Planning(props: Props) {
  return (
    <Tabs.Root defaultValue="cork" className="flex h-full flex-col">
      <Tabs.List className="tabs" aria-label="Vistas de planificación">
        {[["cork", "Corcho"], ["outline", "Esquema"], ["kanban", "Kanban"], ["time", "Cronograma"]].map(([v, l]) => (
          <Tabs.Trigger key={v} value={v!} className="tab">{l}</Tabs.Trigger>
        ))}
      </Tabs.List>
      <Tabs.Content value="cork" className="min-h-0 flex-1 overflow-auto p-4"><Cork {...props} /></Tabs.Content>
      <Tabs.Content value="outline" className="min-h-0 flex-1 overflow-auto p-4"><Outline {...props} /></Tabs.Content>
      <Tabs.Content value="kanban" className="min-h-0 flex-1 overflow-auto p-4"><Kanban {...props} /></Tabs.Content>
      <Tabs.Content value="time" className="min-h-0 flex-1 overflow-auto p-4"><Timeline {...props} /></Tabs.Content>
    </Tabs.Root>
  );
}

const lifted = (t: { x: number; y: number } | null) =>
  t ? { transform: `translate(${t.x}px, ${t.y}px)`, zIndex: 5, position: "relative" as const } : undefined;

function Draggable({ id, className, children }: { id: string; className: string; children: React.ReactNode }) {
  const { setNodeRef: setDrag, listeners, transform, isDragging } = useDraggable({ id });
  const { setNodeRef: setDrop, isOver } = useDroppable({ id });
  return (
    <article ref={(el) => { setDrag(el); setDrop(el); }} {...listeners} className={className} data-over={isOver && !isDragging}
      style={lifted(transform)}>
      {children}
    </article>
  );
}

const useDrag = () => useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

function Cork({ nodes, onPatch, onMove, onOpen }: Props) {
  const [parent, setParent] = useState("");
  const sensors = useDrag();
  const parents = flatten(nodes).filter(({ node }) => childrenOf(nodes, node.id).length);
  const current = parents.some((p) => p.node.id === parent) ? parent : "";
  const cards = childrenOf(nodes, current || null);
  const end = ({ active, over }: DragEndEvent) => {
    if (!over || over.id === active.id) return;
    const from = cards.findIndex((c) => c.id === active.id);
    const to = cards.findIndex((c) => c.id === over.id);
    onMove(String(active.id), String(over.id), from < to ? "after" : "before");
  };
  return (
    <div className="grid gap-3">
      <label className="flex items-center gap-2">Tarjetas de
        <select className="input !w-auto" value={current} onChange={(e) => setParent(e.target.value)}>
          <option value="">todo el manuscrito</option>
          {parents.map(({ node }) => <option key={node.id} value={node.id}>{node.title}</option>)}
        </select>
      </label>
      <DndContext id="cork" sensors={sensors} collisionDetection={pointerWithin} onDragEnd={end}>
        <div className="cork">
          {cards.map((n, i) => (
            <Draggable key={n.id} id={n.id} className="index-card">
              <h3 className="flex items-center gap-2 font-semibold">
                <span className={`status-mark status-${n.status}`} title={STATUSES[n.status]} />
                <button type="button" className="min-w-0 truncate text-left" onClick={() => onOpen(n.id)}>{n.title}</button>
              </h3>
              <textarea key={n.synopsis} className="input my-2 resize-none" rows={4} aria-label={`Sinopsis de ${n.title}`} placeholder="Sinopsis"
                defaultValue={n.synopsis} onPointerDown={(e) => e.stopPropagation()}
                onBlur={(e) => e.target.value !== n.synopsis && onPatch(n.id, { synopsis: e.target.value })} />
              <footer className="flex items-center justify-between text-xs text-muted">
                <span>{subtreeWords(nodes, n.id)}{n.targetWords ? ` de ${n.targetWords}` : ""} palabras</span>
                <span onPointerDown={(e) => e.stopPropagation()}>
                  <IconButton label={`Adelantar ${n.title}`} disabled={i === 0} onClick={() => onMove(n.id, cards[i - 1]!.id, "before")}><ChevronLeft size={14} /></IconButton>
                  <IconButton label={`Atrasar ${n.title}`} disabled={i === cards.length - 1} onClick={() => onMove(n.id, cards[i + 1]!.id, "after")}><ChevronRight size={14} /></IconButton>
                </span>
              </footer>
            </Draggable>
          ))}
        </div>
      </DndContext>
    </div>
  );
}

function StatusSelect({ node, onPatch }: { node: DocNode; onPatch: Props["onPatch"] }) {
  return (
    <select className="input !py-0.5" aria-label={`Estado de ${node.title}`} value={node.status} onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => onPatch(node.id, { status: e.target.value as NodeStatus })}>
      {Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

function Outline({ nodes, onPatch, onOpen }: Props) {
  return (
    <table className="outline">
      <thead><tr><th>Elemento</th><th>Estado</th><th>Palabras</th><th>Meta</th><th>Responsable</th><th>Inicio</th><th>Entrega</th></tr></thead>
      <tbody>
        {flatten(nodes).map(({ node: n, depth }) => (
          <tr key={n.id}>
            <th scope="row" style={{ paddingLeft: 8 + depth * 16 }}><button type="button" className="text-left" onClick={() => onOpen(n.id)}>{n.title}</button></th>
            <td><StatusSelect node={n} onPatch={onPatch} /></td>
            <td className="text-right tabular-nums">{subtreeWords(nodes, n.id)}</td>
            <td><input key={n.targetWords} type="number" min={0} className="input !w-24 !py-0.5" aria-label={`Meta de ${n.title}`} defaultValue={n.targetWords}
              onBlur={(e) => { const v = Math.max(0, Math.round(Number(e.target.value) || 0)); if (v !== n.targetWords) onPatch(n.id, { targetWords: v }); }} /></td>
            <td><input key={n.assignee} className="input !w-32 !py-0.5" aria-label={`Responsable de ${n.title}`} defaultValue={n.assignee}
              onBlur={(e) => e.target.value !== n.assignee && onPatch(n.id, { assignee: e.target.value })} /></td>
            {(["startDate", "dueDate"] as const).map((field) => (
              <td key={field}><input type="date" className="input !py-0.5" aria-label={`${field === "startDate" ? "Inicio" : "Entrega"} de ${n.title}`}
                value={n[field]} onChange={(e) => onPatch(n.id, { [field]: e.target.value })} /></td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Column({ status, children }: { status: NodeStatus; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return <section ref={setNodeRef} className="column" data-over={isOver} aria-label={STATUSES[status]}>{children}</section>;
}

function Card({ node, onPatch, onOpen }: { node: DocNode } & Pick<Props, "onPatch" | "onOpen">) {
  const { setNodeRef, listeners, transform } = useDraggable({ id: node.id });
  return (
    <article ref={setNodeRef} {...listeners} className="index-card !p-2" style={lifted(transform)}>
      <button type="button" className="mb-1 block text-left font-medium" onClick={() => onOpen(node.id)}>{node.title}</button>
      <StatusSelect node={node} onPatch={onPatch} />
    </article>
  );
}

function Kanban({ nodes, onPatch, onOpen }: Props) {
  const sensors = useDrag();
  const list = flatten(nodes).map((x) => x.node);
  return (
    <DndContext id="kanban" sensors={sensors} collisionDetection={pointerWithin}
      onDragEnd={({ active, over }) => {
        const node = list.find((n) => n.id === active.id);
        if (over && node && node.status !== over.id) onPatch(node.id, { status: over.id as NodeStatus });
      }}>
      <div className="kanban">
        {(Object.keys(STATUSES) as NodeStatus[]).map((status) => {
          const cards = list.filter((n) => n.status === status);
          return (
            <Column key={status} status={status}>
              <h3 className="mb-2 flex justify-between font-semibold">{STATUSES[status]}<span className="text-muted">{cards.length}</span></h3>
              <div className="grid gap-2">{cards.map((n) => <Card key={n.id} node={n} onPatch={onPatch} onOpen={onOpen} />)}</div>
            </Column>
          );
        })}
      </div>
    </DndContext>
  );
}

function Timeline({ nodes, onOpen }: Props) {
  const dated = flatten(nodes).map((x) => x.node).filter((n) => n.startDate || n.dueDate);
  const range = timelineRange(dated);
  if (!range) return <p className="text-muted">Pon fechas de inicio o entrega en la vista Esquema y aparecerán aquí.</p>;
  const today = dayKey();
  const pct = (day: string) => (daysBetween(range.from, day) / range.days) * 100;
  return (
    <div>
      <p className="mb-3 text-xs text-muted">Del {range.from} al {range.to}. En rojo, lo que venció sin estar finalizado.</p>
      <ul className="grid gap-1.5">
        {dated.map((n) => {
          const start = n.startDate || n.dueDate;
          const end = n.dueDate && n.dueDate >= start ? n.dueDate : start;
          const late = !!n.dueDate && n.dueDate < today && n.status !== "finalizado";
          return (
            <li key={n.id} className="grid grid-cols-[minmax(100px,220px)_1fr] items-center gap-3">
              <button type="button" className="truncate text-left" onClick={() => onOpen(n.id)}>{n.title}</button>
              <span className="relative h-3 bg-line/40">
                <span className={`absolute inset-y-0 ${late ? "bg-danger" : "bg-accent"}`} data-late={late}
                  title={`${n.title}: ${start} a ${end}${late ? ", vencido" : ""}`}
                  style={{ left: `${pct(start)}%`, width: `${((daysBetween(start, end) + 1) / range.days) * 100}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
