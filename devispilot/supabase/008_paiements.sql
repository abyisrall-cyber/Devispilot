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
