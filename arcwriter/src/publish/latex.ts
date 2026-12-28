import type { JSONContent } from "@tiptap/core";
import { strToU8, zipSync, type Zippable } from "fflate";
import { IMAGE, PAGES, SAFE_LINK, base64Bytes, imageSize, type Book, type Layout, type Run } from "./book";

const SYMBOLS: Record<string, string> = {
  "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "ε": "varepsilon", "θ": "theta", "λ": "lambda", "μ": "mu",
  "π": "pi", "ρ": "rho", "σ": "sigma", "τ": "tau", "φ": "varphi", "χ": "chi", "ψ": "psi", "ω": "omega",
  "Δ": "Delta", "Σ": "Sigma", "Ω": "Omega", "≤": "leq", "≥": "geq", "≠": "neq", "≈": "approx", "±": "pm",
  "×": "times", "→": "rightarrow", "←": "leftarrow", "∞": "infty", "∑": "sum", "∫": "int", "∈": "in", "−": "",
};
const SPECIAL: Record<string, string> = {
  "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", $: "\\$", "&": "\\&", "#": "\\#", "^": "\\textasciicircum{}",
  _: "\\_", "%": "\\%", "~": "\\textasciitilde{}",
};
export const tex = (s: string) => Array.from(s, (c) =>
  SPECIAL[c] ?? (c === "−" ? "\\ensuremath{-}" : SYMBOLS[c] ? `\\ensuremath{\\${SYMBOLS[c]}}` : c)).join("");

/** Órdenes que leen o escriben archivos o redefinen TeX: nunca pasan desde una ecuación. */
const UNSAFE = /\\(input|include|openin|openout|read|write|immediate|catcode|csname|def|edef|gdef|xdef|let|newcommand|renewcommand|usepackage|special|directlua|loop)(?![a-zA-Z])|\^\^/;

