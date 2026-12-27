const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86_400_000);

export function timelineRange(items: { startDate: string; dueDate: string }[]) {
  const days = items.flatMap((i) => [i.startDate, i.dueDate]).filter(Boolean).sort();
  if (!days.length) return null;
  const from = days[0]!;
  const to = days.at(-1)!;
  return { from, to, days: daysBetween(from, to) + 1 };
}
