import { z } from "zod";
import { AGENTS, MAX_SOURCE_CHARS, MODELS, type AgentId, type ModelId } from "./agents";

export const requestSchema = z.object({
  agent: z.enum(Object.keys(AGENTS) as [AgentId, ...AgentId[]]),
  model: z.enum(Object.keys(MODELS) as [ModelId, ...ModelId[]]),
  instruction: z.string().trim().min(1).max(4000),
  selection: z.string().max(40_000).default(""),
  language: z.string().max(10).default("es"),
  sources: z.array(z.object({ title: z.string().max(300), text: z.string().min(1).max(20_000) })).max(200).default([]),
}).refine((r) => r.sources.reduce((n, s) => n + s.text.length, 0) <= MAX_SOURCE_CHARS, "El contexto es demasiado grande.");
export type AiRequest = z.infer<typeof requestSchema>;

export type AiEvent =
  | { t: "text"; text: string }
  | { t: "cite"; source: number; quote: string }
  | { t: "done"; model: string; inputTokens: number; outputTokens: number; costUsd: number; stop: string; fallback: boolean }
  | { t: "error"; message: string };

export interface AiStatus {
  enabled: boolean;
  reason: string;
  budgetUsd: number;
  spentUsd: number;
  recent: { createdAt: string; agent: string; model: string; inputTokens: number; outputTokens: number; costUsd: number }[];
}
