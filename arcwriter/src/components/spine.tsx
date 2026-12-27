"use client";
import { childrenOf, subtreeWords } from "@/domain/tree";
import type { DocNode } from "@/domain/types";

const BODY = new Set(["introduction", "part", "chapter", "conclusion", "appendix"]);

/** El «lomo»: cada capítulo ocupa según su meta y se llena con lo escrito. */
export function Spine({ nodes, selected, onSelect }: { nodes: DocNode[]; selected: string | null; onSelect(id: string): void }) {
  const chapters = childrenOf(nodes, null).filter((n) => BODY.has(n.kind));
  if (!chapters.length) return null;
  return (
    <ol className="spine" aria-label="Avance por capítulo">
      {chapters.map((n) => {
        const words = subtreeWords(nodes, n.id);
        const target = n.targetWords || 0;
        const pct = target ? Math.min(100, Math.round((words / target) * 100)) : 0;
        const label = `${n.title}: ${words.toLocaleString("es")} palabras${target ? ` de ${target.toLocaleString("es")} (${pct} %)` : ", sin meta"}`;
        return (
          <li key={n.id} style={{ flexGrow: target || 1000 }}>
            <button type="button" aria-label={label} title={label} aria-current={n.id === selected || undefined} onClick={() => onSelect(n.id)}>
              <span style={{ width: `${pct}%` }} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
