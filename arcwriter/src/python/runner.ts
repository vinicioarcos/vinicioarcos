import type { RunOutput } from "./result";
import { sandboxDocument } from "./sandbox";

export interface PyFile { name: string; data: Uint8Array }

const LOAD_LIMIT = 90_000;
export const RUN_LIMIT = 30_000;

/** Cada ejecución usa un intérprete nuevo: el resultado no depende de ejecuciones anteriores. */
export function runPython(code: string, files: PyFile[], signal: AbortSignal, onReady?: () => void): Promise<RunOutput> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.hidden = true;
    frame.title = "Python aislado";
    frame.srcdoc = sandboxDocument(location.origin);
    let timer = 0;
    const finish = (out: Partial<RunOutput>) => {
      clearTimeout(timer);
      removeEventListener("message", listen);
      signal.removeEventListener("abort", stop);
      // Quitar el marco termina el worker, aunque esté en un bucle infinito.
      frame.remove();
      resolve({ stdout: "", value: "", error: "", table: null, figures: [], engine: "Pyodide", ms: 0, ...out });
    };
    const stop = () => finish({ error: "Ejecución detenida." });
    const limit = (ms: number, message: string) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => finish({ error: message }), ms);
    };
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      const data = event.data as { type?: string } & Partial<RunOutput>;
      if (data.type === "sandbox") frame.contentWindow!.postMessage({ code, files }, "*");
      else if (data.type === "ready") { limit(RUN_LIMIT, `Se superó el límite de ${RUN_LIMIT / 1000} segundos.`); onReady?.(); }
      else if (data.type === "result") {
        const { stdout = "", value = "", error = "", table = null, figures = [], engine = "Pyodide", ms = 0 } = data;
        finish({ stdout, value, error, table, figures, engine, ms });
      }
    };
    addEventListener("message", listen);
    signal.addEventListener("abort", stop);
    limit(LOAD_LIMIT, "Python no terminó de cargar. Comprueba tu conexión e inténtalo de nuevo.");
    document.body.append(frame);
  });
}
