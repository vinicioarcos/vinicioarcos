import type { JSONContent } from "@tiptap/core";
import type { DocNode, NodePatch, Project, WritingDay } from "@/domain/types";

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
  addWriting(projectId: string, day: string, words: number, seconds: number): Promise<void>;
  listWriting(projectId: string): Promise<WritingDay[]>;
}
