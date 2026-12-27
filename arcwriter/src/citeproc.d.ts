declare module "citeproc" {
  interface Sys {
    retrieveLocale(lang: string): string;
    retrieveItem(id: string): unknown;
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  class Engine {
    constructor(sys: Sys, style: string, lang?: string, forceLang?: boolean);
    rebuildProcessorState(citations: unknown[], mode: "text" | "html"): [string, number, string][];
    makeBibliography(): false | [unknown, string[]];
    setOutputFormat(format: "html" | "text"): void;
  }
  const CSL: { Engine: typeof Engine };
  export default CSL;
}
declare module "@citation-js/core" {
  export class Cite {
    constructor(data: unknown, options?: { forceType?: string });
    data: unknown[];
    format(type: string): unknown;
  }
}
declare module "@citation-js/plugin-bibtex";
declare module "@citation-js/plugin-ris";
