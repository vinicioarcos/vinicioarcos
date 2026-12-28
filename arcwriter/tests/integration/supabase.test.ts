/**
 * Requiere Supabase local: `npx supabase start`.
 * Variables: SUPABASE_URL y SUPABASE_ANON_KEY (ver `npx supabase status`).
 */
import { makeEntry } from "@/domain/knowledge";
import { makeAnnotation, makeFile } from "@/domain/library";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { supabaseRepository } from "@/data/supabase";
import { makeNode, makeProject, newId, starterNodes } from "@/domain/factory";
import { makeReference } from "@/domain/references";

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

  it("compartir: solo el propietario invita y el editor no puede ampliar sus permisos", async () => {
    const owner = supabaseRepository(ana.client);
    const shared = makeProject("Compartido");
    const list = starterNodes(shared.id);
    await owner.createProject(shared, list);
    const node = list[0]!.id;
    const update = { node_id: node, project_id: shared.id, data: "AAA=" };
    const { data: user } = await beto.client.auth.getUser();

    expect((await beto.client.rpc("share_project", { pid: shared.id, invitee: user.user!.email, member_role: "coauthor" })).error).not.toBeNull();
    expect((await beto.client.from("collab_updates").insert(update)).error).not.toBeNull();
    expect((await beto.client.rpc("list_members", { pid: shared.id })).data).toEqual([]);

    expect((await ana.client.rpc("share_project", { pid: shared.id, invitee: user.user!.email, member_role: "owner" })).error).not.toBeNull();
    expect((await ana.client.rpc("share_project", { pid: shared.id, invitee: user.user!.email, member_role: "editor" })).error).toBeNull();
    expect(await supabaseRepository(beto.client).listNodes(shared.id)).toHaveLength(list.length);
    expect((await beto.client.from("collab_updates").insert(update)).error).toBeNull();
    expect((await beto.client.from("collab_updates").insert({ ...update, created_by: ana.id })).error).not.toBeNull();
    expect((await beto.client.from("collab_updates").delete().eq("node_id", node).select()).data).toEqual([]);
    expect((await beto.client.from("collab_updates").insert({ ...update, data: "!!!" })).error).not.toBeNull();

    // Un invitado no puede llevarse la biblioteca a un proyecto suyo.
    const mine = makeProject("De Beto");
    await supabaseRepository(beto.client).createProject(mine, starterNodes(mine.id));
    const ref = crypto.randomUUID();
    const added = await ana.client.from("bibliography_references").insert({ id: ref, project_id: shared.id, csl: {}, source: "manual" }).select();
    expect(added.error).toBeNull();
    expect((await beto.client.from("bibliography_references").update({ project_id: mine.id }).eq("id", ref)).error?.message).toContain("inmutable");

    const [x, y] = [crypto.randomUUID(), crypto.randomUUID()];
    const { data: row } = await ana.client.from("document_nodes").select("*").eq("id", node).single();
    const loop = [{ ...row, id: x, parent_id: y }, { ...row, id: y, parent_id: x }];
    expect((await ana.client.from("document_nodes").insert(loop)).error).not.toBeNull();
    expect((await beto.client.rpc("share_project", { pid: shared.id, invitee: user.user!.email, member_role: "coauthor" })).error).not.toBeNull();
    expect((await beto.client.from("project_members").update({ role: "owner" }).eq("project_id", shared.id).select()).data).toEqual([]);

    await ana.client.from("project_members").delete().eq("project_id", shared.id).eq("user_id", beto.id);
    expect(await supabaseRepository(beto.client).listNodes(shared.id)).toEqual([]);
    expect((await beto.client.from("collab_updates").select("id").eq("node_id", node)).data).toEqual([]);
  });
});

