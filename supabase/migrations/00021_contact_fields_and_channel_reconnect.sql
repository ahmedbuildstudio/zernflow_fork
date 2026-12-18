-- Repair custom-field schema for databases provisioned from partial migrations.
create table if not exists public.custom_field_definitions (
  id uuid primary key default uuid_generate_v4(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  slug text not null,
  field_type text not null default 'text',
  created_at timestamptz not null default now(),
  unique (workspace_id, slug)
);

create table if not exists public.contact_custom_fields (
  contact_id uuid not null references public.contacts(id) on delete cascade,
  field_id uuid not null references public.custom_field_definitions(id) on delete cascade,
  value text not null default '',
  updated_at timestamptz not null default now(),
  primary key (contact_id, field_id)
);

alter table public.channels add column if not exists needs_reconnect boolean not null default false;
alter table public.channels add column if not exists reconnect_reason text;

alter table public.custom_field_definitions enable row level security;
alter table public.contact_custom_fields enable row level security;

drop policy if exists "Users can view custom fields in their workspaces" on public.custom_field_definitions;
create policy "Users can view custom fields in their workspaces" on public.custom_field_definitions
  for select using (is_workspace_member(workspace_id));

drop policy if exists "Users can manage custom fields in their workspaces" on public.custom_field_definitions;
create policy "Users can manage custom fields in their workspaces" on public.custom_field_definitions
  for all using (is_workspace_member(workspace_id)) with check (is_workspace_member(workspace_id));

drop policy if exists "Users can view contact custom fields" on public.contact_custom_fields;
create policy "Users can view contact custom fields" on public.contact_custom_fields
  for select using (exists (select 1 from public.contacts c where c.id = contact_custom_fields.contact_id and is_workspace_member(c.workspace_id)));

drop policy if exists "Users can manage contact custom fields" on public.contact_custom_fields;
create policy "Users can manage contact custom fields" on public.contact_custom_fields
  for all using (exists (select 1 from public.contacts c where c.id = contact_custom_fields.contact_id and is_workspace_member(c.workspace_id)));
