import { getSchema } from "@tiptap/core";
import { prosemirrorJSONToYDoc, updateYFragment, yDocToProsemirrorJSON } from "@tiptap/y-tiptap";
import type { JSONContent } from "@tiptap/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import * as Y from "yjs";
import { baseExtensions } from "@/components/editor/extensions";

/** El nombre del fragmento que usa la extensión de colaboración de TipTap. */
export const FIELD = "default";
const schema = () => getSchema(baseExtensions());

export const toBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};
export const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const seedUpdate = (content: JSONContent) => Y.encodeStateAsUpdate(prosemirrorJSONToYDoc(schema(), content, FIELD));
export const docContent = (doc: Y.Doc) => yDocToProsemirrorJSON(doc, FIELD) as JSONContent;

/** Aplica un contenido nuevo como cambio sobre el documento vivo, para que se combine con lo ajeno. */
export function applyContent(doc: Y.Doc, content: JSONContent) {
  const target = schema().nodeFromJSON(content);
  doc.transact(() => updateYFragment(doc, doc.getXmlFragment(FIELD), target, { mapping: new Map(), isOMark: new Map() }));
}

export interface Transport {
  /** Cambios guardados con id mayor que `after`, en orden. */
  pull(after: number): Promise<{ id: number; data: string; seed: boolean }[]>;
  push(data: string, seed: boolean): Promise<"ok" | "duplicate">;
  /** Retira un cambio dañado. Devuelve false si no hay permiso (solo el propietario). */
  discard(id: number): Promise<boolean>;
  subscribe(changed: () => void): () => void;
}

export function supabaseTransport(client: SupabaseClient, projectId: string, nodeId: string): Transport {
  const table = () => client.from("collab_updates");
  return {
    async pull(after) {
      const out: { id: number; data: string; seed: boolean }[] = [];
      for (;;) {
        const { data, error } = await table().select("id,data,seed:is_seed").eq("node_id", nodeId).gt("id", out.at(-1)?.id ?? after).order("id").limit(500);
        if (error) throw new Error(error.message);
        out.push(...(data as { id: number; data: string; seed: boolean }[]));
        if (data.length < 500) return out;
      }
    },
    async push(data, seed) {
      const { error } = await table().insert({ node_id: nodeId, project_id: projectId, data, is_seed: seed });
      if (error?.code === "23505") return "duplicate";
      if (error) throw new Error(error.message);
      return "ok";
    },
    async discard(id) {
      const { data, error } = await table().delete().eq("id", id).select("id");
      if (error) throw new Error(error.message);
      return data.length > 0;
    },
    subscribe(changed) {
      const channel = client.channel(`node:${nodeId}:${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "collab_updates", filter: `node_id=eq.${nodeId}` }, changed)
        .subscribe((status) => { if (status === "SUBSCRIBED") changed(); });
      return () => void client.removeChannel(channel);
    },
  };
}

export interface Outbox {
  read(): string[];
  write(list: string[]): void;
}

/** Cambios aún no confirmados por el servidor: sobreviven a cerrar la pestaña. */
export const browserOutbox = (nodeId: string): Outbox => ({
  read: () => JSON.parse(localStorage.getItem(`arc:outbox:${nodeId}`) ?? "[]") as string[],
  write(list) {
    try {
      if (list.length) localStorage.setItem(`arc:outbox:${nodeId}`, JSON.stringify(list));
      else localStorage.removeItem(`arc:outbox:${nodeId}`);
    } catch {
      // Cuota llena: el envío sigue en marcha en memoria.
    }
  },
});

export type SendState = "saved" | "dirty" | "error";

const REMOTE = "remoto";
/** Vuelve a leer unos cuantos cambios anteriores: dos inserciones simultáneas pueden confirmarse desordenadas. */
const OVERLAP = 100;

export interface Session {
  doc: Y.Doc;
  pull(): Promise<void>;
  flush(): Promise<void>;
  content(): JSONContent;
  close(): Promise<void>;
}

export async function openSession(
  transport: Transport, initial: JSONContent, outbox: Outbox, onState: (state: SendState) => void = () => {}, delay = 250,
): Promise<Session> {
  const doc = new Y.Doc();
  let last = 0;
  let pending: Uint8Array[] = outbox.read().map(fromBase64);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sending: Promise<void> | null = null;
  let closed = false;

  let seeded = false;
  let brokenSeed: number | null = null;
  const pull = async () => {
    const rows = await transport.pull(Math.max(0, last - OVERLAP));
    doc.transact(() => {
      for (const row of rows) {
        // Un cambio ilegible se salta: no puede dejar el documento sin abrir.
        try {
          const update = fromBase64(row.data);
          Y.decodeUpdate(update);
          Y.applyUpdate(doc, update, REMOTE);
          if (row.seed) seeded = true;
        } catch {
          if (row.seed) brokenSeed = row.id;
        }
      }
    }, REMOTE);
    last = Math.max(last, rows.at(-1)?.id ?? 0);
  };

  await pull();
  // Sin estado inicial legible no se puede editar: el documento saldría vacío y se guardaría así.
  if (brokenSeed !== null && !(await transport.discard(brokenSeed))) {
    throw new Error("El documento compartido está dañado. Se repara cuando lo abre quien creó el proyecto.");
  }
  if (!seeded) {
    // Si otra persona lo sembró primero, se usa su estado y se descarta el propio.
    await transport.push(toBase64(seedUpdate(initial)), true);
    await pull();
  }
  for (const update of pending) Y.applyUpdate(doc, update, REMOTE);

  async function send() {
    while (pending.length) {
      const batch = pending;
      const merged = toBase64(Y.mergeUpdates(batch));
      try {
        await transport.push(merged, false);
      } catch {
        onState("error");
        if (!closed) timer = setTimeout(() => void flush(), 3000);
        return;
      }
      pending = pending.slice(batch.length);
      outbox.write(pending.map(toBase64));
    }
    onState("saved");
  }
  function flush(): Promise<void> {
    clearTimeout(timer);
    sending ??= send().finally(() => (sending = null));
    return sending;
  }

  doc.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin === REMOTE) return;
    pending.push(update);
    outbox.write(pending.map(toBase64));
    onState("dirty");
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
  });

  const refresh = () => void pull().catch(() => {});
  const unsubscribe = transport.subscribe(refresh);
  // Red de seguridad si Realtime no avisa (reconexiones, proxys que bloquean WebSocket).
  const poll = setInterval(refresh, 4000);
  if (pending.length) void flush();

  return {
    doc, pull, flush,
    content: () => docContent(doc),
    async close() {
      closed = true;
      clearInterval(poll);
      unsubscribe();
      await flush();
    },
  };
}
