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
