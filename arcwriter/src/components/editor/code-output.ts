import { Node, mergeAttributes } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { fingerprint, type OutputAttrs } from "@/python/result";

const PNG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

/** Posiciones de los resultados cuyo código cambió o ya no está justo encima. */
export function staleOutputs(doc: PMNode): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  doc.descendants((node, pos, parent, index) => {
    if (node.type.name !== "codeOutput") return true;
    const code = index > 0 ? parent!.child(index - 1) : null;
    if (code?.type.name !== "codeBlock" || fingerprint(code.textContent) !== (node.attrs.run as OutputAttrs | null)?.hash) {
      out.push({ from: pos, to: pos + node.nodeSize });
    }
    return false;
  });
  return out;
}

const el = (tag: string, className: string, text = "") => {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
};

/** Todo se escribe con textContent: un resultado importado no puede inyectar HTML. */
function render(run: OutputAttrs): HTMLElement {
  const root = el("div", "code-output");
  root.contentEditable = "false";
  const files = (run.files ?? []).map((f) => `${f.name} (${f.hash})`).join(", ");
  root.append(el("p", "code-output-meta",
    `Resultado de ${run.engine}, ${new Date(run.ranAt).toLocaleString("es")}, código ${run.hash}${files ? `. Datos: ${files}` : ""}`));
  if (run.stdout) root.append(el("pre", "", run.stdout));
  if (run.value) root.append(el("pre", "", run.value));
  if (run.table) {
    const table = el("table", "");
    for (const [i, cells] of [run.table.columns, ...run.table.rows].entries()) {
      const row = el("tr", "");
      for (const cell of cells) row.append(el(i ? "td" : "th", "", String(cell)));
      table.append(row);
    }
    root.append(table);
    if (run.table.total > run.table.rows.length) root.append(el("p", "code-output-meta", `${run.table.rows.length} de ${run.table.total} filas.`));
  }
  for (const [i, src] of (run.figures ?? []).entries()) {
    if (!PNG.test(src)) continue;
    const image = document.createElement("img");
    image.src = src;
    image.alt = `Gráfico ${i + 1} generado por el código`;
    root.append(image);
  }
  if (run.error) root.append(el("pre", "code-output-error", run.error));
  return root;
}

export const CodeOutput = Node.create({
  name: "codeOutput",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      run: {
        default: null,
        parseHTML: (element) => JSON.parse(element.getAttribute("data-run") ?? "null"),
        renderHTML: (attrs) => ({ "data-run": JSON.stringify(attrs.run) }),
      },
    };
  },
  parseHTML: () => [{ tag: "div[data-type='code-output']" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-type": "code-output" })],
  addNodeView() {
    return ({ node }) => {
      // Un resultado mal formado (importado o escrito a mano) no puede tumbar el editor.
      try {
        if (node.attrs.run) return { dom: render(node.attrs.run as OutputAttrs) };
      } catch {
        return { dom: el("div", "code-output", "Resultado ilegible") };
      }
      return { dom: el("div", "code-output", "Resultado vacío") };
    };
  },
  addProseMirrorPlugins() {
    return [new Plugin({
      props: {
        decorations: (state) => DecorationSet.create(state.doc, staleOutputs(state.doc).map((r) => Decoration.node(r.from, r.to, { class: "stale" }))),
      },
    })];
  },
});
