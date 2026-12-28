import { newId } from "./factory";

export const KNOWLEDGE_KINDS = {
  concept: "Concepto", definition: "Definición", theory: "Teoría", variable: "Variable", finding: "Hallazgo", note: "Nota",
} as const;
export type KnowledgeKind = keyof typeof KNOWLEDGE_KINDS;

export interface KnowledgeEntry {
  id: string;
  projectId: string;
  kind: KnowledgeKind;
  title: string;
  body: string;
  tags: string[];
  referenceId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export function makeEntry(projectId: string, kind: KnowledgeKind, title: string, body: string, tags: string[] = []): KnowledgeEntry {
  const now = new Date().toISOString();
  return { id: newId(), projectId, kind, title: title.trim().slice(0, 200), body: body.slice(0, 20_000), tags, referenceId: null, createdAt: now, updatedAt: now, deletedAt: null };
}
