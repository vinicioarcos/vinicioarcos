import type { JSONContent } from "@tiptap/core";

export const NODE_KINDS = {
  cover: "Portada",
  dedication: "Dedicatoria",
  acknowledgments: "Agradecimientos",
  foreword: "Prólogo",
  preface: "Prefacio",
  introduction: "Introducción",
  part: "Parte",
  chapter: "Capítulo",
  section: "Sección",
  subsection: "Subsección",
  conclusion: "Conclusiones",
  references: "Referencias",
  appendix: "Apéndice",
  annex: "Anexo",
  glossary: "Glosario",
  index: "Índice analítico",
} as const;
export type NodeKind = keyof typeof NODE_KINDS;

export const STATUSES = {
  pendiente: "Pendiente",
  investigacion: "En investigación",
  borrador: "Primer borrador",
  desarrollo: "En desarrollo",
  revision: "En revisión",
  revisado: "Revisado",
  finalizado: "Finalizado",
} as const;
export type NodeStatus = keyof typeof STATUSES;

export const PROJECT_TYPES = [
  "Libro académico", "Libro científico", "Manual universitario", "Libro de texto", "Compendio",
  "Tesis doctoral", "Tesis de maestría", "Artículo científico", "Informe técnico", "Ensayo",
  "Novela", "Libro de divulgación", "Libro computacional", "Libro interactivo",
] as const;

export interface Author {
  name: string;
  affiliation: string;
  orcid: string;
}

export interface ProjectMeta {
  type: string;
  subtitle: string;
  authors: Author[];
  language: string;
  discipline: string;
  audience: string;
  publisher: string;
  isbn: string;
  doi: string;
  license: string;
  objectives: string;
  targetWords: number;
  targetDate: string;
  citationStyle: string;
  template: string;
  dailyGoal: number;
}

export interface Project {
  id: string;
  title: string;
  meta: ProjectMeta;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface DocNode {
  id: string;
  projectId: string;
  parentId: string | null;
  kind: NodeKind;
  title: string;
  position: number;
  status: NodeStatus;
  synopsis: string;
  notes: string;
  targetWords: number;
  includeInCompile: boolean;
  content: JSONContent;
  wordCount: number;
  revision: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface WritingDay {
  projectId: string;
  day: string;
  words: number;
  seconds: number;
}

export type NodePatch = Partial<
  Pick<DocNode, "parentId" | "kind" | "title" | "position" | "status" | "synopsis" | "notes" |
    "targetWords" | "includeInCompile" | "deletedAt">
>;

export const emptyDoc = (): JSONContent => ({ type: "doc", content: [{ type: "paragraph" }] });
