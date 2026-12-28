import type { SupabaseClient } from "@supabase/supabase-js";
import type { KnowledgeEntry } from "@/domain/knowledge";
import type { Annotation, ResearchFile } from "@/domain/library";
import type { DocNode, DocVersion, NodePatch, Project, Reference } from "@/domain/types";
import type { Repository } from "./repository";

type Row = Record<string, unknown>;

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (key: string) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
/** Solo convierte las claves de primer nivel: el JSON de contenido y metadatos no se toca. */
const toRow = (value: object): Row => Object.fromEntries(Object.entries(value).map(([k, v]) => [snake(k), v]));
const fromRow = <T>(row: Row): T => Object.fromEntries(Object.entries(row).map(([k, v]) => [camel(k), v])) as T;

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

export function supabaseRepository(client: SupabaseClient): Repository {
  const projects = () => client.from("projects");
  const nodes = () => client.from("document_nodes");
  const toProject = (row: Row): Project => {
    delete row.owner_id;
    return fromRow<Project>(row);
  };

  async function all<T>(table: string, column: string, value: string): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 1000) {
      const rows = check<Row[] | null>(
        await client.from(table).select("*").eq(column, value).order("id").range(from, from + 999),
      )!;
      out.push(...rows.map((r) => {
        delete r.created_by;
        return fromRow<T>(r);
      }));
      if (rows.length < 1000) return out;
    }
  }

  const bucket = () => client.storage.from("research");
  const path = (f: ResearchFile) => `${f.projectId}/${f.id}`;

  const repo: Repository = {
    listKnowledge: (projectId) => all<KnowledgeEntry>("knowledge_entries", "project_id", projectId),
    async putKnowledge(list) {
      if (list.length) check(await client.from("knowledge_entries").upsert(list.map(toRow)));
    },
    listFiles: (projectId) => all<ResearchFile>("research_files", "project_id", projectId),
    async addFile(file, data) {
      if (data) check(await bucket().upload(path(file), data, { contentType: file.mime }));
      const { error } = await client.from("research_files").insert(toRow(file));
      if (error) {
        if (data) await bucket().remove([path(file)]);
        throw new Error(error.message);
      }
    },
    async updateFile(file) {
      const rows = check<Row[] | null>(await client.from("research_files").update(toRow(file)).eq("id", file.id).select("id"));
      if (!rows?.length) throw new Error("No tienes permiso para modificar este archivo.");
    },
    async purgeFile(file) {
      if (file.size) check(await bucket().remove([path(file)]));
      const rows = check<Row[] | null>(await client.from("research_files").delete().eq("id", file.id).select("id"));
      if (!rows?.length) throw new Error("No tienes permiso para borrar este archivo.");
    },
    async getFileData(file) {
      const data = check<Blob | null>(await bucket().download(path(file)));
      return new Blob([data!], { type: file.mime });
    },
    listAnnotations: (projectId) => all<Annotation>("annotations", "project_id", projectId),
    async putAnnotations(list) {
      if (list.length) check(await client.from("annotations").upsert(list.map(toRow)));
    },
    listReferences: (projectId) => all<Reference>("bibliography_references", "project_id", projectId),
    async putReferences(refs) {
      if (refs.length) check(await client.from("bibliography_references").upsert(refs.map(toRow)));
    },
    async listVersions(nodeId) {
      const list = await all<DocVersion>("document_versions", "node_id", nodeId);
      return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    listProjectVersions: (projectId) => all<DocVersion>("document_versions", "project_id", projectId),
    async addVersions(versions) {
      if (versions.length) check(await client.from("document_versions").insert(versions.map(toRow)));
    },
    async listProjects() {
      return check<Row[] | null>(await projects().select("*"))!.map(toProject);
    },
    async getProject(id) {
      const row = check<Row | null>(await projects().select("*").eq("id", id).maybeSingle());
      return row ? toProject(row) : null;
    },
    async createProject(project, list) {
      check(await projects().insert(toRow(project)));
      try {
        await repo.insertNodes(list);
      } catch (error) {
        // Sin transacción entre peticiones: no dejar un proyecto a medias.
        await projects().delete().eq("id", project.id);
        throw error;
      }
    },
    async updateProject(id, patch) {
      const rows = check<Row[] | null>(await projects().update(toRow(patch)).eq("id", id).select("id"));
      if (!rows?.length) throw new Error("No tienes permiso para modificar este proyecto.");
    },
    listNodes: (projectId) => all<DocNode>("document_nodes", "project_id", projectId),
    async insertNodes(list) {
      if (list.length) check(await nodes().insert(list.map(toRow)));
    },
    async updateNodes(patches: { id: string; patch: NodePatch }[]) {
      for (const { id, patch } of patches) {
        const rows = check<Row[] | null>(await nodes().update(toRow(patch)).eq("id", id).select("id"));
        if (!rows?.length) throw new Error("No tienes permiso para modificar este documento.");
      }
    },
    async saveContent(id, content, wordCount, expectedRevision) {
      const saved = check<{ revision: number }[] | null>(
        await nodes().update({ content, word_count: wordCount })
          .eq("id", id).eq("revision", expectedRevision).select("revision"),
      );
      if (saved?.[0]) return { ok: true, revision: saved[0].revision };
      const row = check<Row | null>(await nodes().select("*").eq("id", id).maybeSingle());
      if (!row) throw new Error("El documento ya no existe o no tienes acceso.");
      const current = fromRow<DocNode>(row);
      if (current.revision === expectedRevision) throw new Error("No tienes permiso para editar este documento.");
      return { ok: false, current };
    },
    async addWriting(projectId, day, words, seconds) {
      const prev = check<{ words: number; seconds: number } | null>(
        await client.from("writing_sessions").select("words,seconds")
          .eq("project_id", projectId).eq("day", day).maybeSingle(),
      );
      check(await client.from("writing_sessions").upsert({
        project_id: projectId, day, words: (prev?.words ?? 0) + words, seconds: (prev?.seconds ?? 0) + seconds,
      }, { onConflict: "project_id,user_id,day" }));
    },
    async listWriting(projectId) {
      const rows = check<Row[] | null>(
        await client.from("writing_sessions").select("project_id,day,words,seconds").eq("project_id", projectId),
      )!;
      return rows.map((r) => fromRow(r));
    },
  };
  return repo;
}
