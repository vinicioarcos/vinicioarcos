-- ARCWriter Studio, fase 6: compartir proyectos y edición simultánea.

-- Cambios de Yjs de cada documento. Solo se añaden: nadie puede reescribir lo que hizo otra persona.
create table public.collab_updates (
  id bigint generated always as identity primary key,
  node_id uuid not null,
  project_id uuid not null,
  data text not null check (char_length(data) <= 8000000),
  is_seed boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  foreign key (node_id, project_id) references public.document_nodes (id, project_id) on delete cascade
);
create index collab_updates_node_idx on public.collab_updates (node_id, id);
-- El estado inicial se crea una sola vez, aunque dos personas abran el documento a la vez.
create unique index collab_updates_seed_idx on public.collab_updates (node_id) where is_seed;

alter table public.collab_updates enable row level security;
create policy collab_select on public.collab_updates for select to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor','reviewer','reader']));
create policy collab_insert on public.collab_updates for insert to authenticated
  with check (created_by = auth.uid() and public.has_project_role(project_id, array['owner','coauthor','editor']));
revoke all on public.collab_updates from anon, authenticated;
grant select, insert on public.collab_updates to authenticated;

-- Aviso inmediato de cambios; Realtime respeta las políticas de arriba.
alter publication supabase_realtime add table public.collab_updates;

-- Invitar por correo. Solo el propietario, y solo cuentas confirmadas.
create function public.share_project(pid uuid, invitee text, member_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare found uuid;
begin
  if not public.has_project_role(pid, array['owner']) then raise exception 'solo el propietario puede compartir'; end if;
  if member_role not in ('coauthor', 'editor') then raise exception 'rol no admitido'; end if;
  select id into found from auth.users where lower(email) = lower(trim(invitee)) and email_confirmed_at is not null;
  if found is null then raise exception 'no hay una cuenta confirmada con ese correo'; end if;
  insert into public.project_members (project_id, user_id, role) values (pid, found, member_role)
  on conflict (project_id, user_id) do update set role = excluded.role where public.project_members.role <> 'owner';
end $$;

create function public.list_members(pid uuid)
returns table (user_id uuid, email text, role text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, m.role
  from public.project_members m join auth.users u on u.id = m.user_id
  where m.project_id = pid and public.has_project_role(pid, array['owner','coauthor','editor','reviewer','reader'])
  order by m.role = 'owner' desc, u.email;
$$;

revoke all on function public.share_project(uuid, text, text), public.list_members(uuid) from public, anon;
grant execute on function public.share_project(uuid, text, text), public.list_members(uuid) to authenticated;
