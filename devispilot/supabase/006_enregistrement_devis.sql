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
