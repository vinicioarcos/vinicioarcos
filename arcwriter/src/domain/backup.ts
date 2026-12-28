import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { z } from "zod";
import { newId } from "./factory";
import { KNOWLEDGE_KINDS, type KnowledgeEntry, type KnowledgeKind } from "./knowledge";
import { isUsableCsl } from "./references";
import { fileProblem, FILE_TYPES, MAX_FILE, type Annotation, type ResearchFile } from "./library";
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
  files: z.array(z.object({
    id: z.string(), name: z.string().min(1).max(200), mime: z.enum(["text/uri-list", ...new Set(Object.values(FILE_TYPES))]),
    size: z.number().int().min(0).max(MAX_FILE), url: z.string().regex(/^(https?:\/\/\S+)?$/i),
    referenceId: z.string().nullable(), tags: z.array(z.string()), notes: z.string(), deletedAt: z.string().nullable(),
  })).max(2000).default([]),
  annotations: z.array(z.object({
    fileId: z.string(), page: z.number().int().min(1), kind: z.enum(["highlight", "note", "bookmark"]),
    rects: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })),
    quote: z.string().max(10000), comment: z.string().max(10000), deletedAt: z.string().nullable(),
  })).max(50000).default([]),
  knowledge: z.array(z.object({
    kind: z.enum(Object.keys(KNOWLEDGE_KINDS) as [KnowledgeKind, ...KnowledgeKind[]]), title: z.string().min(1).max(200),
    body: z.string().max(20000), tags: z.array(z.string()), referenceId: z.string().nullable(), deletedAt: z.string().nullable(),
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

export interface Library {
  files: ResearchFile[];
  annotations: Annotation[];
  knowledge?: KnowledgeEntry[];
}

export function toBackup(
  project: Project, nodes: DocNode[], references: Reference[] = [], versions: DocVersion[] = [],
  library: Library = { files: [], annotations: [] },
): string {
  return JSON.stringify(
    { format: "arcwriter-backup", version: 2, exportedAt: new Date().toISOString(), project, nodes, references, versions, ...library },
    null, 2,
  );
}

const ZIP_LIMIT = 300 * 1024 * 1024;

/** Proyecto con archivos: project.json más cada archivo en files/<id>. */
export function toZip(json: string, data: Map<string, Uint8Array>): Uint8Array {
  const entries: Record<string, Uint8Array> = { "project.json": strToU8(json) };
  for (const [id, bytes] of data) entries[`files/${id}`] = bytes;
  // Los PDF e imágenes ya vienen comprimidos.
  return zipSync(entries, { level: 0 });
}

export function fromZip(zip: Uint8Array) {
  let total = 0;
  const entries = unzipSync(zip, {
    // Se comprueba el tamaño declarado antes de descomprimir.
    filter: (f) => {
      total += f.originalSize;
      if (total > ZIP_LIMIT) throw new Error("La copia es demasiado grande.");
      return f.name === "project.json" || f.name.startsWith("files/");
    },
  });
  const json = entries["project.json"];
  if (!json) throw new Error("El ZIP no contiene project.json.");
  return fromBackup(strFromU8(json), entries);
}

export function fromBackup(json: string, entries: Record<string, Uint8Array> = {}): {
  project: Project; nodes: DocNode[]; references: Reference[]; versions: DocVersion[];
  files: { file: ResearchFile; data: Uint8Array | null }[]; annotations: Annotation[]; knowledge: KnowledgeEntry[];
} {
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
  const fileIds = new Map(data.files.map((f) => [f.id, newId()]));
  const files = data.files.map((f) => {
    const file: ResearchFile = {
      ...f, id: fileIds.get(f.id)!, projectId: project.id, createdAt: now, updatedAt: now,
      referenceId: f.referenceId ? (refIds.get(f.referenceId) ?? null) : null,
    };
    if (f.mime === "text/uri-list") return { file, data: null };
    const bytes = entries[`files/${f.id}`];
    if (!bytes) throw new Error(`Falta el archivo «${f.name}». Importa la copia ZIP completa.`);
    if (FILE_TYPES[f.name.split(".").pop()!.toLowerCase()] !== f.mime || fileProblem(f.name, bytes.length, bytes)) {
      throw new Error(`El archivo «${f.name}» no es válido.`);
    }
    return { file: { ...file, size: bytes.length }, data: bytes };
  });
  const annotations: Annotation[] = data.annotations.filter((a) => fileIds.has(a.fileId)).map((a) => ({
    ...a, id: newId(), projectId: project.id, fileId: fileIds.get(a.fileId)!, createdAt: now, updatedAt: now,
  }));
  const knowledge: KnowledgeEntry[] = data.knowledge.map((k) => ({
    ...k, id: newId(), projectId: project.id, createdAt: now, updatedAt: now,
    referenceId: k.referenceId ? (refIds.get(k.referenceId) ?? null) : null,
  }));
  return { project, nodes, references, versions, files, annotations, knowledge };
}
