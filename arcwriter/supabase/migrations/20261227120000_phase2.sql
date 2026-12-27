alter table public.document_nodes
  add column assignee text not null default '',
  add column start_date text not null default '' check (start_date = '' or start_date ~ '^\d{4}-\d{2}-\d{2}$'),
  add column due_date text not null default '' check (due_date = '' or due_date ~ '^\d{4}-\d{2}-\d{2}$');

-- "references" es palabra reservada. Las citas no tienen tabla: viven en el contenido,
-- que es la única fuente de verdad sobre qué se cita y dónde.
create table public.bibliography_references (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  csl jsonb not null check (jsonb_typeof(csl) = 'object' and pg_column_size(csl) < 65536),
  tags text[] not null default '{}',
  notes text not null default '',
  source text not null check (source in ('manual', 'bibtex', 'ris', 'csl-json', 'crossref')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index bibliography_references_project_idx on public.bibliography_references (project_id);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  node_id uuid not null,
  content jsonb not null,
  word_count integer not null check (word_count >= 0),
  label text not null default '' check (char_length(label) <= 200),
  origin text not null check (origin in ('manual', 'auto', 'restore')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (node_id, project_id) references public.document_nodes (id, project_id) on delete cascade
);
create index document_versions_node_idx on public.document_versions (node_id, created_at desc);

alter table public.bibliography_references enable row level security;
alter table public.document_versions enable row level security;

create policy refs_select on public.bibliography_references for select to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor','reviewer','reader']));
create policy refs_insert on public.bibliography_references for insert to authenticated
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy refs_update on public.bibliography_references for update to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor']))
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy refs_delete on public.bibliography_references for delete to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor']));

-- Las versiones son inmutables: no hay política ni permiso de actualización.
create policy versions_select on public.document_versions for select to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor','reviewer','reader']));
create policy versions_insert on public.document_versions for insert to authenticated
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']) and created_by = auth.uid());
create policy versions_delete on public.document_versions for delete to authenticated
  using (public.has_project_role(project_id, array['owner']));

revoke all on public.bibliography_references, public.document_versions from anon, authenticated;
grant select, insert, update, delete on public.bibliography_references to authenticated;
grant select, insert, delete on public.document_versions to authenticated;
