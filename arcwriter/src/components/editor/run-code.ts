import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { fingerprint, type OutputAttrs, type UsedFile } from "@/python/result";
import { runPython, type PyFile } from "@/python/runner";

export function currentPython(editor: Editor): { node: PMNode; pos: number } | null {
  const { $from } = editor.state.selection;
  const node = $from.parent;
  if (node.type.name !== "codeBlock" || (node.attrs.language || "python") !== "python" || !node.textContent.trim()) return null;
  return { node, pos: $from.before() };
}

/** Ejecuta el bloque y coloca el resultado justo debajo, sustituyendo el anterior. */
export async function runBlock(
  editor: Editor, files: (code: string) => Promise<PyFile[]>, signal: AbortSignal, onReady: () => void,
): Promise<string> {
  const current = currentPython(editor);
  if (!current) return "Coloca el cursor dentro de un bloque de código Python.";
  const code = current.node.textContent;
  const hash = fingerprint(code);
  const data = await files(code);
  const used: UsedFile[] = data.map((f) => ({ name: f.name, size: f.data.length, hash: fingerprint(f.data) }));
  const output = await runPython(code, data, signal, onReady);
  if (editor.isDestroyed) return "";
  if (/ModuleNotFoundError/.test(output.error)) output.error += "\nSi es numpy, pandas, matplotlib, scipy o statsmodels, ejecuta «npm run python:paquetes» en el servidor.";
  // El documento pudo cambiar mientras tanto: se busca el mismo código.
  let at = -1;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "codeBlock" && node.textContent === code && (at < 0 || Math.abs(pos - current.pos) < Math.abs(at - current.pos))) at = pos;
  });
  if (at < 0) return "El código cambió durante la ejecución; el resultado se descartó.";
  const end = at + editor.state.doc.nodeAt(at)!.nodeSize;
  const next = editor.state.doc.nodeAt(end);
  const run: OutputAttrs = { ...output, hash, ranAt: new Date().toISOString(), files: used };
  const node = editor.schema.nodes.codeOutput!.create({ run });
  const tr = next?.type.name === "codeOutput" ? editor.state.tr.replaceWith(end, end + next.nodeSize, node) : editor.state.tr.insert(end, node);
  editor.view.dispatch(tr);
  return "";
}
