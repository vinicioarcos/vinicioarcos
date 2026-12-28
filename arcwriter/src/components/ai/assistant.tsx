"use client";
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { agent, AGENTS, DEFAULT_MODEL, MAX_SOURCE_CHARS, MODELS, type AgentId, type ModelId } from "@/ai/agents";
import type { AiEvent, AiRequest, AiStatus } from "@/ai/protocol";
import { chunk, fit, rank, type Fragment } from "@/ai/retrieve";
import { capture, replaceSelection, toParagraphs, type Captured } from "@/ai/selection";
import { getRepository, supabase } from "@/data/client";
import { isLink } from "@/domain/library";
import type { KnowledgeEntry } from "@/domain/knowledge";
import { describe } from "@/domain/references";
import { childrenOf } from "@/domain/tree";
import type { DocNode, Reference } from "@/domain/types";
import { plainText } from "@/domain/words";
import { Button, Field } from "../ui";

const SCOPES = {
  none: "Ningún contexto adicional", section: "Sección actual", chapter: "Capítulo actual", manuscript: "Manuscrito completo",
  library: "Biblioteca de investigación", knowledge: "Base de conocimiento",
} as const;
type Scope = keyof typeof SCOPES;

const headers = async (): Promise<Record<string, string>> => {
  const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

const subtree = (nodes: DocNode[], root: DocNode): DocNode[] => [root, ...childrenOf(nodes, root.id).flatMap((c) => subtree(nodes, c))];
const fromNodes = (list: DocNode[]) => list.flatMap((n) => chunk(n.id, n.title, plainText(n.content)));

export interface AssistantProps {
  projectId: string;
  node: DocNode;
  nodes: DocNode[];
  language: string;
  references: Reference[];
  knowledge: KnowledgeEntry[];
  getEditor(): Editor | null;
  /** Guarda la versión previa antes de que la IA modifique el texto. */
  onBeforeApply(): Promise<void>;
  onKeep(title: string, body: string): Promise<void>;
}

async function gather(scope: Scope, props: AssistantProps): Promise<Fragment[]> {
  const { nodes, node, projectId } = props;
  if (scope === "section") return fromNodes([node]);
  if (scope === "chapter") {
    let top = node;
    while (top.parentId) top = nodes.find((n) => n.id === top.parentId)!;
    return fromNodes(subtree(nodes, top));
  }
  if (scope === "manuscript") return fromNodes(childrenOf(nodes, null).flatMap((n) => subtree(nodes, n)));
  if (scope === "knowledge") return props.knowledge.filter((e) => !e.deletedAt).flatMap((e) => chunk(e.id, e.title, e.body || e.title));
  if (scope !== "library") return [];
  const repo = getRepository();
  const out: Fragment[] = [];
  const files = (await repo.listFiles(projectId)).filter((f) => !f.deletedAt && !isLink(f));
  for (const f of files) {
    if (f.mime === "application/pdf") {
      const { openPdf, pageText } = await import("../library/pdf");
      const pdf = await openPdf(await repo.getFileData(f));
      for (let p = 1; p <= pdf.doc.numPages; p++) out.push(...chunk(`${f.id}-${p}`, `${f.name}, p. ${p}`, await pageText(pdf.doc, p)));
      await pdf.task.destroy();
    } else if (f.mime.startsWith("text/")) out.push(...chunk(f.id, f.name, (await (await repo.getFileData(f)).text()).slice(0, 200_000)));
  }
  for (const a of await repo.listAnnotations(projectId)) {
    const file = files.find((f) => f.id === a.fileId);
    if (file && !a.deletedAt && (a.quote || a.comment)) out.push(...chunk(a.id, `Anotación en ${file.name}, p. ${a.page}`, `${a.quote}\n${a.comment}`));
  }
  for (const r of props.references.filter((r) => !r.deletedAt)) {
    out.push(...chunk(r.id, describe(r.csl), [describe(r.csl), r.csl.abstract, r.notes].filter((v) => typeof v === "string" && v).join("\n")));
  }
  return out;
}

interface Result {
  agent: AgentId;
  sent: Fragment[];
  captured: Captured | null;
  text: string;
  cites: { source: number; quote: string }[];
  done: Extract<AiEvent, { t: "done" }> | null;
}

export function Assistant(props: AssistantProps) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [agentId, setAgent] = useState<AgentId>("escritor");
  const [model, setModel] = useState<ModelId>(DEFAULT_MODEL);
  const [scope, setScope] = useState<Scope>("none");
  const [instruction, setInstruction] = useState("");
  const [preview, setPreview] = useState<{ captured: Captured | null; fragments: Fragment[]; omitted: number; off: Set<string> } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/ai", { headers: await headers() });
    setStatus(await response.json());
  }, []);
  useEffect(() => { void Promise.resolve().then(refresh).catch(() => setError("No se pudo consultar el estado del asistente.")); }, [refresh]);

  async function prepare() {
    setError(""); setNotice(""); setResult(null); setBusy(true);
    try {
      const editor = props.getEditor();
      const captured = editor ? capture(editor.state) : null;
      const all = await gather(scope, props);
      const ordered = scope === "section" || scope === "chapter" ? all : rank(all, `${instruction} ${captured?.text ?? ""}`);
      const fragments = fit(ordered, Math.min(MAX_SOURCE_CHARS, ordered === all ? 150_000 : 60_000));
      setPreview({ captured, fragments, omitted: all.length - fragments.length, off: new Set() });
    } catch (e) {
      setError(`No se pudo preparar el contexto: ${(e as Error).message}`);
    }
    setBusy(false);
  }

  async function send() {
    if (!preview) return;
    const sent = preview.fragments.filter((f) => !preview.off.has(f.id));
    const run: Result = { agent: agentId, sent, captured: preview.captured, text: "", cites: [], done: null };
    const request: AiRequest = {
      agent: agentId, model, instruction: instruction.trim(), selection: preview.captured?.text ?? "", language: props.language,
      sources: sent.map((f) => ({ title: f.title.slice(0, 300), text: f.text })),
    };
    setPreview(null); setResult(run); setBusy(true); setError("");
    abort.current = new AbortController();
    try {
      const response = await fetch("/api/ai", { method: "POST", headers: await headers(), body: JSON.stringify(request), signal: abort.current.signal });
      if (!response.ok || !response.body) throw new Error((await response.json().catch(() => null))?.error ?? `Error ${response.status}`);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const event = JSON.parse(line) as AiEvent;
          if (event.t === "text") run.text += event.text;
          else if (event.t === "cite") run.cites.push(event);
          else if (event.t === "done") run.done = event;
          else throw new Error(event.message);
        }
        setResult({ ...run });
      }
      if (!run.done) throw new Error("La respuesta se interrumpió.");
    } catch (e) {
      setError((e as Error).name === "AbortError" ? "Petición detenida." : (e as Error).message);
    }
    setBusy(false);
    await refresh().catch(() => {});
  }

  const complete = result?.done?.stop === "end_turn" && !!result.text.trim();
  const rewrite = !!result && !!agent(result.agent).rewrite && !!result.captured;

  async function apply(mode: "replace" | "below") {
    const editor = props.getEditor();
    if (!editor || !result) return;
    setError("");
    try {
      await props.onBeforeApply();
      if (mode === "replace") editor.view.dispatch(replaceSelection(editor.state, result.captured!, result.text.trim()));
      else {
        const end = result.captured && result.captured.to <= editor.state.doc.content.size
          ? editor.state.doc.resolve(result.captured.to).after(1) : editor.state.doc.content.size;
        editor.commands.insertContentAt(end, toParagraphs(result.text));
      }
      setResult(null);
      setNotice("Propuesta aplicada. El texto anterior quedó en Historial y puedes deshacer con Ctrl+Z.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!status) return <p className="text-muted">{error || "Consultando el asistente…"}</p>;
  if (!status.enabled) {
    return (
      <div className="grid gap-2">
        <p role="status">{status.reason}</p>
        <p className="text-xs text-muted">La clave de Anthropic se configura en el servidor, nunca en el navegador. Consulta «Asistente de IA» en el README.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <Field label="Asistente">
        <select className="input" value={agentId} onChange={(e) => { setAgent(e.target.value as AgentId); setPreview(null); }}>
          {Object.entries(AGENTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </Field>
      <Field label="Modelo">
        <select className="input" value={model} onChange={(e) => setModel(e.target.value as ModelId)}>
          {Object.entries(MODELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </Field>
      <Field label="Contexto">
        <select className="input" value={scope} onChange={(e) => { setScope(e.target.value as Scope); setPreview(null); }}>
          {Object.entries(SCOPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <Field label="Qué necesitas">
        <textarea className="input" rows={3} maxLength={4000} value={instruction} placeholder={agent(agentId).example}
          onChange={(e) => { setInstruction(e.target.value); setPreview(null); }} />
      </Field>
      <p className="text-xs text-muted">Si seleccionas texto en el manuscrito, el asistente trabaja sobre él.</p>
      <Button variant="outline" disabled={busy || !instruction.trim()} onClick={() => void prepare()}>Revisar lo que se enviará</Button>

      {preview && (
        <section aria-label="Envío" className="grid gap-2 border-t border-line pt-2">
          <p>Se enviará a Anthropic (Claude): tu petición{preview.captured ? `, la selección (${preview.captured.text.length} caracteres)` : ""} y {preview.fragments.length - preview.off.size} fragmento(s).</p>
          {preview.omitted > 0 && <p className="text-xs text-muted">{preview.omitted} fragmento(s) quedaron fuera por tamaño; se eligieron por coincidencia de palabras.</p>}
          <ul className="max-h-48 overflow-auto">
            {preview.fragments.map((f) => (
              <li key={f.id}>
                <label className="flex gap-2 text-xs">
                  <input type="checkbox" checked={!preview.off.has(f.id)} onChange={() => {
                    const off = new Set(preview.off);
                    if (!off.delete(f.id)) off.add(f.id);
                    setPreview({ ...preview, off });
                  }} />
                  <span title={f.text.slice(0, 600)}><b>{f.title}</b>: {f.text.slice(0, 80)}…</span>
                </label>
              </li>
            ))}
          </ul>
          <Button variant="primary" onClick={() => void send()}>Enviar a Claude</Button>
        </section>
      )}

      {busy && <Button onClick={() => abort.current?.abort()}>Detener</Button>}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {notice && <p role="status">{notice}</p>}

      {result && (
        <section aria-label="Propuesta" className="grid gap-2 border-t border-line pt-2">
          <h3 className="font-semibold">Propuesta generada por IA, sin verificar</h3>
          {rewrite && (<><p className="text-xs text-muted">Antes</p><p className="font-serif whitespace-pre-wrap text-muted">{result.captured!.text}</p><p className="text-xs text-muted">Después</p></>)}
          <p className="font-serif whitespace-pre-wrap" data-testid="ai-text">{result.text || "…"}</p>
          {result.cites.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold">Fuentes recuperadas de tu material</h4>
              <ul aria-label="Fuentes">
                {result.cites.map((c, i) => (
                  <li key={i} className="text-xs"><b>{result.sent[c.source]?.title ?? "Fragmento"}</b>: «{c.quote.slice(0, 200)}»</li>
                ))}
              </ul>
            </div>
          )}
          {result.done && (
            <p className="text-xs text-muted">
              {result.done.model}, {result.done.inputTokens + result.done.outputTokens} tokens, ${result.done.costUsd.toFixed(4)}
              {result.done.fallback ? ". Respondió en parte un modelo de respaldo" : ""}
            </p>
          )}
          {result.done && !complete && <p role="alert" className="text-danger">{result.done.stop === "refusal" ? "El modelo declinó esta petición." : "La respuesta está incompleta; no se puede aplicar."}</p>}
          {result.captured?.hasMarks && rewrite && <p className="text-xs text-muted">Al sustituir se pierde el formato (negritas, cursivas, enlaces) de la selección.</p>}
          {!busy && (
            <div className="flex flex-wrap gap-1">
              {complete && rewrite && result.captured!.replaceable && <Button variant="primary" onClick={() => void apply("replace")}>Sustituir selección</Button>}
              {complete && <Button variant="outline" onClick={() => void apply("below")}>Insertar debajo</Button>}
              {complete && <Button onClick={() => void props.onKeep(`${agent(result.agent).label}: ${instruction}`.slice(0, 200), result.text).then(() => { setResult(null); setNotice("Guardada en la base de conocimiento."); }, (e: Error) => setError(e.message))}>Guardar como nota</Button>}
              <Button onClick={() => { setResult(null); setError(""); }}>Rechazar</Button>
            </div>
          )}
        </section>
      )}

      <details className="border-t border-line pt-2">
        <summary>Gasto del mes: ${status.spentUsd.toFixed(2)} de ${status.budgetUsd.toFixed(2)}</summary>
        <ul className="text-xs">
          {status.recent.map((r, i) => (
            <li key={i}>{new Date(r.createdAt).toLocaleString("es")}: {AGENTS[r.agent as AgentId]?.label ?? r.agent}, {r.model}, ${r.costUsd.toFixed(4)}</li>
          ))}
        </ul>
        <p className="text-xs text-muted">Estimación propia. El importe real es el de tu cuenta de Anthropic.</p>
      </details>
    </div>
  );
}
