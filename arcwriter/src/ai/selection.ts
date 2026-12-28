import { Fragment, Slice, type Node as PMNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

export interface Captured {
  from: number;
  to: number;
  /** Texto enviado: citas, ecuaciones y saltos aparecen como ⟦n⟧. */
  text: string;
  atoms: PMNode[];
  fingerprint: string;
  replaceable: boolean;
  hasMarks: boolean;
}

const fingerprint = (doc: PMNode, from: number, to: number) => JSON.stringify(doc.slice(from, to).toJSON());

export function capture(state: EditorState): Captured | null {
  const { from, to, $from, $to } = state.selection;
  if (from === to) return null;
  const atoms: PMNode[] = [];
  const blocks: string[] = [];
  let hasMarks = false;
  let onlyParagraphs = true;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) {
      if (node.isAtom) onlyParagraphs = false;
      return true;
    }
    if (node.type.name !== "paragraph") onlyParagraphs = false;
    let text = "";
    node.forEach((child, offset) => {
      const start = pos + 1 + offset;
      const end = start + child.nodeSize;
      if (end <= from || start >= to) return;
      if (child.isText) {
        text += child.text!.slice(Math.max(0, from - start), Math.min(child.nodeSize, to - start));
        hasMarks ||= child.marks.length > 0;
      } else {
        atoms.push(child);
        text += `⟦${atoms.length}⟧`;
      }
    });
    blocks.push(text);
    return false;
  });
  const text = blocks.join("\n\n");
  if (!text.trim()) return null;
  // Se puede sustituir dentro de un bloque, o entre párrafos hermanos.
  const sameBlock = $from.sameParent($to) && $from.parent.isTextblock;
  const siblings = onlyParagraphs && $from.depth === $to.depth && $from.depth > 0 && $from.node(-1) === $to.node(-1);
  return { from, to, text, atoms, fingerprint: fingerprint(state.doc, from, to), replaceable: sameBlock || siblings, hasMarks };
}

/** Sustituye la selección por la propuesta. Falla antes de perder una cita o pisar cambios. */
export function replaceSelection(state: EditorState, captured: Captured, proposal: string): Transaction {
  const { from, to, atoms } = captured;
  if (to > state.doc.content.size || fingerprint(state.doc, from, to) !== captured.fingerprint) {
    throw new Error("El texto seleccionado cambió desde que se pidió la propuesta.");
  }
  const marks = [...proposal.matchAll(/⟦(\d+)⟧/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  if (marks.length !== atoms.length || marks.some((m, i) => m !== i + 1)) {
    throw new Error("La propuesta perdió o duplicó una cita o ecuación; no se puede sustituir. Usa «Insertar debajo».");
  }
  const paragraph = state.schema.nodes.paragraph!;
  const singleBlock = state.doc.resolve(from).sameParent(state.doc.resolve(to));
  const parts = singleBlock ? [proposal.replace(/\s*\n\s*/g, " ")] : proposal.split(/\n\s*\n/);
  const nodes = parts.map((part) => paragraph.create(null, part.split(/(⟦\d+⟧)/).filter(Boolean).map((piece) => {
    const atom = /^⟦(\d+)⟧$/.exec(piece);
    return atom ? atoms[Number(atom[1]) - 1]! : state.schema.text(piece.replace(/\n/g, " "));
  })));
  return state.tr.replace(from, to, new Slice(Fragment.from(nodes), 1, 1)).scrollIntoView();
}

export const toParagraphs = (text: string) =>
  text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => ({ type: "paragraph", content: [{ type: "text", text: p }] }));
