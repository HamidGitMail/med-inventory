-- Expenses: expense codes and daily expense log.

create or replace function hb_expense_codes_list(p_shop_id text, p_search text default '')
returns table (
  id text, expense text, description text, rate numeric, created_at timestamp
)
language sql stable as $$
  select e.id, e.expense, e.description, e.rate, e."createdAt"
  from "ExpenseCode" e
  where e."shopId" = p_shop_id
    and (
      coalesce(p_search, '') = ''
      or e.expense ilike '%' || p_search || '%'
      or coalesce(e.description, '') ilike '%' || p_search || '%'
    )
  order by e.expense;
$$;

create or replace function hb_expense_code_get(p_shop_id text, p_id text)
returns table (id text, expense text, description text, rate numeric)
language sql stable as $$
  select e.id, e.expense, e.description, e.rate
  from "ExpenseCode" e
  where e.id = p_id and e."shopId" = p_shop_id;
$$;

create or replace function hb_expense_code_save(
  p_shop_id text, p_id text, p_expense text, p_description text, p_rate numeric
) returns jsonb
language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id, '')), '');
  v_expense text := btrim(coalesce(p_expense, ''));
begin
  if v_expense = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;

  if exists (
    select 1 from "ExpenseCode" e
    where e."shopId" = p_shop_id and lower(e.expense) = lower(v_expense)
      and (v_id is null or e.id <> v_id)
  ) then
    return jsonb_build_object('ok', false, 'code', 'duplicate_name');
  end if;

  if v_id is null then
    insert into "ExpenseCode"(id, "shopId", expense, description, rate, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_expense, nullif(btrim(coalesce(p_description,'')),''), coalesce(p_rate,0), now())
    returning id into v_id;
  else
    update "ExpenseCode"
    set expense = v_expense,
        description = nullif(btrim(coalesce(p_description,'')), ''),
        rate = coalesce(p_rate,0),
        "updatedAt" = now()
    where id = v_id and "shopId" = p_shop_id;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function hb_expense_code_delete(p_shop_id text, p_id text)
returns jsonb
language plpgsql as $$
declare
  v_name text;
begin
  select e.expense into v_name from "ExpenseCode" e where e.id = p_id and e."shopId" = p_shop_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  if exists (select 1 from "ExpenseLog" l where l."shopId" = p_shop_id and l.expense = v_name) then
    return jsonb_build_object('ok', false, 'code', 'in_use');
  end if;
  delete from "ExpenseCode" where id = p_id and "shopId" = p_shop_id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function hb_expense_logs_list(p_shop_id text, p_search text default '')
returns table (
  id text, expense text, description text, entry_date timestamp,
  discount numeric, markup numeric, rate numeric, qty numeric, amount numeric
)
language sql stable as $$
  select l.id, l.expense, l.description, l."entryDate", l.discount, l.markup, l.rate, l.qty, l.amount
  from "ExpenseLog" l
  where l."shopId" = p_shop_id
    and (
      coalesce(p_search, '') = ''
      or l.expense ilike '%' || p_search || '%'
      or coalesce(l.description, '') ilike '%' || p_search || '%'
    )
  order by l."entryDate" desc, l.id desc;
$$;

create or replace function hb_expense_log_get(p_shop_id text, p_id text)
returns table (
  id text, expense text, description text, entry_date timestamp,
  discount numeric, markup numeric, rate numeric, qty numeric, amount numeric
)
language sql stable as $$
  select l.id, l.expense, l.description, l."entryDate", l.discount, l.markup, l.rate, l.qty, l.amount
  from "ExpenseLog" l
  where l.id = p_id and l."shopId" = p_shop_id;
$$;

create or replace function hb_expense_log_save(
  p_shop_id text, p_id text, p_expense text, p_description text, p_entry_date timestamp,
  p_discount numeric, p_markup numeric, p_rate numeric, p_qty numeric
) returns jsonb
language plpgsql as $$
declare
  v_id text := nullif(btrim(coalesce(p_id,'')),'');
  v_expense text := btrim(coalesce(p_expense,''));
  v_qty numeric := coalesce(p_qty, 1);
  v_rate numeric := coalesce(p_rate, 0);
  v_discount numeric := coalesce(p_discount, 0);
  v_markup numeric := coalesce(p_markup, 0);
  v_amount numeric;
begin
  if v_expense = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;
  v_amount := round((v_qty * v_rate) + v_markup - v_discount, 2);

  if v_id is null then
    insert into "ExpenseLog"(id, "shopId", expense, description, "entryDate", discount, markup, rate, qty, amount, "updatedAt")
    values (gen_random_uuid()::text, p_shop_id, v_expense, nullif(btrim(coalesce(p_description,'')),''),
            coalesce(p_entry_date, now()), v_discount, v_markup, v_rate, v_qty, v_amount, now())
    returning id into v_id;
  else
    update "ExpenseLog"
    set expense = v_expense,
        description = nullif(btrim(coalesce(p_description,'')),''),
        "entryDate" = coalesce(p_entry_date, now()),
        discount = v_discount,
        markup = v_markup,
        rate = v_rate,
        qty = v_qty,
        amount = v_amount,
        "updatedAt" = now()
    where id = v_id and "shopId" = p_shop_id;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'not_found');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'amount', v_amount);
end;
$$;

create or replace function hb_expense_log_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
begin
  delete from "ExpenseLog" where id = p_id and "shopId" = p_shop_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
