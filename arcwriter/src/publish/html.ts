import type { JSONContent } from "@tiptap/core";
import katex from "katex";
import { PAGES, SAFE_LINK, clean, type Book, type Layout, type Run, type Section } from "./book";

export const esc = (s: unknown) => clean(String(s ?? "")).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export interface Render { image(src: string): string; math: boolean; warnings: Set<string> }

function mathml(latex: string, display: boolean, render: Render): string {
  try {
    const html = katex.renderToString(latex, { output: "mathml", displayMode: display, throwOnError: true, trust: false, strict: "ignore" });
    const math = /<math[\s\S]*<\/math>/.exec(html)![0];
    render.math = true;
    return math;
  } catch {
    render.warnings.add(`No se pudo componer la ecuación «${latex.slice(0, 60)}»; aparece como LaTeX.`);
    return `<code>${esc(latex)}</code>`;
  }
}

export const runsHtml = (runs: Run[]) => runs.map((r) => {
  let out = esc(r.text);
  if (r.i) out = `<i>${out}</i>`;
  if (r.b) out = `<b>${out}</b>`;
  if (r.sup) out = `<sup>${out}</sup>`;
  if (r.sub) out = `<sub>${out}</sub>`;
  return r.caps ? `<span class="caps">${out}</span>` : out;
}).join("");

const TAGS: Record<string, string> = { bold: "strong", italic: "em", strike: "s", underline: "u", code: "code", highlight: "mark" };

function node(n: JSONContent, book: Book, render: Render): string {
  const inner = () => (n.content ?? []).map((c) => node(c, book, render)).join("");
  const a = n.attrs ?? {};
  switch (n.type) {
    case "text": return (n.marks ?? []).reduce((out, mark) => {
      const tag = TAGS[mark.type];
      if (tag) return `<${tag}>${out}</${tag}>`;
      const href = String(mark.attrs?.href ?? "");
      return mark.type === "link" && SAFE_LINK.test(href) ? `<a href="${esc(href)}">${out}</a>` : out;
    }, esc(n.text));
    case "paragraph": return `<p>${inner()}</p>`;
    case "heading": {
      const level = Math.min(6, Number(a.level ?? 1) + 2);
      return `<h${level}>${inner()}</h${level}>`;
    }
    case "bulletList": return `<ul>${inner()}</ul>`;
    case "orderedList": return `<ol${a.start && a.start !== 1 ? ` start="${Number(a.start)}"` : ""}>${inner()}</ol>`;
    case "listItem": return `<li>${inner()}</li>`;
    case "blockquote": return `<blockquote>${inner()}</blockquote>`;
    case "codeBlock": return `<pre><code>${inner()}</code></pre>`;
    case "horizontalRule": return "<hr />";
    case "hardBreak": return "<br />";
    case "image": return `<figure><img src="${esc(render.image(String(a.src)))}" alt="${esc(a.alt)}" /></figure>`;
    case "table": return `<table><tbody>${inner()}</tbody></table>`;
    case "tableRow": return `<tr>${inner()}</tr>`;
    case "tableHeader":
    case "tableCell": {
      const tag = n.type === "tableCell" ? "td" : "th";
      const span = (key: "colspan" | "rowspan") => (Number(a[key]) > 1 ? ` ${key}="${Number(a[key])}"` : "");
      return `<${tag}${span("colspan")}${span("rowspan")}>${inner()}</${tag}>`;
    }
    case "inlineMath": return mathml(String(a.latex), false, render);
    case "blockMath": return `<div class="equation">${mathml(String(a.latex), true, render)}<span>(${a.number})</span></div>`;
    case "academicBlock": return `<div class="academic"><p class="label">${esc(a.label)}</p>${inner()}</div>`;
    case "bibliography": return `<div class="bibliography">${book.bibliography.map((r) => `<p>${runsHtml(r)}</p>`).join("")}</div>`;
    case "codeOutput": {
      const run = a.run as { stdout?: string; value?: string; table?: { columns: string[]; rows: string[][] } | null; figures?: string[] };
      const text = [run.stdout, run.value].filter(Boolean).map((t) => `<pre class="output">${esc(t)}</pre>`).join("");
      const table = run.table ? `<table><tbody>${[run.table.columns, ...run.table.rows].map((row, i) =>
        `<tr>${row.map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join("")}</tr>`).join("")}</tbody></table>` : "";
      const figures = (run.figures ?? []).map((src, i) => `<figure><img src="${esc(render.image(src))}" alt="Gráfico ${i + 1} generado por el código" /></figure>`).join("");
      return `<div class="result">${text}${table}${figures}</div>`;
    }
    default: return inner();
  }
}

