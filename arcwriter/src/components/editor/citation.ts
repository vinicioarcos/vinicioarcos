import { Node, mergeAttributes } from "@tiptap/core";
import type { CiteItem } from "@/domain/citations";
import type { Formatted } from "@/citation/engine";

/** Lo que muestran las citas y bibliografías del editor. Lo alimenta el procesador CSL. */
export interface CitationStore {
  labels: Map<string, string>;
  bibliography: string[];
  set(labels: Map<string, string>, bibliography: Formatted["bibliography"]): void;
  subscribe(fn: () => void): () => void;
}

export function createCitationStore(): CitationStore {
  const listeners = new Set<() => void>();
  return {
    labels: new Map(),
    bibliography: [],
    set(labels, bibliography) {
      this.labels = labels;
      this.bibliography = bibliography;
      listeners.forEach((fn) => fn());
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

const ALLOWED = new Set(["DIV", "SPAN", "I", "B", "EM", "STRONG", "SUP", "SUB"]);

/** Reconstruye el HTML del procesador dejando solo etiquetas de formato, sin atributos salvo la clase. */
export function safeHtml(html: string): DocumentFragment {
  const copy = (source: globalThis.Node, target: globalThis.Node) => {
    for (const child of source.childNodes) {
      if (child.nodeType === 3) target.appendChild(document.createTextNode(child.textContent ?? ""));
      else if (child instanceof HTMLElement) {
        if (!ALLOWED.has(child.tagName)) copy(child, target);
        else {
          const el = document.createElement(child.tagName);
          if (child.className.startsWith("csl-")) el.className = child.className;
          if (child.style.fontStyle) el.style.fontStyle = child.style.fontStyle;
          if (child.style.fontVariant) el.style.fontVariant = child.style.fontVariant;
          copy(child, el);
          target.appendChild(el);
        }
      }
    }
  };
  const out = document.createDocumentFragment();
  copy(new DOMParser().parseFromString(html, "text/html").body, out);
  return out;
}

const parseItems = (raw: string | null): CiteItem[] => {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(data)
      ? data.filter((i): i is CiteItem => typeof i?.id === "string").map((i) => ({ id: i.id, ...(typeof i.locator === "string" ? { locator: i.locator } : {}) }))
      : [];
  } catch {
    return [];
  }
};

export const CitationNode = Node.create<{ store?: CitationStore; onClick?: (items: CiteItem[], pos: number) => void }>({
  name: "citation",
  group: "inline",
  inline: true,
  atom: true,
  addOptions: () => ({}),
  addAttributes: () => ({
    cid: { default: "", parseHTML: (el) => el.getAttribute("data-cid"), renderHTML: (a) => ({ "data-cid": a.cid }) },
    items: { default: [], parseHTML: (el) => parseItems(el.getAttribute("data-items")), renderHTML: (a) => ({ "data-items": JSON.stringify(a.items) }) },
  }),
  parseHTML: () => [{ tag: "span[data-citation]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-citation": "" }), "[cita]"],
  addNodeView() {
    const { store, onClick } = this.options;
    return ({ node, getPos }) => {
      let current = node;
      const dom = document.createElement("button");
      dom.type = "button";
      dom.className = "citation";
      dom.contentEditable = "false";
      const draw = () => { dom.textContent = store?.labels.get(current.attrs.cid) || "[cita]"; };
      dom.onclick = () => {
        const pos = getPos();
        if (pos !== undefined) onClick?.(current.attrs.items as CiteItem[], pos);
      };
      draw();
      const off = store?.subscribe(draw);
      return {
        dom,
        update: (next) => { if (next.type !== current.type) return false; current = next; draw(); return true; },
        destroy: () => off?.(),
      };
    };
  },
});

export const BibliographyNode = Node.create<{ store?: CitationStore }>({
  name: "bibliography",
  group: "block",
  atom: true,
  addOptions: () => ({}),
  parseHTML: () => [{ tag: "div[data-bibliography]" }],
  renderHTML: () => ["div", { "data-bibliography": "" }],
  addNodeView() {
    const { store } = this.options;
    return () => {
      const dom = document.createElement("div");
      dom.className = "bibliography";
      dom.contentEditable = "false";
      const draw = () => {
        if (!store?.bibliography.length) dom.textContent = "La bibliografía aparecerá aquí cuando cites alguna referencia.";
        else dom.replaceChildren(...store.bibliography.map(safeHtml));
      };
      draw();
      const off = store?.subscribe(draw);
      return { dom, destroy: () => off?.(), ignoreMutation: () => true };
    };
  },
});
