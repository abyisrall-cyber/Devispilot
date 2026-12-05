-- DevisPilot – TOUT-EN-UN : à exécuter UNE fois sur un projet Supabase NEUF (ex. production).
-- Équivaut à exécuter 001 à 008 dans l'ordre. Rejouable sans danger.

-- ===== 001_profil =====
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

-- ===== 002_clients =====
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

-- ===== 003_devis =====
-- DevisPilot – Étape 5 : devis (en-têtes + lignes)
-- À coller dans Supabase > SQL Editor > New query, puis cliquer sur Run.

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  number text not null,
  title text not null default '',
  status text not null default 'brouillon' check (status in ('brouillon','valide')),
  issue_date date not null default current_date,
  valid_until date,
  currency text not null default 'EUR',
  language text not null default 'fr',
  tax_label text not null default 'TVA',
  tax_rate numeric(5,2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  discount_type text not null default 'percent' check (discount_type in ('percent','amount')),
  discount_value numeric(12,2) not null default 0 check (discount_value >= 0),
  notes text not null default '',
  total numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, number)
);

create table if not exists public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  position int not null default 0,
  description text not null,
  quantity numeric(12,3) not null default 1 check (quantity >= 0),
  unit_price numeric(12,2) check (unit_price >= 0)
);

create index if not exists quotes_user_idx on public.quotes (user_id, created_at desc);
create index if not exists quote_items_quote_idx on public.quote_items (quote_id, position);

alter table public.quotes enable row level security;
alter table public.quote_items enable row level security;

drop policy if exists "devis: lecture" on public.quotes;
drop policy if exists "devis: ajout" on public.quotes;
drop policy if exists "devis: modification" on public.quotes;
drop policy if exists "devis: suppression" on public.quotes;
create policy "devis: lecture" on public.quotes for select using (auth.uid() = user_id);
create policy "devis: ajout" on public.quotes for insert with check (auth.uid() = user_id);
create policy "devis: modification" on public.quotes for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "devis: suppression" on public.quotes for delete using (auth.uid() = user_id);

drop policy if exists "lignes: lecture" on public.quote_items;
drop policy if exists "lignes: ajout" on public.quote_items;
drop policy if exists "lignes: modification" on public.quote_items;
drop policy if exists "lignes: suppression" on public.quote_items;
create policy "lignes: lecture" on public.quote_items for select using (auth.uid() = user_id);
create policy "lignes: ajout" on public.quote_items for insert with check (
  auth.uid() = user_id
  and exists (select 1 from public.quotes q where q.id = quote_id and q.user_id = auth.uid())
);
create policy "lignes: modification" on public.quote_items for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "lignes: suppression" on public.quote_items for delete using (auth.uid() = user_id);

-- Prochain numéro de devis de l'utilisateur connecté : DEV-2026-001, DEV-2026-002…
create or replace function public.next_quote_number()
returns text language sql stable as $$
  select 'DEV-' || to_char(now(), 'YYYY') || '-' ||
         lpad((coalesce(max(substring(number from '(\d+)$')::int), 0) + 1)::text, 3, '0')
  from public.quotes
  where user_id = auth.uid()
    and number like 'DEV-' || to_char(now(), 'YYYY') || '-%';
$$;

-- ===== 004_logos_png_jpg =====
-- DevisPilot – Étape 6 : le PDF accepte uniquement les logos PNG et JPG.
-- À coller dans Supabase > SQL Editor > New query, puis cliquer sur Run.
update storage.buckets
set allowed_mime_types = array['image/png','image/jpeg']
where id = 'logos';

-- ===== 005_limites_ia =====
-- DevisPilot – Étape 10 : limite d'utilisation de l'IA par utilisateur
-- À coller dans Supabase > SQL Editor > New query, puis cliquer sur Run.

create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('analyse','transcription')),
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_user_time_idx on public.ai_usage (user_id, created_at desc);

alter table public.ai_usage enable row level security;

-- Lecture et ajout pour soi uniquement. Aucune modification ni suppression :
-- un utilisateur ne peut pas effacer son historique pour contourner la limite.
drop policy if exists "ia: lecture" on public.ai_usage;
drop policy if exists "ia: ajout" on public.ai_usage;
create policy "ia: lecture" on public.ai_usage for select using (auth.uid() = user_id);
create policy "ia: ajout" on public.ai_usage for insert with check (auth.uid() = user_id);

