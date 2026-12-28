import type { PDFDocumentProxy } from "pdfjs-dist";

/** Versión «legacy»: la moderna exige funciones que no todos los navegadores tienen. */
export async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs as unknown as typeof import("pdfjs-dist");
}

export async function openPdf(data: Blob) {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({
    data: new Uint8Array(await data.arrayBuffer()),
    cMapUrl: "/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/", iccUrl: "/pdfjs/iccs/", enableXfa: false,
  });
  return { pdfjs, task, doc: await task.promise };
}

export async function pageText(doc: PDFDocumentProxy, page: number): Promise<string> {
  const content = await (await doc.getPage(page)).getTextContent();
  return content.items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : "")).join("");
}