export function toLatex(book: Book, layout: Layout): { data: Uint8Array; source: string; warnings: string[] } {
  const warnings = new Set(book.warnings);
  const files: Zippable = {};
  const images = new Map<string, string>();

  const image = (src: string) => {
    let name = images.get(src);
    const [, kind, data] = IMAGE.exec(src)!;
    const bytes = base64Bytes(data!);
    if (!name) {
      name = `images/img${images.size + 1}.${kind === "png" ? "png" : "jpg"}`;
      images.set(src, name);
      files[name] = bytes;
    }
    // Fracción del ancho de línea: las imágenes pequeñas no se agrandan.
    const width = Math.min(1, imageSize(bytes).width / 600).toFixed(2);
    return `\\begin{center}\\includegraphics[width=${width}\\linewidth,height=0.8\\textheight,keepaspectratio]{${name}}\\end{center}\n`;
  };
  const math = (latex: string) => {
    if (UNSAFE.test(latex)) {
      warnings.add("Se omitió una ecuación con órdenes de TeX no permitidas.");
      return null;
    }
    // Una línea en blanco cierra el modo matemático.
    return latex.replace(/\n\s*\n/g, "\n").trim();
  };
  const verbatim = (text: string) =>
    `\\begin{verbatim}\n${text.replace(/\\end\{verbatim\}/g, "\\end {verbatim}")}\n\\end{verbatim}\n`;
  const runs = (list: Run[]) => list.map((r) => {
    let out = tex(r.text);
    if (r.i) out = `\\textit{${out}}`;
    if (r.b) out = `\\textbf{${out}}`;
    if (r.caps) out = `\\textsc{${out}}`;
    if (r.sup) out = `\\textsuperscript{${out}}`;
    if (r.sub) out = `\\textsubscript{${out}}`;
    return out;
  }).join("");
  const table = (rows: string[][]) => {
    const columns = Math.max(1, ...rows.map((r) => r.length));
    const width = (0.92 / columns).toFixed(3);
    return `\\begin{center}\\small\\begin{longtable}{|${`p{${width}\\linewidth}|`.repeat(columns)}}\n\\hline\n${rows.map((r) =>
      `${[...r, ...Array<string>(columns - r.length).fill("")].join(" & ")} \\\\ \\hline`).join("\n")}\n\\end{longtable}\\end{center}\n`;
  };

  const node = (n: JSONContent, level: number): string => {
    const inner = () => (n.content ?? []).map((c) => node(c, level)).join("");
    const a = n.attrs ?? {};
    switch (n.type) {
      case "text": return (n.marks ?? []).reduce((out, mark) => {
        const command = { bold: "textbf", italic: "textit", underline: "underline", code: "texttt" }[mark.type];
        if (command) return `\\${command}{${out}}`;
        const href = String(mark.attrs?.href ?? "");
        if (mark.type !== "link" || !SAFE_LINK.test(href)) return out;
        return `\\href{${encodeURI(href).replace(/%25/g, "%").replace(/[%#]/g, "\\$&")}}{${out}}`;
      }, tex(n.text ?? ""));
      case "paragraph": return `${inner()}\n\n`;
      case "heading": {
        const command = ["section", "subsection", "subsubsection", "paragraph"][Math.min(3, level + Number(a.level ?? 1) - 1)]!;
        return `\\${command}{${inner()}}\n`;
      }
      case "bulletList": return `\\begin{itemize}\n${inner()}\\end{itemize}\n`;
      case "orderedList": return `\\begin{enumerate}\n${Number(a.start) > 1 ? `\\setcounter{enumi}{${Number(a.start) - 1}}\n` : ""}${inner()}\\end{enumerate}\n`;
      case "listItem": return `\\item{} ${inner().trim()}\n`;
      case "blockquote": return `\\begin{quote}\n${inner()}\\end{quote}\n`;
      case "codeBlock": return `{\\small\n${verbatim((n.content ?? []).map((c) => c.text ?? "").join(""))}}\n`;
      case "horizontalRule": return "\\begin{center}\\rule{0.4\\linewidth}{0.4pt}\\end{center}\n";
      case "hardBreak": return "\\newline{}";
      case "image": return image(String(a.src));
      case "table": return table((n.content ?? []).map((row) => (row.content ?? []).flatMap((cell) => {
        const text = (cell.content ?? []).map((c) => node(c, level).trim()).join(" \\newline{} ");
        const content = cell.type === "tableHeader" ? `\\textbf{${text}}` : text;
        return [content, ...Array<string>(Math.max(0, Number(cell.attrs?.colspan ?? 1) - 1)).fill("")];
      })));
      case "inlineMath": {
        const latex = math(String(a.latex));
        return latex === null ? tex(String(a.latex)) : `$${latex}$`;
      }
      case "blockMath": {
        const latex = math(String(a.latex));
        if (latex === null) return verbatim(String(a.latex));
        const body = latex.replace(/\\begin\{(align|gather)\*?\}/g, "\\begin{$1ed}").replace(/\\end\{(align|gather)\*?\}/g, "\\end{$1ed}");
        return `\\begin{equation}\n${body}\n\\end{equation}\n`;
      }
      case "academicBlock": return `\\begin{quote}\n\\textbf{${tex(String(a.label))}.} ${inner().trim()}\n\\end{quote}\n`;
      case "bibliography": return `\\begin{hangparas}\n${book.bibliography.map((r) => `${runs(r)}\n\n`).join("")}\\end{hangparas}\n`;
      case "codeOutput": {
        const run = a.run as { stdout?: string; value?: string; table?: { columns: string[]; rows: string[][] } | null; figures?: string[] };
        const text = [run.stdout, run.value].filter(Boolean).map((t) => `{\\footnotesize\n${verbatim(t!.trimEnd())}}\n`).join("");
        const data = run.table ? table([run.table.columns, ...run.table.rows].map((r) => r.map(tex))) : "";
        return text + data + (run.figures ?? []).map(image).join("");
      }
      default: return inner();
    }
  };

  const body = book.sections.map((s) => {
    const command = s.level < 0 ? "part" : ["chapter", "section", "subsection", "subsubsection", "paragraph"][Math.min(4, s.level)]!;
    const title = s.showTitle ? `\\${command}{${tex(s.title)}}\n` : "\\clearpage\n";
    return title + s.content.map((n) => node(n, Math.max(0, s.level))).join("");
  }).join("\n");

  const page = PAGES[layout.page];
  const source = `% Compilar dos veces con: xelatex main.tex
\\documentclass[${layout.fontSize}pt,openany]{book}
\\usepackage{fontspec}
\\usepackage[${book.language === "en" ? "english" : "spanish,es-noshorthands,es-tabla"}]{babel}
\\usepackage[paperwidth=${page.width}mm,paperheight=${page.height}mm,margin=${page.margin}mm]{geometry}
% Fuente de código con letras griegas, si está instalada.
\\IfFontExistsTF{DejaVu Sans Mono}{\\setmonofont{DejaVu Sans Mono}[Scale=0.85]}{}
\\usepackage{amsmath,amssymb,graphicx,longtable}
% Parte las líneas de código largas (fvextra viene en TeX Live completo y en Overleaf).
\\IfFileExists{fvextra.sty}{\\usepackage{fvextra}\\RecustomVerbatimEnvironment{verbatim}{Verbatim}{breaklines,breakanywhere}}{}
\\usepackage[hidelinks]{hyperref}
\\setcounter{secnumdepth}{-2}
\\numberwithin{equation}{part}
\\renewcommand{\\theequation}{\\arabic{equation}}
\\makeatletter\\@removefromreset{equation}{part}\\@removefromreset{equation}{chapter}\\makeatother
\\newenvironment{hangparas}{\\setlength{\\parindent}{0pt}\\everypar{\\hangindent=2em\\hangafter=1}}{\\par}
\\title{${tex(book.title)}${book.subtitle ? ` \\\\ \\large ${tex(book.subtitle)}` : ""}}
\\author{${book.authors.map(tex).join(" \\and ")}}
\\date{${tex([book.publisher, book.isbn && `ISBN ${book.isbn}`, book.license].filter(Boolean).join(". "))}}
\\begin{document}
\\maketitle
\\tableofcontents
${body}
\\end{document}
`;
  files["main.tex"] = strToU8(source);
  return { data: zipSync(files), source, warnings: [...warnings] };
}
