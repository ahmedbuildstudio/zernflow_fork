-- Multi Zernio API keys per workspace
create table if not exists public.workspace_zernio_keys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  label text,
  api_key_encrypted text not null,
  key_last4 text,
  status text not null default 'active', -- active | invalid | rate_limited
  last_error text,
  last_tested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_zernio_keys_workspace_id_idx on public.workspace_zernio_keys(workspace_id);

alter table public.workspace_zernio_keys enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='workspace_zernio_keys' and policyname='Users can view Zernio keys in their workspaces'
  ) then
    create policy "Users can view Zernio keys in their workspaces"
      on public.workspace_zernio_keys for select
      using (is_workspace_member(workspace_id));
  end if;
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='workspace_zernio_keys' and policyname='Users can manage Zernio keys in their workspaces'
  ) then
    create policy "Users can manage Zernio keys in their workspaces"
      on public.workspace_zernio_keys for all
      using (is_workspace_member(workspace_id));
  end if;
end $$;

drop trigger if exists workspace_zernio_keys_set_updated_at on public.workspace_zernio_keys;
create trigger workspace_zernio_keys_set_updated_at
before update on public.workspace_zernio_keys
for each row execute function public.update_updated_at();

-- Track which Zernio key a channel belongs to
alter table public.channels add column if not exists zernio_key_id uuid references public.workspace_zernio_keys(id) on delete set null;
create index if not exists channels_zernio_key_id_idx on public.channels(zernio_key_id);

-- Migrate existing single workspace key into workspace_zernio_keys (idempotent)
insert into public.workspace_zernio_keys (workspace_id, label, api_key_encrypted, key_last4, status)
select w.id, 'Migrated key', w.late_api_key_encrypted, right(coalesce(w.late_api_key_encrypted,''), 4), 'active'
from public.workspaces w
where w.late_api_key_encrypted is not null
  and length(trim(w.late_api_key_encrypted)) > 0
  and not exists (
    select 1 from public.workspace_zernio_keys k
    where k.workspace_id = w.id and k.api_key_encrypted = w.late_api_key_encrypted
  );

-- Backfill channel zernio_key_id to the workspace's migrated/only key when unambiguous
update public.channels c
set zernio_key_id = k.id
from (
  select distinct on (workspace_id) id, workspace_id
  from public.workspace_zernio_keys
  order by workspace_id, created_at asc
) k
where c.workspace_id = k.workspace_id
  and c.zernio_key_id is null;
