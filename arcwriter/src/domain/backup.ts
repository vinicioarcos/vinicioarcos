import { z } from "zod";
import { newId } from "./factory";
import { isUsableCsl } from "./references";
import { NODE_KINDS, STATUSES, VERSION_ORIGINS, type DocNode, type DocVersion, type NodeKind, type NodeStatus, type Project, type Reference } from "./types";
import type { JSONContent } from "@tiptap/core";
import { countWords } from "./words";

const contentSchema = z.looseObject({ type: z.literal("doc"), content: z.array(z.unknown()).optional() });

const schema = z.object({
  format: z.literal("arcwriter-backup"),
  version: z.union([z.literal(1), z.literal(2)]),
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
    includeInCompile: z.boolean(), content: contentSchema,
    assignee: z.string().default(""), startDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(""),
    dueDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(""), deletedAt: z.string().nullable(),
  })).max(5000),
  references: z.array(z.object({
    id: z.string(), csl: z.looseObject({ type: z.string() }).refine(isUsableCsl), tags: z.array(z.string()), notes: z.string(),
    source: z.enum(["manual", "bibtex", "ris", "csl-json", "crossref"]), deletedAt: z.string().nullable(),
  })).max(20000).default([]),
  versions: z.array(z.object({
    nodeId: z.string(), content: contentSchema, label: z.string().max(200),
    origin: z.enum(Object.keys(VERSION_ORIGINS) as [DocVersion["origin"], ...DocVersion["origin"][]]), createdAt: z.string(),
  })).max(20000).default([]),
});

/** Al cambiar los identificadores de las referencias hay que reescribir las citas. */
function remapCitations(doc: JSONContent, ids: Map<string, string>): JSONContent {
  if (doc.type === "citation") {
    const items = (doc.attrs?.items ?? []) as { id: string }[];
    return { ...doc, attrs: { ...doc.attrs, items: items.map((i) => ({ ...i, id: ids.get(i.id) ?? i.id })) } };
  }
  return doc.content ? { ...doc, content: doc.content.map((c) => remapCitations(c, ids)) } : doc;
}

export function toBackup(project: Project, nodes: DocNode[], references: Reference[] = [], versions: DocVersion[] = []): string {
  return JSON.stringify(
    { format: "arcwriter-backup", version: 2, exportedAt: new Date().toISOString(), project, nodes, references, versions },
    null, 2,
  );
}

export function fromBackup(json: string): { project: Project; nodes: DocNode[]; references: Reference[]; versions: DocVersion[] } {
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
  const refIds = new Map(data.references.map((r) => [r.id, newId()]));
  const references: Reference[] = data.references.map((r) => ({
    ...r, id: refIds.get(r.id)!, projectId: project.id, csl: { ...r.csl, id: refIds.get(r.id)! },
    createdAt: now, updatedAt: now,
  }));
  const nodes = data.nodes.map((n) => {
    const content = remapCitations(n.content as DocNode["content"], refIds);
    return {
      ...n, id: ids.get(n.id)!, parentId: n.parentId ? ids.get(n.parentId)! : null, projectId: project.id,
      content, wordCount: countWords(content), revision: 1, createdAt: now, updatedAt: now,
    };
  });
  const versions: DocVersion[] = data.versions.filter((v) => ids.has(v.nodeId)).map((v) => {
    const content = remapCitations(v.content as DocNode["content"], refIds);
    return { ...v, id: newId(), projectId: project.id, nodeId: ids.get(v.nodeId)!, content, wordCount: countWords(content) };
  });
  return { project, nodes, references, versions };
}
