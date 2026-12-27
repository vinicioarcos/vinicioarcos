import { emptyDoc, type DocNode, type NodeKind, type Project, type ProjectMeta } from "./types";
import { countWords } from "./words";

export const newId = () => crypto.randomUUID();

export const defaultMeta = (): ProjectMeta => ({
  type: "Libro académico", subtitle: "", authors: [], language: "es", discipline: "", audience: "",
  publisher: "", isbn: "", doi: "", license: "Todos los derechos reservados", objectives: "",
  targetWords: 60000, targetDate: "", citationStyle: "APA 7", template: "Libro universitario", dailyGoal: 500,
});

export function makeProject(title: string, meta: Partial<ProjectMeta> = {}): Project {
  const now = new Date().toISOString();
  return { id: newId(), title, meta: { ...defaultMeta(), ...meta }, createdAt: now, updatedAt: now, deletedAt: null };
}

export function makeNode(
  projectId: string, kind: NodeKind, title: string, position: number, extra: Partial<DocNode> = {},
): DocNode {
  const now = new Date().toISOString();
  const content = extra.content ?? emptyDoc();
  return {
    id: newId(), projectId, parentId: null, kind, title, position, status: "pendiente", synopsis: "",
    notes: "", assignee: "", startDate: "", dueDate: "", targetWords: 0, includeInCompile: true, revision: 1, createdAt: now, updatedAt: now,
    deletedAt: null, ...extra, content, wordCount: countWords(content),
  };
}

export function starterNodes(projectId: string): DocNode[] {
  return (
    [
      ["cover", "Portada"], ["preface", "Prefacio"], ["introduction", "Introducción"],
      ["chapter", "Capítulo 1"], ["conclusion", "Conclusiones"], ["references", "Referencias"],
    ] as const
  ).map(([kind, title], i) => makeNode(projectId, kind, title, i + 1));
}
