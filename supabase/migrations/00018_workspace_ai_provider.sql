-- Workspace AI provider settings (OpenAI-compatible custom provider)
create table if not exists public.workspace_ai_providers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  base_url text,
  api_key_encrypted text,
  api_key_last4 text,
  default_model text not null default 'auto',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id)
);

create index if not exists workspace_ai_providers_workspace_id_idx on public.workspace_ai_providers(workspace_id);

alter table public.workspace_ai_providers enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='workspace_ai_providers' and policyname='Users can view AI provider settings in their workspaces'
  ) then
    create policy "Users can view AI provider settings in their workspaces"
      on public.workspace_ai_providers for select
      using (is_workspace_member(workspace_id));
  end if;
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='workspace_ai_providers' and policyname='Users can manage AI provider settings in their workspaces'
  ) then
    create policy "Users can manage AI provider settings in their workspaces"
      on public.workspace_ai_providers for all
      using (is_workspace_member(workspace_id));
  end if;
end $$;

drop trigger if exists workspace_ai_providers_set_updated_at on public.workspace_ai_providers;
create trigger workspace_ai_providers_set_updated_at
before update on public.workspace_ai_providers
for each row execute function public.update_updated_at();

-- Backfill from legacy workspace columns (ai_api_key was plaintext in old schema; keep as-is in new encrypted column
-- only if ENCRYPTION_SECRET-based migration is handled in app; here we copy into legacy-compatible place by storing
-- as plaintext? No. Instead leave legacy columns and app will migrate on first save/use.)
-- No destructive changes.