-- Retourne true et enregistre l'appel si l'utilisateur est sous les limites
-- (sur 24 h et sur 1 minute) ; retourne false sinon. Les limites sont fixées par le serveur.
create or replace function public.consume_ai_quota(p_kind text, p_daily_limit int, p_burst_limit int)
returns boolean language plpgsql as $$
declare
  v_day int;
  v_burst int;
begin
  if auth.uid() is null then
    return false;
  end if;
  select count(*) into v_day from public.ai_usage
    where user_id = auth.uid() and created_at > now() - interval '24 hours';
  select count(*) into v_burst from public.ai_usage
    where user_id = auth.uid() and created_at > now() - interval '1 minute';
  if v_day >= p_daily_limit or v_burst >= p_burst_limit then
    return false;
  end if;
  insert into public.ai_usage (user_id, kind) values (auth.uid(), p_kind);
  return true;
end;
$$;

-- ===== 006_enregistrement_devis =====
-- DevisPilot – Étape 10 : enregistrement d'un devis en une seule opération (tout ou rien)
-- À coller dans Supabase > SQL Editor > New query, puis cliquer sur Run.
-- Corrige le risque de perdre les lignes si la connexion coupe pendant l'enregistrement.

create or replace function public.save_quote(p_id uuid, p_fields jsonb, p_items jsonb)
returns uuid language plpgsql as $$
declare
  v_id uuid := p_id;
  v_attempt int := 0;
begin
  if v_id is null then
    -- Nouveau devis : numéro automatique, avec nouvel essai si deux devis se créent en même temps.
    loop
      v_attempt := v_attempt + 1;
      begin
        insert into public.quotes (
          client_id, number, title, status, issue_date, valid_until, currency, language,
          tax_label, tax_rate, discount_type, discount_value, notes, total
        ) values (
          nullif(p_fields->>'client_id', '')::uuid,
          public.next_quote_number(),
          coalesce(p_fields->>'title', ''),
          coalesce(p_fields->>'status', 'brouillon'),
          coalesce(nullif(p_fields->>'issue_date', '')::date, current_date),
          nullif(p_fields->>'valid_until', '')::date,
          coalesce(p_fields->>'currency', 'EUR'),
          coalesce(p_fields->>'language', 'fr'),
          coalesce(p_fields->>'tax_label', 'TVA'),
          coalesce((p_fields->>'tax_rate')::numeric, 0),
          coalesce(p_fields->>'discount_type', 'percent'),
          coalesce((p_fields->>'discount_value')::numeric, 0),
          coalesce(p_fields->>'notes', ''),
          coalesce((p_fields->>'total')::numeric, 0)
        ) returning id into v_id;
        exit;
      exception when unique_violation then
        if v_attempt >= 3 then raise; end if;
      end;
    end loop;
  else
    update public.quotes set
      client_id = nullif(p_fields->>'client_id', '')::uuid,
      title = coalesce(p_fields->>'title', ''),
      status = coalesce(p_fields->>'status', 'brouillon'),
      issue_date = coalesce(nullif(p_fields->>'issue_date', '')::date, current_date),
      valid_until = nullif(p_fields->>'valid_until', '')::date,
      language = coalesce(p_fields->>'language', 'fr'),
      tax_label = coalesce(p_fields->>'tax_label', 'TVA'),
      tax_rate = coalesce((p_fields->>'tax_rate')::numeric, 0),
      discount_type = coalesce(p_fields->>'discount_type', 'percent'),
      discount_value = coalesce((p_fields->>'discount_value')::numeric, 0),
      notes = coalesce(p_fields->>'notes', ''),
      total = coalesce((p_fields->>'total')::numeric, 0),
      updated_at = now()
    where id = v_id;
    if not found then
      raise exception 'Devis introuvable';
    end if;
    delete from public.quote_items where quote_id = v_id;
  end if;

  insert into public.quote_items (quote_id, position, description, quantity, unit_price)
  select v_id, (t.ord - 1)::int, t.item->>'description',
         (t.item->>'quantity')::numeric, nullif(t.item->>'unit_price', '')::numeric
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(item, ord);

  return v_id;
end;
$$;

