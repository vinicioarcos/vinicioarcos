import type { DocNode, NodePatch } from "./types";

export type DropPlace = "before" | "after" | "inside";

export const alive = (nodes: DocNode[]) => nodes.filter((n) => !n.deletedAt);

export function childrenOf(nodes: DocNode[], parentId: string | null): DocNode[] {
  return nodes
    .filter((n) => n.parentId === parentId && !n.deletedAt)
    .sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
}

/** El nodo y todos sus descendientes, incluidos los eliminados. */
export function subtree(nodes: DocNode[], id: string): DocNode[] {
  const out: DocNode[] = [];
  const walk = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;
    out.push(node);
    for (const child of nodes.filter((n) => n.parentId === nodeId)) walk(child.id);
  };
  walk(id);
  return out;
}

/** Lo que entra en el libro: excluir un elemento excluye también lo que contiene. */
export function compiled(nodes: DocNode[], parentId: string | null = null, depth = 0): { node: DocNode; depth: number }[] {
  return childrenOf(nodes, parentId).filter((n) => n.includeInCompile)
    .flatMap((node) => [{ node, depth }, ...compiled(nodes, node.id, depth + 1)]);
}

/** Recorrido en orden de lectura. */
export function flatten(nodes: DocNode[], parentId: string | null = null, depth = 0): { node: DocNode; depth: number }[] {
  return childrenOf(nodes, parentId).flatMap((node) => [{ node, depth }, ...flatten(nodes, node.id, depth + 1)]);
}

export function subtreeWords(nodes: DocNode[], id: string): number {
  return alive(subtree(nodes, id)).reduce((sum, n) => sum + n.wordCount, 0);
}

export function nextPosition(nodes: DocNode[], parentId: string | null): number {
  return (childrenOf(nodes, parentId).at(-1)?.position ?? 0) + 1;
}

export type Patch = { id: string; patch: NodePatch };

/** Cambios necesarios para mover `id` respecto a `targetId`; vacío si el movimiento no es válido. */
export function move(nodes: DocNode[], id: string, targetId: string, place: DropPlace): Patch[] {
  const target = nodes.find((n) => n.id === targetId);
  if (!target || subtree(nodes, id).some((n) => n.id === targetId)) return [];
  const parentId = place === "inside" ? target.id : target.parentId;
  const siblings = childrenOf(nodes, parentId).filter((n) => n.id !== id);
  let index = siblings.length;
  if (place !== "inside") index = siblings.findIndex((n) => n.id === targetId) + (place === "after" ? 1 : 0);
  const prev = siblings[index - 1]?.position;
  const next = siblings[index]?.position;
  // Sin hueco numérico suficiente: renumerar todos los hermanos.
  if (prev !== undefined && next !== undefined && next - prev < 1e-6) {
    const order = [...siblings.slice(0, index).map((n) => n.id), id, ...siblings.slice(index).map((n) => n.id)];
    return order.map((nodeId, i) => ({ id: nodeId, patch: { parentId, position: i + 1 } }));
  }
  const position =
    prev === undefined ? (next === undefined ? 1 : next - 1) : next === undefined ? prev + 1 : (prev + next) / 2;
  return [{ id, patch: { parentId, position } }];
}

export function duplicate(nodes: DocNode[], id: string, newId: () => string, now: string): DocNode[] {
  const source = alive(subtree(nodes, id));
  const root = source[0];
  if (!root) return [];
  const ids = new Map(source.map((n) => [n.id, newId()]));
  const siblings = childrenOf(nodes, root.parentId);
  const after = siblings[siblings.findIndex((n) => n.id === id) + 1];
  return source.map((n) => ({
    ...structuredClone(n),
    id: ids.get(n.id)!,
    parentId: n.id === id ? n.parentId : ids.get(n.parentId!)!,
    title: n.id === id ? `${n.title} (copia)` : n.title,
    position: n.id === id ? (after ? (n.position + after.position) / 2 : n.position + 1) : n.position,
    revision: 1,
    createdAt: now,
    updatedAt: now,
  }));
}

export function trash(nodes: DocNode[], id: string, now: string): Patch[] {
  return alive(subtree(nodes, id)).map((n) => ({ id: n.id, patch: { deletedAt: now } }));
}

/** Restaura lo que se eliminó junto con el nodo (misma marca de tiempo). */
export function restore(nodes: DocNode[], id: string): Patch[] {
  const node = nodes.find((n) => n.id === id);
  if (!node?.deletedAt) return [];
  const stamp = new Date(node.deletedAt).getTime();
  const patches: Patch[] = subtree(nodes, id)
    .filter((n) => n.deletedAt && new Date(n.deletedAt).getTime() === stamp)
    .map((n) => ({ id: n.id, patch: { deletedAt: null } }));
  const parent = nodes.find((n) => n.id === node.parentId);
  if (parent?.deletedAt) {
    patches[0]!.patch = { deletedAt: null, parentId: null, position: nextPosition(nodes, null) };
  }
  return patches;
}

/** Raíces de la papelera: eliminados cuyo padre no se eliminó en la misma operación. */
export function trashRoots(nodes: DocNode[]): DocNode[] {
  return nodes.filter((n) => {
    if (!n.deletedAt) return false;
    const parent = nodes.find((p) => p.id === n.parentId);
    return !parent || parent.deletedAt !== n.deletedAt;
  });
}