export function sectionBody(section: Section, book: Book, render: Render): string {
  const level = Math.min(2, Math.max(1, section.level + 1));
  const title = section.showTitle ? `<h${level}>${esc(section.title)}</h${level}>` : "";
  return title + section.content.map((n) => node(n, book, render)).join("");
}

export const titlePage = (book: Book) => [
  `<h1>${esc(book.title)}</h1>`,
  book.subtitle && `<p class="subtitle">${esc(book.subtitle)}</p>`,
  ...book.authors.map((a) => `<p class="author">${esc(a)}</p>`),
  book.publisher && `<p>${esc(book.publisher)}</p>`,
  book.isbn && `<p>ISBN ${esc(book.isbn)}</p>`,
  book.license && `<p>${esc(book.license)}</p>`,
].filter(Boolean).join("");

export const BOOK_CSS = `
body { font-family: "Source Serif 4", Georgia, "Times New Roman", serif; line-height: 1.5; color: #000; }
h1, h2, h3, h4 { line-height: 1.25; break-after: avoid; }
p { margin: 0 0 .6em; text-align: justify; hyphens: auto; }
pre { font: .82em/1.45 ui-monospace, Menlo, Consolas, monospace; background: #f3f4f6; padding: .7em .9em; white-space: pre-wrap; overflow-wrap: anywhere; }
pre.output { background: none; border-left: 2px solid #999; }
table { border-collapse: collapse; margin: .8em auto; font-size: .9em; }
th, td { border: 1px solid #777; padding: .2em .6em; vertical-align: top; }
td p, th p { margin: 0; text-align: left; }
img { max-width: 100%; height: auto; }
figure { margin: .8em 0; text-align: center; break-inside: avoid; }
blockquote { margin: .8em 0 .8em 1.5em; font-style: italic; }
.equation { display: flex; align-items: center; gap: 1em; margin: .8em 0; break-inside: avoid; }
.equation math, .equation code { flex: 1; }
.academic { border-left: 3px solid #555; padding-left: .9em; margin: 1em 0; }
.label { font-weight: bold; margin-bottom: .2em; }
.bibliography p { padding-left: 2em; text-indent: -2em; text-align: left; }
.caps { font-variant: small-caps; }
.title-page { text-align: center; padding-top: 18vh; }
.title-page p { text-align: center; }
.subtitle { font-size: 1.3em; }
`;

/** Documento completo para imprimir o guardar como PDF desde el navegador. */
export function printDocument(book: Book, layout: Layout): { html: string; warnings: string[] } {
  const page = PAGES[layout.page];
  const render: Render = { image: (src) => src, math: false, warnings: new Set() };
  const contents = book.sections.filter((s) => s.showTitle)
    .map((s) => `<li style="margin-left:${Math.max(0, s.level)}em">${esc(s.title)}</li>`).join("");
  const body = book.sections.map((s) =>
    `<section${s.level <= 0 ? ' class="break"' : ""}>${sectionBody(s, book, render)}</section>`).join("");
  const html = `<!doctype html><html lang="${esc(book.language)}"><head><meta charset="utf-8"><title>${esc(book.title)}</title><style>
@page { size: ${page.width}mm ${page.height}mm; margin: ${page.margin}mm; @bottom-center { content: counter(page); font-size: 9pt; } }
@page :first { @bottom-center { content: none; } }
body { margin: 0; font-size: ${layout.fontSize}pt; }
.break, .toc { break-before: page; }
.toc ul { list-style: none; padding: 0; }
${BOOK_CSS}</style></head><body><div class="title-page">${titlePage(book)}</div><nav class="toc"><h2>Contenido</h2><ul>${contents}</ul></nav>${body}</body></html>`;
  return { html, warnings: [...book.warnings, ...render.warnings] };
}
