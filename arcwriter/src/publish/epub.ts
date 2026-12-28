import { strToU8, zipSync, type Zippable } from "fflate";
import { IMAGE, base64Bytes, type Book } from "./book";
import { BOOK_CSS, esc, sectionBody, titlePage, type Render } from "./html";

export function toEpub(book: Book): { data: Uint8Array; warnings: string[] } {
  const images = new Map<string, { name: string; type: string; bytes: Uint8Array }>();
  const warnings = new Set(book.warnings);
  const page = (title: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${esc(book.language)}" xml:lang="${esc(book.language)}">
<head><meta charset="utf-8" /><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css" /></head>
<body>${body}</body></html>`;

  const chapters = book.sections.map((section, i) => {
    const render: Render = {
      math: false, warnings,
      image: (src) => {
        let found = images.get(src);
        if (!found) {
          const [, kind, data] = IMAGE.exec(src)!;
          found = { name: `img${images.size + 1}.${kind === "png" ? "png" : "jpg"}`, type: `image/${kind}`, bytes: base64Bytes(data!) };
          images.set(src, found);
        }
        return `images/${found.name}`;
      },
    };
    const body = sectionBody(section, book, render) || "<p></p>";
    return { name: `s${i + 1}.xhtml`, section, math: render.math, xml: page(section.title, body) };
  });

  // Índice anidado: un nivel solo puede abrirse dentro de un elemento de la lista.
  let toc = "";
  const open: number[] = [];
  for (const { name, section } of chapters) {
    if (open.length && section.level > open.at(-1)!) toc += "<ol>";
    else if (open.length) {
      toc += "</li>";
      open.pop();
      while (open.length && section.level <= open.at(-1)!) { toc += "</ol></li>"; open.pop(); }
    }
    open.push(section.level);
    toc += `<li><a href="${name}">${esc(section.title)}</a>`;
  }
  toc += "</li>" + "</ol></li>".repeat(Math.max(0, open.length - 1));

  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />',
    '<item id="title" href="title.xhtml" media-type="application/xhtml+xml" />',
    '<item id="css" href="style.css" media-type="text/css" />',
    ...chapters.map((c, i) => `<item id="s${i + 1}" href="${c.name}" media-type="application/xhtml+xml"${c.math ? ' properties="mathml"' : ""} />`),
    ...[...images.values()].map((m, i) => `<item id="i${i + 1}" href="images/${m.name}" media-type="${m.type}" />`),
  ];
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${esc(book.language)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">urn:uuid:${esc(book.id)}</dc:identifier>
<dc:title>${esc(book.title)}</dc:title>
<dc:language>${esc(book.language)}</dc:language>
${book.authors.map((a) => `<dc:creator>${esc(a)}</dc:creator>`).join("")}
${book.publisher ? `<dc:publisher>${esc(book.publisher)}</dc:publisher>` : ""}
${book.license ? `<dc:rights>${esc(book.license)}</dc:rights>` : ""}
<meta property="dcterms:modified">${new Date(book.modified).toISOString().slice(0, 19)}Z</meta>
</metadata>
<manifest>${manifest.join("\n")}</manifest>
<spine><itemref idref="title" />${chapters.map((_, i) => `<itemref idref="s${i + 1}" />`).join("")}</spine>
</package>`;

  const files: Zippable = {
    // El estándar exige este archivo primero y sin comprimir.
    mimetype: [strToU8("application/epub+zip"), { level: 0 }],
    "META-INF/container.xml": strToU8('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    "OEBPS/content.opf": strToU8(opf),
    "OEBPS/nav.xhtml": strToU8(page("Contenido", `<nav epub:type="toc"><h1>Contenido</h1><ol>${toc || '<li><a href="title.xhtml">Portada</a></li>'}</ol></nav>`)),
    "OEBPS/title.xhtml": strToU8(page(book.title, `<div class="title-page">${titlePage(book)}</div>`)),
    "OEBPS/style.css": strToU8(BOOK_CSS),
  };
  for (const c of chapters) files[`OEBPS/${c.name}`] = strToU8(c.xml);
  for (const m of images.values()) files[`OEBPS/images/${m.name}`] = m.bytes;
  return { data: zipSync(files), warnings: [...warnings] };
}
