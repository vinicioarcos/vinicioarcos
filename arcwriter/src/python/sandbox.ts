/**
 * Documento aislado donde corre Python, cargado con `srcdoc` y `sandbox="allow-scripts"`:
 * origen opaco (sin IndexedDB, cookies ni sesión) y sin más red que la descarga del motor.
 * Se usa `srcdoc` porque Chrome niega el acceso a localhost a un marco aislado cargado por URL.
 */

// Se ejecuta dentro de un worker: un bucle infinito no bloquea la aplicación.
const WORKER = String.raw`
const HARNESS = [
  "import sys, io, json, base64, os",
  "os.environ['MPLBACKEND'] = 'Agg'",
  "from pyodide.code import eval_code_async",
  "_value = await eval_code_async(_source, globals={'__name__': '__main__'})",
  "_out = {'value': '', 'table': None, 'figures': []}",
  "if 'matplotlib.pyplot' in sys.modules:",
  "    _plt = sys.modules['matplotlib.pyplot']",
  "    for _n in _plt.get_fignums()[:4]:",
  "        _buffer = io.BytesIO()",
  "        _plt.figure(_n).savefig(_buffer, format='png', dpi=110, bbox_inches='tight')",
  "        _out['figures'].append('data:image/png;base64,' + base64.b64encode(_buffer.getvalue()).decode())",
  "_pd = sys.modules.get('pandas')",
  "if _pd is not None and isinstance(_value, (_pd.DataFrame, _pd.Series)):",
  "    _frame = _value.to_frame() if isinstance(_value, _pd.Series) else _value",
  "    _head = _frame.head(50).iloc[:, :20]",
  "    _out['table'] = {'columns': [''] + [str(c) for c in _head.columns], 'rows': [[str(i)] + [str(v) for v in r] for i, r in zip(_head.index, _head.itertuples(index=False, name=None))], 'total': len(_frame)}",
  "elif _value is not None:",
  "    _out['value'] = repr(_value)[:5000]",
  "json.dumps(_out)",
].join("\n");

self.onmessage = async ({ data }) => {
  let stdout = "";
  const print = (line) => { if (stdout.length < 20000) stdout += line + "\n"; };
  const done = (extra) => self.postMessage({ type: "result", stdout: stdout.slice(0, 20000), value: "", table: null, figures: [], error: "", ...extra });
  try {
    const { loadPyodide, version } = await import(data.base + "pyodide.mjs");
    const py = await loadPyodide({ indexURL: data.base, stdout: print, stderr: print });
    await py.loadPackagesFromImports(data.code, { messageCallback() {}, errorCallback() {} });
    for (const file of data.files) py.FS.writeFile(file.name, file.data);
    py.globals.set("_source", data.code);
    self.postMessage({ type: "ready" });
    const started = performance.now();
    const out = JSON.parse(await py.runPythonAsync(HARNESS));
    done({ ...out, engine: "Pyodide " + version, ms: Math.round(performance.now() - started) });
  } catch (error) {
    done({ error: String(error && error.message || error).slice(-4000), engine: "Pyodide", ms: 0 });
  }
};
`;

export function sandboxPolicy(base: string): string {
  return [
    "default-src 'none'",
    `script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: ${base}`,
    "worker-src blob:", `connect-src ${base}`, "base-uri 'none'", "form-action 'none'",
  ].join("; ");
}

/** `origin` es el de la propia aplicación; el código del usuario nunca se incrusta aquí. */
export function sandboxDocument(origin: string): string {
  const base = `${new URL(origin).origin}/pyodide/`;
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${sandboxPolicy(base)}"><script>
const base = ${JSON.stringify(base)};
const source = ${JSON.stringify(WORKER).replace(/</g, "\\u003c")};
addEventListener("message", (event) => {
  if (event.source !== parent || typeof event.data?.code !== "string") return;
  const worker = new Worker(URL.createObjectURL(new Blob([source], { type: "text/javascript" })));
  worker.onmessage = (m) => parent.postMessage(m.data, "*");
  worker.onerror = (e) => parent.postMessage({ type: "result", error: "No se pudo iniciar Python. " + (e.message || ""), engine: "Pyodide", ms: 0 }, "*");
  worker.postMessage({ ...event.data, base });
}, { once: true });
parent.postMessage({ type: "sandbox" }, "*");
</script>`;
}
