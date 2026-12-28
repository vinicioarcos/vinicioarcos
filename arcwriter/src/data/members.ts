import { supabase } from "./client";

export const ROLES = { owner: "Propietario", coauthor: "Coautor", editor: "Editor", reviewer: "Revisor", reader: "Lector" } as const;
export interface Member { user_id: string; email: string; role: keyof typeof ROLES }

/** Solo existe con cuentas: en modo local no hay con quién compartir. */
export async function listMembers(projectId: string): Promise<{ members: Member[]; me: string }> {
  const [{ data, error }, user] = await Promise.all([supabase!.rpc("list_members", { pid: projectId }), supabase!.auth.getUser()]);
  if (error) throw new Error(error.message);
  return { members: data as Member[], me: user.data.user?.id ?? "" };
}

export async function shareProject(projectId: string, email: string, role: "coauthor" | "editor") {
  const { error } = await supabase!.rpc("share_project", { pid: projectId, invitee: email, member_role: role });
  if (error) throw new Error(error.message);
}

export async function removeMember(projectId: string, userId: string) {
  const { data, error } = await supabase!.from("project_members").delete().eq("project_id", projectId).eq("user_id", userId).select();
  if (error) throw new Error(error.message);
  if (!data.length) throw new Error("No tienes permiso para quitar a esta persona.");
}