-- ===== 007_abonnements =====
-- DevisPilot – Étape 11 : abonnements à terme (période prépayée) et limites par plan
-- À coller dans Supabase > SQL Editor > New query, puis cliquer sur Run.
-- Exécuter APRÈS 005 et 006. Rejouable sans danger.

-- Limites de chaque plan : modifiables à tout moment dans Supabase (Table Editor > plan_limits).
create table if not exists public.plan_limits (
  plan text primary key check (plan in ('free','pro')),
  max_quotes int,                       -- null = illimité
  ai_daily int not null,                -- appels IA max sur 24 h
  ai_burst int not null                 -- appels IA max sur 1 minute
);
insert into public.plan_limits (plan, max_quotes, ai_daily, ai_burst) values
  ('free', 5, 10, 3),
  ('pro', null, 100, 5)
on conflict (plan) do nothing;
alter table public.plan_limits enable row level security;
drop policy if exists "limites: lecture" on public.plan_limits;
create policy "limites: lecture" on public.plan_limits for select using (true);

-- Abonnement actuel de chaque utilisateur. Aucune écriture possible depuis l'application :
-- seul apply_payment() (ci-dessous) ou l'administrateur peut le modifier.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','pro')),
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
drop policy if exists "abonnement: lecture" on public.subscriptions;
create policy "abonnement: lecture" on public.subscriptions for select using (auth.uid() = user_id);

