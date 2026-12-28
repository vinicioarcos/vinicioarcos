import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { Mathematics } from "@tiptap/extension-mathematics";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import type { Node as PMNode } from "@tiptap/pm/model";
import { AcademicBlock } from "./academic-block";
import { CodeOutput } from "./code-output";
import { BibliographyNode, CitationNode, type CitationStore } from "./citation";
import type { CiteItem } from "@/domain/citations";

export function baseExtensions(
  onMath?: (kind: "inline" | "block", node: PMNode, pos: number) => void,
  citations?: { store: CitationStore; onClick(items: CiteItem[], pos: number): void },
) {
  return [
    StarterKit.configure({ link: { openOnClick: false, protocols: ["http", "https", "mailto"] } }),
    Highlight,
    Image.configure({ allowBase64: true }),
    TableKit.configure({ table: { resizable: true } }),
    Mathematics.configure({
      katexOptions: { throwOnError: false, trust: false },
      inlineOptions: { onClick: (node, pos) => onMath?.("inline", node, pos) },
      blockOptions: { onClick: (node, pos) => onMath?.("block", node, pos) },
    }),
    AcademicBlock,
    CodeOutput,
    CitationNode.configure({ store: citations?.store, onClick: citations?.onClick }),
    BibliographyNode.configure({ store: citations?.store }),
    Placeholder.configure({ placeholder: "Escribe, o pulsa / para insertar un bloque" }),
  ];
}
