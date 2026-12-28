// PDF.js carga estos auxiliares por URL; se copian de la dependencia para no versionarlos.
import { cpSync } from "node:fs";

for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  cpSync(`node_modules/pdfjs-dist/${dir}`, `public/pdfjs/${dir}`, { recursive: true });
}
