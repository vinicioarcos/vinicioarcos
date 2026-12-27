"use client";
import { useEffect, useState } from "react";
import { getRepository } from "@/data/client";
import { dayKey, lastDays, streak } from "@/domain/activity";
import { alive, childrenOf, subtreeWords } from "@/domain/tree";
import { STATUSES, type DocNode, type Project, type WritingDay } from "@/domain/types";
import { estimatedPages } from "@/domain/words";

export function Dashboard({ project, nodes, onSelect }: { project: Project; nodes: DocNode[]; onSelect(id: string): void }) {
  const [days, setDays] = useState<WritingDay[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    getRepository().listWriting(project.id).then(setDays, (e: Error) => setError(e.message));
  }, [project.id]);

  const live = alive(nodes);
  const words = live.reduce((s, n) => s + n.wordCount, 0);
  const chapters = live.filter((n) => n.kind === "chapter");
  const byDay = new Map((days ?? []).map((d) => [d.day, d.words]));
  const today = byDay.get(dayKey()) ?? 0;
  const goal = project.meta.dailyGoal;
  const top = childrenOf(nodes, null).map((n) => ({ n, words: subtreeWords(nodes, n.id) }));
  const max = Math.max(1, ...top.map((t) => Math.max(t.words, t.n.targetWords)));
  const calendar = lastDays(84);

  const figures = [
    ["Palabras", words.toLocaleString("es")],
    ["Páginas estimadas", estimatedPages(words).toLocaleString("es")],
    ["Del total previsto", project.meta.targetWords ? `${Math.round((words / project.meta.targetWords) * 100)} %` : "sin meta"],
    ["Capítulos finalizados", `${chapters.filter((c) => c.status === "finalizado").length} de ${chapters.length}`],
    ...(goal ? [["Hoy", `${Math.max(0, today)} de ${goal}`], ["Racha", `${streak(byDay)} días`]] : []),
  ];

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-4xl p-6 grid gap-8">
        <h2 className="font-serif text-2xl font-semibold">{project.title}</h2>
        {error && <p role="alert" className="text-danger">No se pudo cargar la actividad: {error}</p>}
        <dl className="flex flex-wrap gap-x-10 gap-y-4">
          {figures.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="text-xl tabular-nums">{v}</dd></div>)}
        </dl>

        <section>
          <h3 className="mb-3 text-sm font-semibold">Extensión por elemento</h3>
          <ul className="grid gap-1.5">
            {top.map(({ n, words }) => (
              <li key={n.id}>
                <button type="button" className="bar-row" onClick={() => onSelect(n.id)}>
                  <span className="truncate">{n.title}</span>
                  <span className="bar">
                    <span className="bar-target" style={{ width: `${(n.targetWords / max) * 100}%` }} />
                    <span className="bar-fill" style={{ width: `${(words / max) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums text-muted">{words.toLocaleString("es")}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">La franja clara es la meta; la oscura, lo escrito.</p>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-semibold">Actividad de las últimas 12 semanas</h3>
          {days === null && !error ? <p className="text-muted">Cargando…</p> : (
            <div className="calendar" role="img" aria-label={`${calendar.filter((d) => (byDay.get(d) ?? 0) > 0).length} días con escritura en las últimas 12 semanas`}>
              {calendar.map((d) => {
                const w = byDay.get(d) ?? 0;
                return <span key={d} data-level={w <= 0 ? 0 : w < 200 ? 1 : w < 600 ? 2 : 3} title={`${d}: ${w} palabras netas`} />;
              })}
            </div>
          )}
          {days?.length === 0 && <p className="mt-2 text-sm text-muted">Todavía no hay actividad. Se registra al escribir en el manuscrito.</p>}
          {!!days?.length && <p className="mt-2 text-sm text-muted">Tiempo de escritura registrado: {Math.round(days.reduce((s, d) => s + d.seconds, 0) / 60)} min</p>}
        </section>

        <section>
          <h3 className="mb-3 text-sm font-semibold">Estado editorial</h3>
          <dl className="grid grid-cols-[auto_auto] justify-start gap-x-8 gap-y-1 text-sm">
            {Object.entries(STATUSES).map(([k, label]) => (
              <div key={k} className="contents">
                <dt className="flex items-center gap-2"><span className={`status-mark status-${k}`} />{label}</dt>
                <dd className="tabular-nums">{live.filter((n) => n.status === k).length}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
