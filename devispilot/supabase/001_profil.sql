-- DevisPilot – Étape 3 : profil professionnel
-- À coller dans Supabase > SQL Editor > New query, puis cliquer sur Run.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  company_name text not null default '',
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  address text not null default '',
  country text not null default '',
  currency text not null default 'EUR',
  tax_label text not null default 'TVA',
  default_tax_rate numeric(5,2) not null default 0 check (default_tax_rate >= 0 and default_tax_rate <= 100),
  quote_language text not null default 'fr',
  brand_color text not null default '#7c3aed',
  logo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profil: lecture par le propriétaire" on public.profiles;
drop policy if exists "profil: création par le propriétaire" on public.profiles;
drop policy if exists "profil: modification par le propriétaire" on public.profiles;

create policy "profil: lecture par le propriétaire" on public.profiles
  for select using (auth.uid() = id);
create policy "profil: création par le propriétaire" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profil: modification par le propriétaire" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Crée automatiquement un profil vide à chaque inscription.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Profils pour les comptes déjà créés avant cette étape.
insert into public.profiles (id, email)
select id, coalesce(email, '') from auth.users
on conflict (id) do nothing;

-- Stockage privé des logos : chaque utilisateur accède uniquement à son dossier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', false, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

drop policy if exists "logos: lecture" on storage.objects;
drop policy if exists "logos: ajout" on storage.objects;
drop policy if exists "logos: modification" on storage.objects;
drop policy if exists "logos: suppression" on storage.objects;

create policy "logos: lecture" on storage.objects for select to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "logos: ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "logos: modification" on storage.objects for update to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "logos: suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text);
