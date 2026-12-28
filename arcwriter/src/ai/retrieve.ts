import { foldSame } from "@/domain/library";

export interface Fragment { id: string; title: string; text: string }

/** Parte un texto en fragmentos de hasta `size` caracteres sin romper párrafos cortos. */
export function chunk(id: string, title: string, text: string, size = 1500): Fragment[] {
  const out: string[] = [];
  let current = "";
  for (const paragraph of text.split(/\n+/).map((p) => p.trim()).filter(Boolean)) {
    if (current && current.length + paragraph.length + 1 > size) { out.push(current); current = ""; }
    if (paragraph.length > size) {
      for (let i = 0; i < paragraph.length; i += size) out.push(paragraph.slice(i, i + size));
    } else current = current ? `${current}\n${paragraph}` : paragraph;
  }
  if (current) out.push(current);
  return out.map((t, i) => ({ id: `${id}:${i}`, title: out.length > 1 ? `${title} (${i + 1})` : title, text: t }));
}

const STOP = new Set("de la el los las un una y o que en a por para con del al se es su lo como the of and to in is for on".split(" "));
const words = (s: string) => (foldSame(s).match(/[a-z0-9]{2,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.replace(/(es|s)$/, ""));

/** Ordena por relevancia léxica (BM25). Sin coincidencias, conserva el orden original. */
export function rank(fragments: Fragment[], query: string): Fragment[] {
  const terms = [...new Set(words(query))];
  const docs = fragments.map((f) => words(`${f.title} ${f.text}`));
  const average = docs.reduce((n, d) => n + d.length, 0) / (docs.length || 1);
  const score = docs.map(() => 0);
  for (const term of terms) {
    const tf = docs.map((d) => d.reduce((n, w) => n + (w === term ? 1 : 0), 0));
    const df = tf.filter(Boolean).length;
    const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
    tf.forEach((f, i) => { score[i]! += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * docs[i]!.length / average)); });
  }
  return fragments.map((f, i) => ({ f, s: score[i]!, i })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.f);
}

/** Toma fragmentos hasta llenar el presupuesto de caracteres. */
export function fit(fragments: Fragment[], budget: number, max = 200): Fragment[] {
  const out: Fragment[] = [];
  let used = 0;
  for (const f of fragments) {
    if (out.length >= max || used + f.text.length > budget) break;
    out.push(f);
    used += f.text.length;
  }
  return out;
}
