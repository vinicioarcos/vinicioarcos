import type { JSONContent } from "@tiptap/core";
import type { KnowledgeEntry } from "@/domain/knowledge";
import type { Annotation, ResearchFile } from "@/domain/library";
import type { DocNode, DocVersion, NodePatch, Project, Reference, WritingDay } from "@/domain/types";

export type SaveResult = { ok: true; revision: number } | { ok: false; current: DocNode };

export interface Repository {
  listProjects(): Promise<Project[]>;
  getProject(id: string): Promise<Project | null>;
  createProject(project: Project, nodes: DocNode[]): Promise<void>;
  updateProject(id: string, patch: Partial<Pick<Project, "title" | "meta" | "deletedAt">>): Promise<void>;
  listNodes(projectId: string): Promise<DocNode[]>;
  insertNodes(nodes: DocNode[]): Promise<void>;
  updateNodes(patches: { id: string; patch: NodePatch }[]): Promise<void>;
  /** Solo guarda si nadie cambió el contenido desde `expectedRevision`. */
  saveContent(id: string, content: JSONContent, wordCount: number, expectedRevision: number): Promise<SaveResult>;
  listReferences(projectId: string): Promise<Reference[]>;
  /** Inserta o actualiza. */
  putReferences(refs: Reference[]): Promise<void>;
  /** Más recientes primero. */
  listVersions(nodeId: string): Promise<DocVersion[]>;
  listProjectVersions(projectId: string): Promise<DocVersion[]>;
  addVersions(versions: DocVersion[]): Promise<void>;
  listFiles(projectId: string): Promise<ResearchFile[]>;
  /** `data` es null para los enlaces web. */
  addFile(file: ResearchFile, data: Blob | null): Promise<void>;
  updateFile(file: ResearchFile): Promise<void>;
  /** Borrado definitivo del archivo y sus anotaciones. */
  purgeFile(file: ResearchFile): Promise<void>;
  getFileData(file: ResearchFile): Promise<Blob>;
  listAnnotations(projectId: string): Promise<Annotation[]>;
  putAnnotations(list: Annotation[]): Promise<void>;
  listKnowledge(projectId: string): Promise<KnowledgeEntry[]>;
  putKnowledge(list: KnowledgeEntry[]): Promise<void>;
  addWriting(projectId: string, day: string, words: number, seconds: number): Promise<void>;
  listWriting(projectId: string): Promise<WritingDay[]>;
}
