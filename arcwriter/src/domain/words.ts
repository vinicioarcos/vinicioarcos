import type { JSONContent } from "@tiptap/core";

const BLOCKS = new Set(["paragraph", "heading", "codeBlock", "tableCell", "tableHeader"]);
const WORD = /[\p{L}\p{N}]+(?:[’'.,-][\p{L}\p{N}]+)*/gu;

/** Texto plano. El código y las ecuaciones no cuentan como prosa. */
export function plainText(node: JSONContent): string {
  if (node.type === "codeBlock") return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return " ";
  const inner = (node.content ?? []).map(plainText).join("");
  return BLOCKS.has(node.type ?? "") ? `${inner}\n` : inner;
}

export function countWords(doc: JSONContent): number {
  return plainText(doc).match(WORD)?.length ?? 0;
}

/** Estimación editorial habitual para libro académico. */
export const WORDS_PER_PAGE = 300;
export const estimatedPages = (words: number) => Math.ceil(words / WORDS_PER_PAGE);
