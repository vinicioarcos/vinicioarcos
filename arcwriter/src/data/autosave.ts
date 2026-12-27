import type { JSONContent } from "@tiptap/core";
import { countWords } from "@/domain/words";
import type { DocNode } from "@/domain/types";
import type { Repository } from "./repository";

export type SaveState = "saved" | "dirty" | "saving" | "error" | "conflict";

export interface Draft {
  content: JSONContent;
  baseRevision: number;
}

export interface DraftStore {
  get(id: string): Draft | null;
  set(id: string, draft: Draft): void;
  remove(id: string): void;
}

/** Síncrono a propósito: sobrevive al cierre de la pestaña antes del guardado. */
export const browserDrafts: DraftStore = {
  get(id) {
    const raw = localStorage.getItem(`arc:draft:${id}`);
    return raw ? (JSON.parse(raw) as Draft) : null;
  },
  set(id, draft) {
    try {
      localStorage.setItem(`arc:draft:${id}`, JSON.stringify(draft));
    } catch {
      // Cuota llena: el guardado normal sigue en marcha.
    }
  },
  remove: (id) => localStorage.removeItem(`arc:draft:${id}`),
};

export interface AutosaverOptions {
  repo: Pick<Repository, "saveContent">;
  drafts: DraftStore;
  node: DocNode;
  delay?: number;
  onState(state: SaveState): void;
  onSaved(content: JSONContent, wordCount: number, revision: number): void;
  onConflict(current: DocNode, mine: JSONContent): void;
}

/** Guarda con retardo, de uno en uno y sin pisar cambios ajenos. */
export function createAutosaver(opts: AutosaverOptions) {
  let revision = opts.node.revision;
  let pending: JSONContent | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;
  let blocked = false;

  async function run() {
    while (pending && !blocked) {
      const content = pending;
      pending = null;
      opts.onState("saving");
      try {
        const words = countWords(content);
        const result = await opts.repo.saveContent(opts.node.id, content, words, revision);
        if (!result.ok) {
          blocked = true;
          opts.onState("conflict");
          opts.onConflict(result.current, pending ?? content);
          return;
        }
        revision = result.revision;
        if (pending) opts.drafts.set(opts.node.id, { content: pending, baseRevision: revision });
        else opts.drafts.remove(opts.node.id);
        opts.onSaved(content, words, revision);
      } catch {
        pending ??= content;
        opts.onState("error");
        return;
      }
    }
    if (!blocked) opts.onState("saved");
  }

  function flush(): Promise<void> {
    clearTimeout(timer);
    running ??= run().finally(() => (running = null));
    return running;
  }

  return {
    change(content: JSONContent) {
      pending = content;
      opts.drafts.set(opts.node.id, { content, baseRevision: revision });
      if (blocked) return;
      opts.onState("dirty");
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), opts.delay ?? 800);
    },
    flush,
  };
}
