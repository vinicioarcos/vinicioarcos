-- ARCWriter Studio, fase 1. Toda tabla expuesta tiene RLS activado.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  affiliation text not null default '',
  orcid text not null default '' check (orcid = '' or orcid ~ '^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$'),
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index projects_owner_idx on public.projects (owner_id);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'coauthor', 'editor', 'reviewer', 'reader')),
  primary key (project_id, user_id)
);
create index project_members_user_idx on public.project_members (user_id);

create table public.document_nodes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  parent_id uuid,
  kind text not null,
  title text not null check (char_length(title) between 1 and 300),
  position double precision not null,
  status text not null default 'pendiente' check (status in
    ('pendiente', 'investigacion', 'borrador', 'desarrollo', 'revision', 'revisado', 'finalizado')),
  synopsis text not null default '',
  notes text not null default '',
  target_words integer not null default 0 check (target_words >= 0),
  include_in_compile boolean not null default true,
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  word_count integer not null default 0 check (word_count >= 0),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, project_id),
  -- El padre debe pertenecer al mismo proyecto.
  foreign key (parent_id, project_id) references public.document_nodes (id, project_id)
    on delete cascade deferrable initially deferred
);
create index document_nodes_tree_idx on public.document_nodes (project_id, parent_id, position);

create table public.writing_sessions (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  words integer not null default 0,
  seconds integer not null default 0 check (seconds >= 0),
  primary key (project_id, user_id, day)
);

create function public.has_project_role(pid uuid, roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members m
    where m.project_id = pid and m.user_id = auth.uid() and m.role = any (roles)
  );
$$;

create function public.add_owner_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.project_members (project_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end $$;
create trigger projects_owner_membership after insert on public.projects
  for each row execute function public.add_owner_membership();

create function public.guard_project_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.owner_id <> old.owner_id then raise exception 'owner_id es inmutable'; end if;
  if new.deleted_at is distinct from old.deleted_at and old.owner_id <> auth.uid() then
    raise exception 'solo el propietario puede eliminar o restaurar el proyecto';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger projects_guard before update on public.projects
  for each row execute function public.guard_project_update();

create function public.guard_node_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.project_id <> old.project_id then raise exception 'project_id es inmutable'; end if;
  if new.parent_id is not null and new.parent_id is distinct from old.parent_id then
    if exists (
      with recursive up as (
        select id, parent_id from public.document_nodes where id = new.parent_id
        union
        select n.id, n.parent_id from public.document_nodes n join up on n.id = up.parent_id
      )
      select 1 from up where id = new.id
    ) then raise exception 'un elemento no puede anidarse dentro de sí mismo'; end if;
  end if;
  -- La revisión solo cambia con el contenido: es el control de concurrencia del editor.
  new.revision := old.revision + (case when new.content is distinct from old.content then 1 else 0 end);
  new.updated_at := now();
  return new;
end $$;
create trigger document_nodes_guard before update on public.document_nodes
  for each row execute function public.guard_node_update();

create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name) values (new.id, coalesce(split_part(new.email, '@', 1), ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.document_nodes enable row level security;
alter table public.writing_sessions enable row level security;

create policy profiles_own on public.profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy projects_select on public.projects for select to authenticated
  using (owner_id = auth.uid() or public.has_project_role(id, array['owner','coauthor','editor','reviewer','reader']));
create policy projects_insert on public.projects for insert to authenticated
  with check (owner_id = auth.uid());
create policy projects_update on public.projects for update to authenticated
  using (public.has_project_role(id, array['owner','coauthor']))
  with check (public.has_project_role(id, array['owner','coauthor']));
create policy projects_delete on public.projects for delete to authenticated
  using (owner_id = auth.uid());

create policy members_select on public.project_members for select to authenticated
  using (user_id = auth.uid() or public.has_project_role(project_id, array['owner','coauthor']));
create policy members_manage on public.project_members for all to authenticated
  using (public.has_project_role(project_id, array['owner']) and role <> 'owner')
  with check (public.has_project_role(project_id, array['owner']) and role <> 'owner');

create policy nodes_select on public.document_nodes for select to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor','reviewer','reader']));
create policy nodes_insert on public.document_nodes for insert to authenticated
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy nodes_update on public.document_nodes for update to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor']))
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy nodes_delete on public.document_nodes for delete to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor']));

create policy sessions_own on public.writing_sessions for all to authenticated
  using (user_id = auth.uid() and public.has_project_role(project_id, array['owner','coauthor','editor']))
  with check (user_id = auth.uid() and public.has_project_role(project_id, array['owner','coauthor','editor']));

revoke all on public.profiles, public.projects, public.project_members, public.document_nodes, public.writing_sessions from anon;
grant select, insert, update, delete on public.profiles, public.projects, public.project_members,
  public.document_nodes, public.writing_sessions to authenticated;
