-- DevisPilot – Étape 4 : gestion des clients
-- À coller dans Supabase > SQL Editor > New query, puis cliquer sur Run.

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  company text not null default '',
  email text not null default '',
  phone text not null default '',
  address text not null default '',
  country text not null default '',
  language text not null default 'fr',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists clients_user_id_idx on public.clients (user_id, name);

alter table public.clients enable row level security;

drop policy if exists "clients: lecture" on public.clients;
drop policy if exists "clients: ajout" on public.clients;
drop policy if exists "clients: modification" on public.clients;
drop policy if exists "clients: suppression" on public.clients;

create policy "clients: lecture" on public.clients
  for select using (auth.uid() = user_id);
create policy "clients: ajout" on public.clients
  for insert with check (auth.uid() = user_id);
create policy "clients: modification" on public.clients
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "clients: suppression" on public.clients
  for delete using (auth.uid() = user_id);
