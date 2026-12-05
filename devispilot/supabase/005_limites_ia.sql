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
