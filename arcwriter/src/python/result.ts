export interface PyTable { columns: string[]; rows: string[][]; total: number }
export interface UsedFile { name: string; size: number; hash: string }
export interface RunOutput {
  stdout: string;
  value: string;
  error: string;
  table: PyTable | null;
  figures: string[];
  engine: string;
  ms: number;
}
export interface OutputAttrs extends RunOutput {
  /** Huella del código que produjo el resultado. */
  hash: string;
  ranAt: string;
  files: UsedFile[];
}

/** FNV-1a: detecta cambios; no es una firma criptográfica. */
export function fingerprint(data: string | Uint8Array): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}
