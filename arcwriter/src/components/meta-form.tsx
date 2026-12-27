"use client";
import { useState, type FormEvent } from "react";
import { PROJECT_TYPES, type Project, type ProjectMeta } from "@/domain/types";
import { Button, Field } from "./ui";

const ORCID = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

/** Una persona por línea: Nombre | Afiliación | ORCID */
const authorsToText = (m: ProjectMeta) => m.authors.map((a) => [a.name, a.affiliation, a.orcid].join(" | ")).join("\n");
const textToAuthors = (t: string) => t.split("\n").map((l) => l.split("|").map((s) => s.trim()))
  .filter(([name]) => name).map(([name, affiliation = "", orcid = ""]) => ({ name: name!, affiliation, orcid }));

export function MetaForm({ initial, submitLabel, onSubmit }: {
  initial: Pick<Project, "title" | "meta">; submitLabel: string;
  onSubmit(title: string, meta: ProjectMeta): Promise<void> | void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [meta, setMeta] = useState(initial.meta);
  const [authors, setAuthors] = useState(() => authorsToText(initial.meta));
  const [message, setMessage] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    const list = textToAuthors(authors);
    const bad = list.find((a) => a.orcid && !ORCID.test(a.orcid));
    if (!title.trim()) return setMessage("Escribe un título.");
    if (bad) return setMessage(`El ORCID de ${bad.name} debe tener la forma 0000-0000-0000-0000.`);
    setMessage("");
    try {
      await onSubmit(title.trim(), { ...meta, authors: list });
      setMessage("Guardado.");
    } catch (error) {
      setMessage((error as Error).message);
    }
  }

  const text = (key: keyof ProjectMeta, label: string, type = "text") => (
    <Field label={label}>
      <input className="input" type={type} value={String(meta[key])} min={type === "number" ? 0 : undefined}
        onChange={(e) => setMeta({ ...meta, [key]: type === "number" ? Math.max(0, Math.round(Number(e.target.value) || 0)) : e.target.value })} />
    </Field>
  );
  const select = (key: keyof ProjectMeta, label: string, options: readonly string[]) => (
    <Field label={label}>
      <select className="input" value={String(meta[key])} onChange={(e) => setMeta({ ...meta, [key]: e.target.value })}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </Field>
  );

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Título" wide><input className="input" value={title} maxLength={300} required onChange={(e) => setTitle(e.target.value)} /></Field>
      {text("subtitle", "Subtítulo")}
      {select("type", "Tipo de proyecto", PROJECT_TYPES)}
      <Field label="Autores, uno por línea: Nombre | Afiliación | ORCID" wide>
        <textarea className="input" rows={2} value={authors} onChange={(e) => setAuthors(e.target.value)} />
      </Field>
      {select("language", "Idioma del manuscrito", ["es", "en"])}
      {text("discipline", "Disciplina")}
      {text("audience", "Público objetivo")}
      {text("publisher", "Editorial")}
      {text("isbn", "ISBN")}
      {text("doi", "DOI")}
      {text("license", "Licencia")}
      {text("targetWords", "Extensión prevista (palabras)", "number")}
      {text("dailyGoal", "Meta diaria (0 la desactiva, igual que la racha)", "number")}
      {text("targetDate", "Fecha estimada de publicación", "date")}
      {select("citationStyle", "Estilo bibliográfico", ["APA 7", "Chicago", "Harvard", "Vancouver", "IEEE", "MLA"])}
      {select("template", "Plantilla editorial", ["Libro universitario", "Libro científico", "Manual técnico", "Tesis", "Libro de divulgación", "Novela"])}
      <Field label="Objetivos" wide><textarea className="input" rows={3} value={meta.objectives} onChange={(e) => setMeta({ ...meta, objectives: e.target.value })} /></Field>
      <div className="col-span-full flex items-center gap-3">
        <Button type="submit" variant="primary">{submitLabel}</Button>
        <span role="status" className="text-sm text-muted">{message}</span>
      </div>
    </form>
  );
}
