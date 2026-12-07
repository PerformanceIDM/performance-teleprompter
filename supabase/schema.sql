-- ============================================================
-- Performance Teleprompter — schema do Supabase
-- Como aplicar: no painel do Supabase, abra "SQL Editor" >
-- "New query", cole este arquivo inteiro e clique em "Run".
-- ============================================================

-- Tabela de roteiros
create table if not exists public.scripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Roteiro sem título',
  content text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Índices úteis
create index if not exists scripts_user_id_idx on public.scripts (user_id);
create index if not exists scripts_updated_at_idx on public.scripts (user_id, updated_at desc);

-- Atualiza updated_at automaticamente a cada edição
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists scripts_set_updated_at on public.scripts;
create trigger scripts_set_updated_at
  before update on public.scripts
  for each row
  execute function public.set_updated_at();

-- Row Level Security: cada usuário só vê e edita os próprios roteiros
alter table public.scripts enable row level security;

drop policy if exists "scripts_select_own" on public.scripts;
create policy "scripts_select_own"
  on public.scripts for select
  using (auth.uid() = user_id);

drop policy if exists "scripts_insert_own" on public.scripts;
create policy "scripts_insert_own"
  on public.scripts for insert
  with check (auth.uid() = user_id);

drop policy if exists "scripts_update_own" on public.scripts;
create policy "scripts_update_own"
  on public.scripts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "scripts_delete_own" on public.scripts;
create policy "scripts_delete_own"
  on public.scripts for delete
  using (auth.uid() = user_id);
