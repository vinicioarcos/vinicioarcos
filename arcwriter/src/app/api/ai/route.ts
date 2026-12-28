import { requestSchema, type AiStatus } from "@/ai/protocol";
import { authorize, budgetUsd, monthUsage, Refused, run } from "@/server/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const failure = (e: unknown) => {
  if (e instanceof Refused) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Error del servidor." }, { status: 500 });
};

export async function GET(req: Request) {
  try {
    const { spent, recent } = await monthUsage(await authorize(req));
    return Response.json({ enabled: true, reason: "", budgetUsd: budgetUsd(), spentUsd: spent, recent } satisfies AiStatus);
  } catch (e) {
    if (e instanceof Refused) return Response.json({ enabled: false, reason: e.message, budgetUsd: 0, spentUsd: 0, recent: [] } satisfies AiStatus);
    return failure(e);
  }
}

export async function POST(req: Request) {
  try {
    const caller = await authorize(req);
    const raw = await req.text();
    if (raw.length > 600_000) throw new Refused("La petición es demasiado grande.", 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { throw new Refused("Petición no válida.", 400); }
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) throw new Refused("Petición no válida.", 400);
    return new Response(await run(caller, parsed.data, req.signal), { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
  } catch (e) {
    return failure(e);
  }
}
