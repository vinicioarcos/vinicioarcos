import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { localRepository } from "./local";
import type { Repository } from "./repository";
import { supabaseRepository } from "./supabase";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

let repo: Repository | undefined;
/** Se crea al primer uso: IndexedDB no existe en el servidor. */
export const getRepository = (): Repository =>
  (repo ??= supabase ? supabaseRepository(supabase) : localRepository());
