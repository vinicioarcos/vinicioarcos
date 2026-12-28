// El motor de Python sale de la dependencia y se sirve desde la propia app.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/pyodide", { recursive: true });
for (const file of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"]) {
  cpSync(`node_modules/pyodide/${file}`, `public/pyodide/${file}`);
}
