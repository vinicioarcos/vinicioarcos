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
  assignee: string;
  /** AAAA-MM-DD o vacío. */
  startDate: string;
  dueDate: string;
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
    "targetWords" | "includeInCompile" | "assignee" | "startDate" | "dueDate" | "deletedAt">
>;

export const emptyDoc = (): JSONContent => ({ type: "doc", content: [{ type: "paragraph" }] });

/** Registro bibliográfico en CSL JSON, el formato que entiende el procesador de citas. */
export interface CslItem {
  id?: string;
  type: string;
  title?: string;
  author?: { family?: string; given?: string; literal?: string }[];
  issued?: { "date-parts"?: (number | string)[][] };
  DOI?: string;
  [field: string]: unknown;
}

export interface Reference {
  id: string;
  projectId: string;
  csl: CslItem;
  tags: string[];
  notes: string;
  /** Solo "crossref" significa que los datos vinieron de un registro consultado, no escrito a mano. */
  source: "manual" | "bibtex" | "ris" | "csl-json" | "crossref";
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export const VERSION_ORIGINS = {
  manual: "Instantánea",
  auto: "Automática",
  restore: "Antes de restaurar", ai: "Antes de aplicar IA",
} as const;

export interface DocVersion {
  id: string;
  projectId: string;
  nodeId: string;
  content: JSONContent;
  wordCount: number;
  label: string;
  origin: keyof typeof VERSION_ORIGINS;
  createdAt: string;
}
