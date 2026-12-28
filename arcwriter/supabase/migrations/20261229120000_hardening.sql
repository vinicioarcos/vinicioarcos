-- ARCWriter Studio: correcciones de la revisión de seguridad.

-- Una fila no cambia de proyecto: las políticas de edición miran el rol antes y después,
-- y sin esto un invitado podría llevarse la biblioteca ajena a un proyecto propio.
create function public.keep_project()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.project_id <> old.project_id then raise exception 'project_id es inmutable'; end if;
  return new;
end $$;
create trigger refs_keep_project before update on public.bibliography_references for each row execute function public.keep_project();
create trigger files_keep_project before update on public.research_files for each row execute function public.keep_project();
create trigger annotations_keep_project before update on public.annotations for each row execute function public.keep_project();
create trigger knowledge_keep_project before update on public.knowledge_entries for each row execute function public.keep_project();

-- Solo texto base64, y el propietario puede retirar un cambio dañado.
alter table public.collab_updates add constraint collab_updates_base64 check (data ~ '^[A-Za-z0-9+/]*={0,2}$');
create policy collab_delete on public.collab_updates for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));
grant delete on public.collab_updates to authenticated;

-- El control de ciclos solo miraba las ediciones: dos filas insertadas juntas podían ser padre una de otra.
create function public.check_node_cycle()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.parent_id is not null and exists (
    with recursive up as (
      select id, parent_id from public.document_nodes where id = new.parent_id
      union
      select n.id, n.parent_id from public.document_nodes n join up on n.id = up.parent_id
    )
    select 1 from up where id = new.id
  ) then raise exception 'un elemento no puede anidarse dentro de sí mismo'; end if;
  return null;
end $$;
create constraint trigger document_nodes_insert_cycle after insert on public.document_nodes
  deferrable initially deferred for each row execute function public.check_node_cycle();
