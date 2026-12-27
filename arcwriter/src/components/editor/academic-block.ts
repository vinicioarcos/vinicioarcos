import { Node, mergeAttributes } from "@tiptap/core";

export const ACADEMIC_BLOCKS = {
  definicion: "Definición", teorema: "Teorema", demostracion: "Demostración", hipotesis: "Hipótesis",
  ejemplo: "Ejemplo", caso: "Caso de estudio", ejercicio: "Ejercicio", solucion: "Solución",
  advertencia: "Advertencia", reflexion: "Reflexión", resultado: "Resultado de aprendizaje",
  actividad: "Actividad práctica", metodologia: "Nota metodológica",
} as const;
export type AcademicVariant = keyof typeof ACADEMIC_BLOCKS;

const isVariant = (v: string): v is AcademicVariant => v in ACADEMIC_BLOCKS;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    academicBlock: { setAcademicBlock(variant: AcademicVariant): ReturnType };
  }
}

export const AcademicBlock = Node.create({
  name: "academicBlock",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      variant: {
        default: "definicion",
        parseHTML: (el) => {
          const v = el.getAttribute("data-academic") ?? "";
          return isVariant(v) ? v : "definicion";
        },
        renderHTML: ({ variant }) => ({
          "data-academic": variant,
          "data-label": ACADEMIC_BLOCKS[variant as AcademicVariant] ?? "",
        }),
      },
    };
  },
  parseHTML: () => [{ tag: "div[data-academic]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes), 0],
  addCommands() {
    return {
      setAcademicBlock: (variant) => ({ commands }) => commands.wrapIn(this.name, { variant }),
    };
  },
});
