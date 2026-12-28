create table public.research_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  mime text not null,
  size integer not null check (size between 0 and 20971520),
  url text not null default '' check (url = '' or url ~* '^https?://'),
  reference_id uuid references public.bibliography_references (id) on delete set null,
  tags text[] not null default '{}',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, project_id)
);
create index research_files_project_idx on public.research_files (project_id);

create table public.annotations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  file_id uuid not null,
  page integer not null check (page >= 1),
  kind text not null check (kind in ('highlight', 'note', 'bookmark')),
  rects jsonb not null default '[]'::jsonb check (jsonb_typeof(rects) = 'array'),
  quote text not null default '' check (char_length(quote) <= 10000),
  comment text not null default '' check (char_length(comment) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (file_id, project_id) references public.research_files (id, project_id) on delete cascade
);
create index annotations_file_idx on public.annotations (file_id);
create index annotations_project_idx on public.annotations (project_id);

alter table public.research_files enable row level security;
alter table public.annotations enable row level security;

create policy files_select on public.research_files for select to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor','reviewer','reader']));
create policy files_insert on public.research_files for insert to authenticated
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy files_update on public.research_files for update to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor']))
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy files_delete on public.research_files for delete to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor']));

create policy annotations_select on public.annotations for select to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor','reviewer','reader']));
create policy annotations_insert on public.annotations for insert to authenticated
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy annotations_update on public.annotations for update to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor']))
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy annotations_delete on public.annotations for delete to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor']));

revoke all on public.research_files, public.annotations from anon, authenticated;
grant select, insert, update, delete on public.research_files, public.annotations to authenticated;

-- Archivos: bucket privado, con ruta {project_id}/{file_id}.
insert into storage.buckets (id, name, public, file_size_limit)
values ('research', 'research', false, 20971520);

create function public.project_of_path(path text)
returns uuid language sql immutable set search_path = '' as $$
  select case when split_part(path, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(path, '/', 1)::uuid end;
$$;

create policy research_read on storage.objects for select to authenticated
  using (bucket_id = 'research' and public.has_project_role(public.project_of_path(name), array['owner','coauthor','editor','reviewer','reader']));
create policy research_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'research' and public.has_project_role(public.project_of_path(name), array['owner','coauthor','editor']));
create policy research_remove on storage.objects for delete to authenticated
  using (bucket_id = 'research' and public.has_project_role(public.project_of_path(name), array['owner','coauthor']));
