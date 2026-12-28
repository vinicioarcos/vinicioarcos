// Descarga las librerías científicas y sus dependencias, verificando cada archivo.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : ["numpy", "pandas", "matplotlib", "scipy", "statsmodels"];
const lock = JSON.parse(readFileSync("node_modules/pyodide/pyodide-lock.json", "utf8"));
const { version } = JSON.parse(readFileSync("node_modules/pyodide/package.json", "utf8"));
const base = `https://cdn.jsdelivr.net/pyodide/v${version}/full/`;

const all = new Set();
const add = (name) => {
  const key = name.toLowerCase();
  const entry = lock.packages[key];
  if (!entry) throw new Error(`Paquete desconocido: ${name}`);
  if (all.has(key)) return;
  all.add(key);
  entry.depends.forEach(add);
};
names.forEach(add);

mkdirSync("public/pyodide", { recursive: true });
const hash = (data) => createHash("sha256").update(data).digest("hex");
for (const name of all) {
  const { file_name: file, sha256 } = lock.packages[name];
  const path = `public/pyodide/${file}`;
  if (existsSync(path) && hash(readFileSync(path)) === sha256) continue;
  const response = await fetch(base + file);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (hash(data) !== sha256) throw new Error(`${file}: la huella no coincide; descarga descartada.`);
  writeFileSync(path, data);
  console.log(`${file} (${(data.length / 1024 / 1024).toFixed(1)} MB)`);
}
console.log(`Listo: ${all.size} paquetes en public/pyodide.`);
