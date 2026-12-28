import Dexie, { type Table } from "dexie";
import type { KnowledgeEntry } from "@/domain/knowledge";
import type { Annotation, ResearchFile } from "@/domain/library";
import type { DocNode, DocVersion, Project, Reference, WritingDay } from "@/domain/types";
import type { Repository } from "./repository";

export class LocalDb extends Dexie {
  projects!: Table<Project, string>;
  nodes!: Table<DocNode, string>;
  writing!: Table<WritingDay, [string, string]>;
  references!: Table<Reference, string>;
  versions!: Table<DocVersion, string>;
  files!: Table<ResearchFile, string>;
  /** Se guarda como ArrayBuffer: es portable entre navegadores. */
  blobs!: Table<{ id: string; data: ArrayBuffer }, string>;
  annotations!: Table<Annotation, string>;
  knowledge!: Table<KnowledgeEntry, string>;
  constructor(name = "arcwriter") {
    super(name);
    this.version(1).stores({ projects: "id", nodes: "id, projectId", writing: "[projectId+day], projectId" });
    this.version(2)
      .stores({ references: "id, projectId", versions: "id, nodeId, projectId" })
      .upgrade((tx) => tx.table("nodes").toCollection().modify((n: DocNode) => {
        n.assignee ??= "";
        n.startDate ??= "";
        n.dueDate ??= "";
      }));
    this.version(3).stores({ files: "id, projectId", blobs: "id", annotations: "id, projectId, fileId" });
    this.version(4).stores({ knowledge: "id, projectId" });
  }
}

export function localRepository(db = new LocalDb()): Repository {
  return {
    listProjects: () => db.projects.toArray(),
    getProject: async (id) => (await db.projects.get(id)) ?? null,
    createProject: (project, nodes) =>
      db.transaction("rw", db.projects, db.nodes, async () => {
        await db.projects.add(project);
        await db.nodes.bulkAdd(nodes);
      }),
    async updateProject(id, patch) {
      await db.projects.update(id, { ...patch, updatedAt: new Date().toISOString() });
    },
    listNodes: (projectId) => db.nodes.where({ projectId }).toArray(),
    async insertNodes(nodes) {
      await db.nodes.bulkAdd(nodes);
    },
    updateNodes: (patches) =>
      db.transaction("rw", db.nodes, async () => {
        const updatedAt = new Date().toISOString();
        for (const { id, patch } of patches) await db.nodes.update(id, { ...patch, updatedAt });
      }),
    saveContent: (id, content, wordCount, expectedRevision) =>
      db.transaction("rw", db.nodes, async () => {
        const current = await db.nodes.get(id);
        if (!current) throw new Error("El documento ya no existe.");
        if (current.revision !== expectedRevision) return { ok: false as const, current };
        const revision = current.revision + 1;
        await db.nodes.update(id, { content, wordCount, revision, updatedAt: new Date().toISOString() });
        return { ok: true as const, revision };
      }),
    listReferences: (projectId) => db.references.where({ projectId }).toArray(),
    async putReferences(refs) {
      await db.references.bulkPut(refs);
    },
    listVersions: async (nodeId) =>
      (await db.versions.where({ nodeId }).toArray()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    listProjectVersions: (projectId) => db.versions.where({ projectId }).toArray(),
    async addVersions(versions) {
      await db.versions.bulkAdd(versions);
    },
    listFiles: (projectId) => db.files.where({ projectId }).toArray(),
    async addFile(file, data) {
      // Se lee antes de abrir la transacción: esperar fuera de IndexedDB la cerraría.
      const bytes = data ? await data.arrayBuffer() : null;
      await db.transaction("rw", db.files, db.blobs, async () => {
        await db.files.add(file);
        if (bytes) await db.blobs.add({ id: file.id, data: bytes });
      });
    },
    async updateFile(file) {
      await db.files.put(file);
    },
    purgeFile: (file) => db.transaction("rw", db.files, db.blobs, db.annotations, async () => {
      await db.files.delete(file.id);
      await db.blobs.delete(file.id);
      await db.annotations.where({ fileId: file.id }).delete();
    }),
    async getFileData(file) {
      const row = await db.blobs.get(file.id);
      if (!row) throw new Error("El archivo no está guardado en este navegador.");
      return new Blob([row.data], { type: file.mime });
    },
    listAnnotations: (projectId) => db.annotations.where({ projectId }).toArray(),
    async putAnnotations(list) {
      await db.annotations.bulkPut(list);
    },
    listKnowledge: (projectId) => db.knowledge.where({ projectId }).toArray(),
    async putKnowledge(list) {
      await db.knowledge.bulkPut(list);
    },
    addWriting: (projectId, day, words, seconds) =>
      db.transaction("rw", db.writing, async () => {
        const prev = await db.writing.get([projectId, day]);
        await db.writing.put({
          projectId, day, words: (prev?.words ?? 0) + words, seconds: (prev?.seconds ?? 0) + seconds,
        });
      }),
    listWriting: (projectId) => db.writing.where({ projectId }).toArray(),
  };
}