-- Historique des paiements (un paiement = une période prépayée).
create table if not exists public.payments (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  provider_ref text not null,
  plan text not null check (plan in ('free','pro')),
  months int not null check (months between 1 and 36),
  amount numeric(14,2),
  currency text,
  created_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
alter table public.payments enable row level security;
drop policy if exists "paiements: lecture" on public.payments;
create policy "paiements: lecture" on public.payments for select using (auth.uid() = user_id);

-- Plan en vigueur : « pro » tant que la période payée n'est pas terminée, sinon « free ».
create or replace function public.current_plan()
returns text language sql stable as $$
  select coalesce(
    (select s.plan from public.subscriptions s
      where s.user_id = auth.uid() and s.current_period_end > now()),
    'free'
  );
$$;

-- Enregistre un paiement et prolonge l'abonnement de p_months mois.
--  * Idempotent : le même (provider, référence) n'est jamais compté deux fois.
--  * Les périodes s'additionnent : renouveler avant l'échéance ajoute des mois à la fin actuelle.
--  * Réservé à l'administrateur / au serveur (rôle service_role) : refusé aux utilisateurs.
create or replace function public.apply_payment(
  p_user uuid, p_plan text, p_months int, p_provider text, p_ref text,
  p_amount numeric default null, p_currency text default null
) returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_rows int;
  v_end timestamptz;
begin
  if p_plan <> 'pro' then raise exception 'Plan invalide'; end if;
  if p_months < 1 or p_months > 36 then raise exception 'Durée invalide'; end if;
  if coalesce(trim(p_ref), '') = '' or coalesce(trim(p_provider), '') = '' then
    raise exception 'Référence de paiement obligatoire';
  end if;

  insert into public.payments (user_id, provider, provider_ref, plan, months, amount, currency)
  values (p_user, p_provider, p_ref, p_plan, p_months, p_amount, p_currency)
  on conflict (provider, provider_ref) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then  -- paiement déjà enregistré : on ne prolonge pas une seconde fois
    select current_period_end into v_end from public.subscriptions where user_id = p_user;
    return v_end;
  end if;

  insert into public.subscriptions (user_id, plan, current_period_end)
  values (p_user, p_plan, now() + make_interval(months => p_months))
  on conflict (user_id) do update set
    plan = excluded.plan,
    current_period_end = greatest(coalesce(public.subscriptions.current_period_end, now()), now())
                         + make_interval(months => p_months),
    updated_at = now()
  returning current_period_end into v_end;
  return v_end;
end;
$$;

revoke all on function public.apply_payment(uuid, text, int, text, text, numeric, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.apply_payment(uuid, text, int, text, text, numeric, text) to service_role;
  end if;
end $$;

-- Limite IA selon le plan (remplace la version de l'étape 10 : les limites ne viennent plus du client).
drop function if exists public.consume_ai_quota(text, int, int);
create or replace function public.consume_ai_quota(p_kind text)
returns boolean language plpgsql as $$
declare
  v_daily int; v_burst int; v_day int; v_min int;
begin
  if auth.uid() is null then return false; end if;
  select ai_daily, ai_burst into v_daily, v_burst
    from public.plan_limits where plan = public.current_plan();
  if not found then return false; end if;
  select count(*) into v_day from public.ai_usage
    where user_id = auth.uid() and created_at > now() - interval '24 hours';
  select count(*) into v_min from public.ai_usage
    where user_id = auth.uid() and created_at > now() - interval '1 minute';
  if v_day >= v_daily or v_min >= v_burst then return false; end if;
  insert into public.ai_usage (user_id, kind) values (auth.uid(), p_kind);
  return true;
end;
$$;

-- Enregistrement d'un devis : même fonction qu'à l'étape 10, avec la limite du plan en plus.
create or replace function public.save_quote(p_id uuid, p_fields jsonb, p_items jsonb)
returns uuid language plpgsql as $$
declare
  v_id uuid := p_id;
  v_attempt int := 0;
  v_max int;
begin
  if v_id is null then
    -- Limite du plan (table plan_limits) : le plan gratuit a un nombre maximal de devis.
    select max_quotes into v_max from public.plan_limits where plan = public.current_plan();
    if not found then
      raise exception 'LIMITE_DEVIS';
    end if;
    if v_max is not null and (select count(*) from public.quotes where user_id = auth.uid()) >= v_max then
      raise exception 'LIMITE_DEVIS';
    end if;
    -- Nouveau devis : numéro automatique, avec nouvel essai si deux devis se créent en même temps.
    loop
      v_attempt := v_attempt + 1;
      begin
        insert into public.quotes (
          client_id, number, title, status, issue_date, valid_until, currency, language,
          tax_label, tax_rate, discount_type, discount_value, notes, total
        ) values (
          nullif(p_fields->>'client_id', '')::uuid,
          public.next_quote_number(),
          coalesce(p_fields->>'title', ''),
          coalesce(p_fields->>'status', 'brouillon'),
          coalesce(nullif(p_fields->>'issue_date', '')::date, current_date),
          nullif(p_fields->>'valid_until', '')::date,
          coalesce(p_fields->>'currency', 'EUR'),
          coalesce(p_fields->>'language', 'fr'),
          coalesce(p_fields->>'tax_label', 'TVA'),
          coalesce((p_fields->>'tax_rate')::numeric, 0),
          coalesce(p_fields->>'discount_type', 'percent'),
          coalesce((p_fields->>'discount_value')::numeric, 0),
          coalesce(p_fields->>'notes', ''),
          coalesce((p_fields->>'total')::numeric, 0)
        ) returning id into v_id;
        exit;
      exception when unique_violation then
        if v_attempt >= 3 then raise; end if;
      end;
    end loop;
  else
    update public.quotes set
      client_id = nullif(p_fields->>'client_id', '')::uuid,
      title = coalesce(p_fields->>'title', ''),
      status = coalesce(p_fields->>'status', 'brouillon'),
      issue_date = coalesce(nullif(p_fields->>'issue_date', '')::date, current_date),
      valid_until = nullif(p_fields->>'valid_until', '')::date,
      language = coalesce(p_fields->>'language', 'fr'),
      tax_label = coalesce(p_fields->>'tax_label', 'TVA'),
      tax_rate = coalesce((p_fields->>'tax_rate')::numeric, 0),
      discount_type = coalesce(p_fields->>'discount_type', 'percent'),
      discount_value = coalesce((p_fields->>'discount_value')::numeric, 0),
      notes = coalesce(p_fields->>'notes', ''),
      total = coalesce((p_fields->>'total')::numeric, 0),
      updated_at = now()
    where id = v_id;
    if not found then
      raise exception 'Devis introuvable';
    end if;
    delete from public.quote_items where quote_id = v_id;
  end if;

  insert into public.quote_items (quote_id, position, description, quantity, unit_price)
  select v_id, (t.ord - 1)::int, t.item->>'description',
         (t.item->>'quantity')::numeric, nullif(t.item->>'unit_price', '')::numeric
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(item, ord);

  return v_id;
end;
$$;

-- ===== 008_paiements =====
-- DevisPilot – Étape 15 : paiement en ligne (carte + mobile money) des abonnements
-- À coller dans Supabase > SQL Editor > New query, puis cliquer sur Run.
-- Exécuter APRÈS 007. Rejouable sans danger.

-- Prix du plan Pro par durée et par devise. VOUS les fixez (aucune valeur par défaut) :
-- Table Editor > plan_prices, ou voir le README. Seuls les prix « active » sont proposés.
create table if not exists public.plan_prices (
  months int not null check (months between 1 and 36),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount numeric(14,2) not null check (amount > 0),
  active boolean not null default true,
  primary key (months, currency)
);
alter table public.plan_prices enable row level security;
drop policy if exists "prix: lecture" on public.plan_prices;
create policy "prix: lecture" on public.plan_prices for select using (true);

-- Une « intention de paiement » = une tentative de paiement d'un utilisateur, avec le prix
-- figé AU MOMENT où elle est créée. Aucune écriture directe : uniquement via les fonctions ci-dessous.
create table if not exists public.payment_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  months int not null,
  amount numeric(14,2) not null,
  currency text not null,
  provider text not null default 'flutterwave',
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  provider_ref text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists payment_intents_user_idx on public.payment_intents (user_id, created_at desc);
alter table public.payment_intents enable row level security;
drop policy if exists "intentions: lecture" on public.payment_intents;
create policy "intentions: lecture" on public.payment_intents for select using (auth.uid() = user_id);

-- Création d'une intention : le PRIX VIENT DE LA BASE, jamais du navigateur.
create or replace function public.create_payment_intent(p_months int, p_currency text)
returns table (id uuid, amount numeric, currency text)
language plpgsql security definer set search_path = public as $$
declare
  v_price numeric;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'NON_CONNECTE'; end if;
  select pp.amount into v_price from public.plan_prices pp
    where pp.months = p_months and pp.currency = p_currency and pp.active;
  if not found then raise exception 'PRIX_INTROUVABLE'; end if;
  -- Anti-abus : pas plus de 10 tentatives par heure et par utilisateur.
  if (select count(*) from public.payment_intents i
        where i.user_id = auth.uid() and i.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'TROP_DE_TENTATIVES';
  end if;
  insert into public.payment_intents (user_id, months, amount, currency)
    values (auth.uid(), p_months, v_price, p_currency)
    returning payment_intents.id into v_id;
  return query select v_id, v_price, p_currency;
end;
$$;
revoke all on function public.create_payment_intent(int, text) from public, anon;
grant execute on function public.create_payment_intent(int, text) to authenticated;

-- Confirmation d'un paiement VÉRIFIÉ auprès du service de paiement (réservé au serveur : service_role).
-- Idempotent : confirmer deux fois la même intention ne prolonge qu'une fois.
create or replace function public.confirm_payment_intent(
  p_intent uuid, p_provider_ref text, p_amount numeric, p_currency text
) returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v public.payment_intents%rowtype;
  v_end timestamptz;
begin
  select * into v from public.payment_intents where id = p_intent for update;
  if not found then raise exception 'INTENTION_INTROUVABLE'; end if;
  if v.status = 'paid' then
    select current_period_end into v_end from public.subscriptions where user_id = v.user_id;
    return v_end;
  end if;
  if p_currency is distinct from v.currency or p_amount is null or p_amount < v.amount then
    raise exception 'MONTANT_INVALIDE';
  end if;
  update public.payment_intents
    set status = 'paid', provider_ref = p_provider_ref, paid_at = now()
    where id = v.id;
  return public.apply_payment(v.user_id, 'pro', v.months, v.provider, v.id::text, v.amount, v.currency);
end;
$$;

-- Marque une intention comme échouée (paiement refusé ou annulé), sans toucher à une intention déjà payée.
create or replace function public.fail_payment_intent(p_intent uuid)
returns void language sql security definer set search_path = public as $$
  update public.payment_intents set status = 'failed' where id = p_intent and status = 'pending';
$$;

revoke all on function public.confirm_payment_intent(uuid, text, numeric, text) from public, anon, authenticated;
revoke all on function public.fail_payment_intent(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.confirm_payment_intent(uuid, text, numeric, text) to service_role;
    grant execute on function public.fail_payment_intent(uuid) to service_role;
  end if;
end $$;

