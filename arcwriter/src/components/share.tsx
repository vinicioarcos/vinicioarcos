"use client";
import { useCallback, useEffect, useState } from "react";
import { ROLES, listMembers, removeMember, shareProject, type Member } from "@/data/members";
import { Button, Dialog, Field } from "./ui";

export function Share({ projectId, onClose }: { projectId: string; onClose(): void }) {
  const [state, setState] = useState<{ members: Member[]; me: string } | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"coauthor" | "editor">("coauthor");
  const [error, setError] = useState("");
  const load = useCallback(() => listMembers(projectId).then(setState, (e: Error) => setError(e.message)), [projectId]);
  useEffect(() => { void load(); }, [load]);
  const run = async (task: () => Promise<void>) => {
    setError("");
    try { await task(); await load(); } catch (e) { setError((e as Error).message); }
  };
  const owner = state?.members.some((m) => m.user_id === state.me && m.role === "owner");
  return (
    <Dialog open onClose={onClose} title="Compartir el proyecto">
      <div className="grid gap-4">
        {!state && !error && <p role="status">Cargando…</p>}
        <ul aria-label="Personas con acceso">
          {state?.members.map((m) => (
            <li key={m.user_id} className="flex items-center justify-between gap-3 border-b border-line py-1.5">
              <span className="min-w-0 truncate">{m.email} <span className="text-xs text-muted">{ROLES[m.role]}</span></span>
              {owner && m.role !== "owner" && <Button variant="outline" onClick={() => void run(() => removeMember(projectId, m.user_id))}>Quitar</Button>}
            </li>
          ))}
        </ul>
        {owner && (
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { await shareProject(projectId, email, role); setEmail(""); }); }}>
            <Field label="Correo de la persona"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Rol">
              <select className="input" value={role} onChange={(e) => setRole(e.target.value as "coauthor" | "editor")}>
                <option value="coauthor">Coautor: escribe y cambia los datos del proyecto</option>
                <option value="editor">Editor: escribe en el manuscrito</option>
              </select>
            </Field>
            <Button type="submit" variant="primary">Dar acceso</Button>
            <p className="text-xs text-muted">La persona debe tener ya una cuenta confirmada. No se envía ningún correo.</p>
          </form>
        )}
        {state && !owner && <p className="text-muted">Solo quien creó el proyecto puede dar o quitar acceso.</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
      </div>
    </Dialog>
  );
}