describe.skipIf(!url || !key)("Supabase: referencias y versiones", () => {
  it("aísla las referencias, mantiene las versiones inmutables y guarda las fechas", async () => {
    const [ana, beto] = await Promise.all([signUp(), signUp()]);
    const repo = supabaseRepository(ana.client);
    const other = supabaseRepository(beto.client);
    const project = makeProject("Con referencias");
    const nodes = starterNodes(project.id);
    await repo.createProject(project, nodes);
    const ref = makeReference(project.id, { type: "book", title: "Obra" }, "manual", ["a"]);
    await repo.putReferences([ref]);
    await repo.putReferences([{ ...ref, notes: "leída" }]);
    expect((await repo.listReferences(project.id))[0]).toMatchObject({ notes: "leída", csl: ref.csl, tags: ["a"] });

    const version = { id: newId(), projectId: project.id, nodeId: nodes[0]!.id, content: { type: "doc" }, wordCount: 0, label: "uno", origin: "manual" as const, createdAt: new Date().toISOString() };
    await repo.addVersions([version]);
    expect(await repo.listVersions(nodes[0]!.id)).toMatchObject([{ label: "uno", content: { type: "doc" } }]);
    const changed = await ana.client.from("document_versions").update({ label: "otro" }).eq("id", version.id).select();
    expect(changed.error).not.toBeNull();

    expect(await other.listReferences(project.id)).toEqual([]);
    expect(await other.listProjectVersions(project.id)).toEqual([]);
    await expect(other.putReferences([{ ...ref, notes: "intruso" }])).rejects.toThrow();
    await expect(other.addVersions([{ ...version, id: newId() }])).rejects.toThrow();

    await repo.updateNodes([{ id: nodes[0]!.id, patch: { startDate: "2026-03-01", assignee: "Ana" } }]);
    expect((await repo.listNodes(project.id)).find((n) => n.id === nodes[0]!.id)).toMatchObject({ startDate: "2026-03-01", assignee: "Ana", dueDate: "" });
  });
});

describe.skipIf(!url || !key)("Supabase: biblioteca", () => {
  it("guarda el archivo en un bucket privado y lo aísla de otras cuentas", async () => {
    const [ana, beto] = await Promise.all([signUp(), signUp()]);
    const repo = supabaseRepository(ana.client);
    const other = supabaseRepository(beto.client);
    const project = makeProject("Con archivos");
    await repo.createProject(project, starterNodes(project.id));
    const file = makeFile(project.id, "nota.txt", 4);
    await repo.addFile(file, new Blob(["hola"], { type: "text/plain" }));
    await repo.putAnnotations([makeAnnotation(project.id, file.id, 1, "note", { comment: "c" })]);
    expect(await (await repo.getFileData(file)).text()).toBe("hola");
    expect((await repo.listAnnotations(project.id))[0]).toMatchObject({ comment: "c", fileId: file.id });

    expect(await other.listFiles(project.id)).toEqual([]);
    expect(await other.listAnnotations(project.id)).toEqual([]);
    await expect(other.getFileData(file)).rejects.toThrow();
    const intruder = await beto.client.storage.from("research").upload(`${project.id}/intruso`, new Blob(["x"]));
    expect(intruder.error).not.toBeNull();
    await expect(other.updateFile({ ...file, name: "robado" })).rejects.toThrow();

    await repo.purgeFile(file);
    expect(await repo.listFiles(project.id)).toEqual([]);
    expect(await repo.listAnnotations(project.id)).toEqual([]);
    await expect(repo.getFileData(file)).rejects.toThrow();
  });
});

describe.skipIf(!url || !key)("Supabase: conocimiento y gasto de IA", () => {
  it("aísla el conocimiento y no deja editar ni borrar el gasto", async () => {
    const [ana, beto] = await Promise.all([signUp(), signUp()]);
    const repo = supabaseRepository(ana.client);
    const project = makeProject("Con IA");
    const nodes = starterNodes(project.id);
    await repo.createProject(project, nodes);
    const entry = makeEntry(project.id, "concept", "Capital humano", "definición");
    await repo.putKnowledge([entry]);
    expect(await repo.listKnowledge(project.id)).toMatchObject([{ title: "Capital humano" }]);
    expect(await supabaseRepository(beto.client).listKnowledge(project.id)).toEqual([]);
    await repo.addVersions([{ id: newId(), projectId: project.id, nodeId: nodes[0]!.id, content: { type: "doc" }, wordCount: 0, label: "", origin: "ai", createdAt: new Date().toISOString() }]);

    const row = { agent: "escritor", model: "claude-opus-5-6", input_tokens: 1, output_tokens: 1, cost_usd: 0.5 };
    expect((await ana.client.from("ai_usage").insert(row)).error).toBeNull();
    expect((await ana.client.from("ai_usage").insert({ ...row, cost_usd: -5 })).error).not.toBeNull();
    expect((await ana.client.from("ai_usage").insert({ ...row, created_at: "2000-01-01" })).error).not.toBeNull();
    await ana.client.from("ai_usage").update({ cost_usd: 0 }).eq("agent", "escritor");
    await ana.client.from("ai_usage").delete().eq("agent", "escritor");
    expect((await ana.client.from("ai_usage").select("cost_usd")).data).toEqual([{ cost_usd: 0.5 }]);
    expect((await beto.client.from("ai_usage").select("*")).data).toEqual([]);
  });

});
