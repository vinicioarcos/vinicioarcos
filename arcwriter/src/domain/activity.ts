/** Fecha local en formato AAAA-MM-DD. */
export function dayKey(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function lastDays(count: number, today = new Date()): string[] {
  return Array.from({ length: count }, (_, i) =>
    dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (count - 1 - i))));
}

/** Días seguidos escribiendo. Si hoy aún no hay nada, la racha de ayer sigue viva. */
export function streak(wordsByDay: Map<string, number>, today = new Date()): number {
  const days = lastDays(3650, today).reverse();
  let i = (wordsByDay.get(days[0]!) ?? 0) > 0 ? 0 : 1;
  let n = 0;
  while ((wordsByDay.get(days[i]!) ?? 0) > 0) { n++; i++; }
  return n;
}
