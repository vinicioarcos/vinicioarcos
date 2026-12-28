import type { JSONContent } from "@tiptap/core";
import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, HeadingLevel, ImageRun, LevelFormat, Math, Packer,
  PageNumber, Paragraph, TabStopType, Table, TableCell, TableRow, TextRun, WidthType,
  type IParagraphOptions, type ParagraphChild,
} from "docx";
import { latexToMath } from "docx/math";
import { IMAGE, PAGES, SAFE_LINK, base64Bytes, imageSize, type Book, type Layout, type Run } from "./book";

type Block = Paragraph | Table;
interface Context { indent: number; list?: { ref: "vinetas" | "numeros"; level: number; instance: number }; bold?: boolean }

const TWIPS_PER_MM = 56.7;
const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
const heading = (level: number) => HEADINGS[globalThis.Math.min(5, globalThis.Math.max(0, level))]!;

export async function toDocx(book: Book, layout: Layout): Promise<{ data: Uint8Array; warnings: string[] }> {
  const warnings = new Set(book.warnings);
  const page = PAGES[layout.page];
  const textWidth = globalThis.Math.round((page.width - 2 * page.margin) * TWIPS_PER_MM);
  let instance = 0;
  const shift = book.sections.some((s) => s.level < 0) ? 1 : 0;

  const math = (latex: string): ParagraphChild => {
    try {
      // LibreOffice pinta las marcas de alineación como símbolos: las líneas van centradas.
      const plain = /\\begin\{(aligned|align\*?|split)\}/.test(latex) && !/matrix|cases|array/.test(latex)
        ? latex.replace(/(?<!\\)&/g, "")
        : latex;
      // Una barra suelta se lee como «o lógico» en LibreOffice; «∣» se ve igual y no.
      const safe = plain
        .replace(/(?<!\\left|\\right|\\)\|/g, "\\mid ")
        // «it» (individuo y período) es en LibreOffice la orden de cursiva.
        .replace(/([_^]\{[^{}]*?)(?<![a-zA-Z\\])it(?![a-zA-Z])/g, "$1i\\,t");
      return new Math({ children: latexToMath(safe) });
    } catch {
      warnings.add(`Word no admite la ecuación «${latex.slice(0, 60)}»; aparece como LaTeX.`);
      return new TextRun({ text: latex, font: "Consolas" });
    }
  };
  const inline = (nodes: JSONContent[] = [], context: Context): ParagraphChild[] => nodes.map((n) => {
    if (n.type === "hardBreak") return new TextRun({ break: 1 });
    if (n.type === "inlineMath") return math(String(n.attrs?.latex));
    const has = (type: string) => n.marks?.some((m) => m.type === type);
    const options = {
      text: n.text ?? "", bold: context.bold || has("bold"), italics: has("italic"), strike: has("strike"),
      underline: has("underline") ? {} : undefined, highlight: has("highlight") ? "yellow" as const : undefined,
      ...(has("code") ? { font: "Consolas" } : {}),
    };
    const href = String(n.marks?.find((m) => m.type === "link")?.attrs?.href ?? "");
    return SAFE_LINK.test(href)
      ? new ExternalHyperlink({ link: href, children: [new TextRun({ ...options, style: "Hyperlink" })] })
      : new TextRun(options);
  });
  const paragraph = (children: ParagraphChild[], context: Context, extra: IParagraphOptions = {}) => new Paragraph({
    children,
    ...(context.indent ? { indent: { left: context.indent } } : {}),
    ...(context.list ? { numbering: { reference: context.list.ref, level: context.list.level, instance: context.list.instance } } : {}),
    ...extra,
  });
  const picture = (src: string, alt: string) => {
    const [, kind, data] = IMAGE.exec(src)!;
    const bytes = base64Bytes(data!);
    const size = imageSize(bytes);
    const max = textWidth / 15; // twips a píxeles de 96 ppp
    const scale = globalThis.Math.min(1, max / size.width);
    return new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new ImageRun({
        type: kind === "png" ? "png" : "jpg", data: bytes,
        transformation: { width: globalThis.Math.round(size.width * scale), height: globalThis.Math.round(size.height * scale) },
        altText: { name: alt || "Figura", description: alt, title: alt },
      })],
    });
  };
  const code = (text: string, context: Context, size: number) => text.replace(/\n$/, "").split("\n").map((line) =>
    paragraph([new TextRun({ text: line, font: "Consolas", size })], context, { style: "Codigo" }));
  const table = (rows: { cells: { content: Block[]; columns: number; rows: number; header: boolean }[] }[]) => {
    const columns = globalThis.Math.max(1, ...rows.map((r) => r.cells.reduce((s, c) => s + c.columns, 0)));
    const width = globalThis.Math.floor(textWidth / columns);
    return new Table({
      width: { size: width * columns, type: WidthType.DXA },
      columnWidths: Array<number>(columns).fill(width),
      rows: rows.map((r) => new TableRow({
        children: r.cells.map((c) => new TableCell({
          children: c.content.length ? c.content : [new Paragraph({})],
          columnSpan: c.columns, rowSpan: c.rows, width: { size: width * c.columns, type: WidthType.DXA },
          ...(c.header ? { shading: { fill: "EDEFF2" } } : {}),
          margins: { left: 100, right: 100 },
        })),
      })),
    });
  };
  const styled = (runs: Run[]) => runs.map((r) => new TextRun({ text: r.text, italics: r.i, bold: r.b, superScript: r.sup, subScript: r.sub, smallCaps: r.caps }));

  const blocks = (nodes: JSONContent[] = [], context: Context, level: number): Block[] => nodes.flatMap((n): Block[] => {
    const a = n.attrs ?? {};
    switch (n.type) {
      case "paragraph": return [paragraph(inline(n.content, context), context)];
      case "heading": return [paragraph(inline(n.content, context), context, { heading: heading(level + shift + Number(a.level ?? 1)) })];
      case "bulletList":
      case "orderedList": {
        const ref = n.type === "bulletList" ? "vinetas" as const : "numeros" as const;
        const depth = context.list ? context.list.level + 1 : 0;
        const list = { ref, level: globalThis.Math.min(2, depth), instance: ++instance };
        if (Number(a.start) > 1) warnings.add("Word numera las listas desde 1.");
        return (n.content ?? []).flatMap((item) => (item.content ?? []).flatMap((child, i) => {
          // Solo el primer párrafo del elemento lleva viñeta; el resto se sangra.
          if (i === 0 || child.type === "bulletList" || child.type === "orderedList") return blocks([child], { ...context, list }, level);
          return blocks([child], { indent: 720 * (list.level + 1) }, level);
        }));
      }
      case "blockquote": return blocks(n.content, { ...context, indent: context.indent + 567 }, level);
      case "codeBlock": return code((n.content ?? []).map((c) => c.text ?? "").join(""), context, 18);
      case "horizontalRule": return [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6 } } })];
      case "image": return [picture(String(a.src), String(a.alt ?? ""))];
      case "table": return [table((n.content ?? []).map((row) => ({
        cells: (row.content ?? []).map((cell) => ({
          content: blocks(cell.content, { indent: 0, bold: cell.type === "tableHeader" }, level),
          columns: Number(cell.attrs?.colspan ?? 1), rows: Number(cell.attrs?.rowspan ?? 1), header: cell.type === "tableHeader",
        })),
      }))), new Paragraph({})];
      case "blockMath": return [new Paragraph({
        tabStops: [{ type: TabStopType.CENTER, position: textWidth / 2 }, { type: TabStopType.RIGHT, position: textWidth }],
        children: [new TextRun("\t"), math(String(a.latex)), new TextRun(`\t(${a.number})`)],
      })];
      case "academicBlock": return [
        paragraph([new TextRun({ text: String(a.label), bold: true })], { indent: context.indent + 284 }, { keepNext: true }),
        ...blocks(n.content, { indent: context.indent + 284 }, level),
      ];
      case "bibliography": return book.bibliography.map((r) => new Paragraph({ children: styled(r), indent: { left: 567, hanging: 567 } }));
      case "codeOutput": {
        const run = a.run as { stdout?: string; value?: string; table?: { columns: string[]; rows: string[][] } | null; figures?: string[] };
        const out: Block[] = [run.stdout, run.value].filter(Boolean).flatMap((t) => code(t!, { indent: 284 }, 16));
        if (run.table) out.push(table([run.table.columns, ...run.table.rows].map((cells, i) => ({
          cells: cells.map((text) => ({ content: [new Paragraph({ children: [new TextRun({ text: String(text), bold: !i, size: 18 })] })], columns: 1, rows: 1, header: !i })),
        }))), new Paragraph({}));
        return out.concat((run.figures ?? []).map((src, i) => picture(src, `Gráfico ${i + 1}`)));
      }
      default: return blocks(n.content, context, level);
    }
  });

  const centered = (text: string, size: number, bold = false) =>
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text, size, bold })] });
  const front: Block[] = [
    new Paragraph({ spacing: { before: 2400 } }),
    centered(book.title, 48, true),
    ...(book.subtitle ? [centered(book.subtitle, 30)] : []),
    ...[...book.authors, book.publisher, book.isbn && `ISBN ${book.isbn}`, book.license].filter(Boolean).map((t) => centered(t!, 24)),
    new Paragraph({ pageBreakBefore: true, children: [new TextRun({ text: "Contenido", bold: true, size: 30 })] }),
    ...book.sections.filter((s) => s.showTitle).map((s) => new Paragraph({ text: s.title, indent: { left: 360 * globalThis.Math.max(0, s.level + shift) } })),
  ];
  const body = book.sections.flatMap((s): Block[] => [
    ...(s.showTitle
      ? [new Paragraph({ text: s.title, heading: heading(s.level + shift), pageBreakBefore: s.level <= 0 })]
      : [new Paragraph({ pageBreakBefore: true })]),
    ...blocks(s.content, { indent: 0 }, globalThis.Math.max(0, s.level)),
  ]);

  const levels = (format: (typeof LevelFormat)[keyof typeof LevelFormat], text: (level: number) => string) =>
    [0, 1, 2].map((level) => ({ level, format, text: text(level), alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } } }));
  const document = new Document({
    title: book.title,
    creator: book.authors.join(", ") || "ARCWriter Studio",
    styles: {
      default: { document: { run: { font: "Cambria", size: layout.fontSize * 2 }, paragraph: { spacing: { after: 120, line: 276, lineRule: "auto" } } } },
      paragraphStyles: [{ id: "Codigo", name: "Código", basedOn: "Normal", quickFormat: true, paragraph: { spacing: { after: 0, line: 240, lineRule: "auto" } } }],
    },
    numbering: { config: [
      { reference: "vinetas", levels: levels(LevelFormat.BULLET, (l) => ["•", "–", "·"][l]!) },
      { reference: "numeros", levels: levels(LevelFormat.DECIMAL, (l) => `%${l + 1}.`) },
    ] },
    sections: [{
      properties: {
        page: {
          size: { width: globalThis.Math.round(page.width * TWIPS_PER_MM), height: globalThis.Math.round(page.height * TWIPS_PER_MM) },
          margin: { top: page.margin * TWIPS_PER_MM, bottom: page.margin * TWIPS_PER_MM, left: page.margin * TWIPS_PER_MM, right: page.margin * TWIPS_PER_MM },
        },
        titlePage: true,
      },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }) },
      children: [...front, ...body],
    }],
  });
  return { data: new Uint8Array(await Packer.toArrayBuffer(document)), warnings: [...warnings] };
}
