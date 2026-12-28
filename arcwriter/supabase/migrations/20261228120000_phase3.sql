create table public.knowledge_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('concept', 'definition', 'theory', 'variable', 'finding', 'note')),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 20000),
  tags text[] not null default '{}',
  reference_id uuid references public.bibliography_references (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index knowledge_project_idx on public.knowledge_entries (project_id);
alter table public.knowledge_entries enable row level security;
create policy knowledge_select on public.knowledge_entries for select to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor','reviewer','reader']));
create policy knowledge_insert on public.knowledge_entries for insert to authenticated
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy knowledge_update on public.knowledge_entries for update to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor','editor']))
  with check (public.has_project_role(project_id, array['owner','coauthor','editor']));
create policy knowledge_delete on public.knowledge_entries for delete to authenticated
  using (public.has_project_role(project_id, array['owner','coauthor']));

-- Registro de gasto: solo se añade. Sin permiso para editar ni borrar, el tope no se puede reiniciar.
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  agent text not null check (char_length(agent) <= 40),
  model text not null check (char_length(model) <= 100),
  input_tokens integer not null check (input_tokens >= 0),
  output_tokens integer not null check (output_tokens >= 0),
  cost_usd numeric(12, 6) not null check (cost_usd >= 0),
  created_at timestamptz not null default now()
);
create index ai_usage_user_idx on public.ai_usage (user_id, created_at);
alter table public.ai_usage enable row level security;
create policy usage_select on public.ai_usage for select to authenticated using (user_id = auth.uid());
create policy usage_insert on public.ai_usage for insert to authenticated with check (user_id = auth.uid());

revoke all on public.knowledge_entries, public.ai_usage from anon, authenticated;
grant select, insert, update, delete on public.knowledge_entries to authenticated;
grant select on public.ai_usage to authenticated;
grant insert (user_id, agent, model, input_tokens, output_tokens, cost_usd) on public.ai_usage to authenticated;

alter table public.document_versions drop constraint document_versions_origin_check;
alter table public.document_versions add constraint document_versions_origin_check check (origin in ('manual', 'auto', 'restore', 'ai'));
