import type { Editor, Range } from "@tiptap/core";
import { ACADEMIC_BLOCKS, type AcademicVariant } from "./academic-block";

export interface EditorCommand {
  title: string;
  keywords: string;
  run(editor: Editor, range?: Range): void;
}

export interface Prompts {
  math(kind: "inline" | "block"): void;
  image(): void;
  cite(): void;
}

export function editorCommands(prompts: Prompts): EditorCommand[] {
  const chain = (editor: Editor, range?: Range) => {
    const c = editor.chain().focus();
    return range ? c.deleteRange(range) : c;
  };
  const basic = (title: string, keywords: string, run: (c: ReturnType<typeof chain>) => void): EditorCommand => ({
    title, keywords,
    run: (editor, range) => {
      const c = chain(editor, range);
      run(c);
      c.run();
    },
  });
  return [
    basic("Título 1", "h1 encabezado", (c) => c.setHeading({ level: 1 })),
    basic("Título 2", "h2 encabezado", (c) => c.setHeading({ level: 2 })),
    basic("Título 3", "h3 encabezado", (c) => c.setHeading({ level: 3 })),
    basic("Lista con viñetas", "ul", (c) => c.toggleBulletList()),
    basic("Lista numerada", "ol", (c) => c.toggleOrderedList()),
    basic("Cita textual", "quote", (c) => c.toggleBlockquote()),
    basic("Tabla", "table", (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true })),
    basic("Bloque de código", "python r julia stata sql latex", (c) => c.setCodeBlock({ language: "python" })),
    basic("Separador", "linea hr", (c) => c.setHorizontalRule()),
    { title: "Ecuación en bloque", keywords: "latex formula math", run: (e, r) => { chain(e, r).run(); prompts.math("block"); } },
    { title: "Ecuación en línea", keywords: "latex formula math", run: (e, r) => { chain(e, r).run(); prompts.math("inline"); } },
    { title: "Imagen o figura", keywords: "foto grafico", run: (e, r) => { chain(e, r).run(); prompts.image(); } },
    { title: "Cita bibliográfica", keywords: "referencia citar", run: (e, r) => { chain(e, r).run(); prompts.cite(); } },
    basic("Bibliografía", "referencias lista", (c) => c.insertContent({ type: "bibliography" })),
    ...Object.entries(ACADEMIC_BLOCKS).map(([variant, title]) =>
      basic(title, "bloque academico", (c) => c.setAcademicBlock(variant as AcademicVariant))),
  ];
}

export const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function filterCommands(commands: EditorCommand[], query: string): EditorCommand[] {
  const q = normalize(query);
  return commands.filter((c) => normalize(`${c.title} ${c.keywords}`).includes(q));
}
