-- Funciones internas fuera del alcance de la API (avisos del linter de Supabase).
-- Las de disparador se ejecutan igual: el permiso no se comprueba al dispararse.
revoke execute on function public.add_owner_membership(), public.handle_new_user() from public, anon, authenticated;
-- Las políticas la usan con sesión iniciada; sin sesión no hace falta.
revoke execute on function public.has_project_role(uuid, text[]) from public, anon;
grant execute on function public.has_project_role(uuid, text[]) to authenticated;
