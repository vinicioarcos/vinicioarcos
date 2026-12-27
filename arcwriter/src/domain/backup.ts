import { z } from "zod";
import { newId } from "./factory";
import { NODE_KINDS, STATUSES, type DocNode, type NodeKind, type NodeStatus, type Project } from "./types";
import { countWords } from "./words";

const contentSchema = z.looseObject({ type: z.literal("doc"), content: z.array(z.unknown()).optional() });

const schema = z.object({
  format: z.literal("arcwriter-backup"),
  version: z.literal(1),
  exportedAt: z.string(),
  project: z.object({
    title: z.string().min(1).max(300),
    meta: z.object({
      type: z.string(), subtitle: z.string(),
      authors: z.array(z.object({ name: z.string(), affiliation: z.string(), orcid: z.string() })),
      language: z.string(), discipline: z.string(), audience: z.string(), publisher: z.string(),
      isbn: z.string(), doi: z.string(), license: z.string(), objectives: z.string(),
      targetWords: z.number().int().nonnegative(), targetDate: z.string(), citationStyle: z.string(),
      template: z.string(), dailyGoal: z.number().int().nonnegative(),
    }),
  }),
  nodes: z.array(z.object({
    id: z.string(), parentId: z.string().nullable(),
    kind: z.enum(Object.keys(NODE_KINDS) as [NodeKind, ...NodeKind[]]),
    title: z.string().min(1).max(300), position: z.number(),
    status: z.enum(Object.keys(STATUSES) as [NodeStatus, ...NodeStatus[]]),
    synopsis: z.string(), notes: z.string(), targetWords: z.number().int().nonnegative(),
    includeInCompile: z.boolean(), content: contentSchema, deletedAt: z.string().nullable(),
  })).max(5000),
});

export function toBackup(project: Project, nodes: DocNode[]): string {
  return JSON.stringify(
    { format: "arcwriter-backup", version: 1, exportedAt: new Date().toISOString(), project, nodes },
    null, 2,
  );
}

/** Valida una copia y la convierte en un proyecto nuevo, con identificadores propios. */
export function fromBackup(json: string): { project: Project; nodes: DocNode[] } {
  const data = schema.parse(JSON.parse(json));
  const now = new Date().toISOString();
  const project: Project = { id: newId(), ...data.project, createdAt: now, updatedAt: now, deletedAt: null };
  const ids = new Map(data.nodes.map((n) => [n.id, newId()]));
  if (ids.size !== data.nodes.length) throw new Error("La copia tiene identificadores repetidos.");
  const parents = new Map(data.nodes.map((n) => [n.id, n.parentId]));
  for (const n of data.nodes) {
    const seen = new Set([n.id]);
    for (let p = n.parentId; p; p = parents.get(p) ?? null) {
      if (!ids.has(p) || seen.has(p)) throw new Error("La copia tiene una jerarquía no válida.");
      seen.add(p);
    }
  }
  const nodes = data.nodes.map((n) => {
    const content = n.content as DocNode["content"];
    return {
      ...n, id: ids.get(n.id)!, parentId: n.parentId ? ids.get(n.parentId)! : null, projectId: project.id,
      content, wordCount: countWords(content), revision: 1, createdAt: now, updatedAt: now,
    };
  });
  return { project, nodes };
}
