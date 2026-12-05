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
