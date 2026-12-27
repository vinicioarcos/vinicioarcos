/**
 * Requiere Supabase local: `npx supabase start`.
 * Variables: SUPABASE_URL y SUPABASE_ANON_KEY (ver `npx supabase status`).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { supabaseRepository } from "@/data/supabase";
import { makeNode, makeProject, newId, starterNodes } from "@/domain/factory";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;

async function signUp(): Promise<{ client: SupabaseClient; id: string }> {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signUp({ email: `t-${newId()}@example.com`, password: "clave-de-prueba-123" });
  if (error || !data.user) throw error ?? new Error("sin usuario");
  return { client, id: data.user.id };
}

describe.skipIf(!url || !key)("Supabase: persistencia y RLS", () => {
  let ana: Awaited<ReturnType<typeof signUp>>;
  let beto: Awaited<ReturnType<typeof signUp>>;
  const project = makeProject("Libro privado", { discipline: "Economía" });
  const nodes = starterNodes(project.id);

  beforeAll(async () => {
    [ana, beto] = await Promise.all([signUp(), signUp()]);
    await supabaseRepository(ana.client).createProject(project, nodes);
  });

  it("la autora lee su proyecto con metadatos intactos", async () => {
    const repo = supabaseRepository(ana.client);
    expect((await repo.getProject(project.id))?.meta).toEqual(project.meta);
    expect(await repo.listNodes(project.id)).toHaveLength(nodes.length);
  });

  it("otra persona no ve ni modifica nada", async () => {
    const repo = supabaseRepository(beto.client);
    expect(await repo.getProject(project.id)).toBeNull();
    expect(await repo.listNodes(project.id)).toEqual([]);
    await expect(repo.updateProject(project.id, { title: "robado" })).rejects.toThrow();
    await expect(repo.saveContent(nodes[0]!.id, { type: "doc" }, 0, 1)).rejects.toThrow();
    await expect(repo.insertNodes([makeNode(project.id, "chapter", "intruso", 99)])).rejects.toThrow();
    const self = await beto.client.from("project_members").insert({ project_id: project.id, user_id: beto.id, role: "coauthor" });
    expect(self.error).not.toBeNull();
    const del = await beto.client.from("document_nodes").delete().eq("project_id", project.id).select();
    expect(del.data).toEqual([]);
  });

  it("un visitante anónimo no tiene acceso", async () => {
    const anon = createClient(url!, key!, { auth: { persistSession: false } });
    const { error } = await anon.from("projects").select("*");
    expect(error).not.toBeNull();
  });

  it("rechaza guardar sobre una revisión antigua", async () => {
    const repo = supabaseRepository(ana.client);
    const id = nodes[3]!.id;
    const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "uno" }] }] };
    expect(await repo.saveContent(id, doc, 1, 1)).toEqual({ ok: true, revision: 2 });
    const stale = await repo.saveContent(id, { type: "doc" }, 0, 1);
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.current.content).toEqual(doc);
    await repo.updateNodes([{ id, patch: { title: "Renombrado" } }]);
    expect((await repo.listNodes(project.id)).find((n) => n.id === id)?.revision).toBe(2);
  });

  it("impide ciclos y padres de otro proyecto", async () => {
    const repo = supabaseRepository(ana.client);
    const [a, b] = [nodes[1]!.id, nodes[2]!.id];
    await repo.updateNodes([{ id: b, patch: { parentId: a } }]);
    await expect(repo.updateNodes([{ id: a, patch: { parentId: b } }])).rejects.toThrow(/sí mismo/);
    const other = makeProject("Otro");
    const otherNodes = starterNodes(other.id);
    await repo.createProject(other, otherNodes);
    await expect(repo.updateNodes([{ id: a, patch: { parentId: otherNodes[0]!.id } }])).rejects.toThrow();
  });

  it("acumula la actividad diaria", async () => {
    const repo = supabaseRepository(ana.client);
    await repo.addWriting(project.id, "2026-12-27", 10, 30);
    await repo.addWriting(project.id, "2026-12-27", 5, 10);
    expect(await repo.listWriting(project.id)).toEqual([{ projectId: project.id, day: "2026-12-27", words: 15, seconds: 40 }]);
  });
});
