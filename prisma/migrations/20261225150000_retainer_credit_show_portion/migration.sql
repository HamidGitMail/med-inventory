-- Show retainer/credit portion only (not full payment amount) in retainers/credits lists.

-- ============================================================================
-- hb_retainers_list: show retainerAmount for RECEIVE rows
-- ============================================================================
drop function if exists hb_retainers_list(text,text,date,date);
create or replace function hb_retainers_list(p_shop_id text, p_search text default '', p_from date default null, p_to date default null)
returns table(id text, entry_date timestamp, account_id text, account_code text, account_name text, kind text, amount numeric, applied numeric, balance_effect numeric, method integer, memo text, reference text, source text, remaining numeric, reversal_of text, created_by text)
language sql stable as $$
  select s.* from (
    select
      p.id, p."paymentDate", a.id, a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      case when p."payMethod" = 2 then 'APPLY' when p."payMethod" = 3 then 'REFUND'
           when p."reversalOfId" is not null and p.amount < 0 then 'REVERSE_' || case when p."payMethod" = 2 then 'APPLY' else 'REFUND' end
           else 'RECEIVE' end,
      round(case when p."payMethod" not in (2,3) and p."reversalOfId" is null
                 then coalesce(p."retainerAmount", p.amount)
                 else p.amount end, 2),
      round(coalesce((select sum(d."amountPaid") from "PaymentDetail" d where d."paymentId" = p.id), 0), 2),
      round(coalesce(p."retainerAmount",0) - case when p."payMethod" in (2,3) then p.amount else 0 end, 2),
      p."payMethod", p.memo, coalesce(p."receiptNo", ''),
      p."creditSource",
      round(greatest(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),0),2),
      p."reversalOfId", p."createdBy"
    from "Payment" p
    join "Account" a on a.id = p."payeeId" and a."shopId" = p."shopId"
    where p."shopId" = p_shop_id
      and (coalesce(p."retainerAmount",0) > 0 or p."payMethod" in (2,3) or p."reversalOfId" is not null or coalesce(p."creditOriginal",0) > 0)
      and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)
      and (coalesce(p_search,'') = '' or coalesce(p."receiptNo",'') ilike '%'||p_search||'%' or coalesce(p.memo,'') ilike '%'||p_search||'%'
           or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%'
           or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')

    union all

    select 'opening:'||a.id, a."createdAt", a.id, a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      'OPENING', round(a."openingBalance",2), 0::numeric, round(a."openingBalance",2),
      null::integer, 'Opening balance', 'Opening balance', 'OPENING'::text,
      round(greatest(coalesce(a."openingBalance",0)
        - coalesce((select sum(c.amount) from "CreditConsumption" c where c."shopId"=p_shop_id and c."lotId"='opening:'||a.id),0),0),2),
      null::text, null::text
    from "Account" a
    where a."shopId"=p_shop_id and a."isCustomer" and coalesce(a."openingBalance",0) > 0
      and (p_from is null or a."createdAt"::date >= p_from) and (p_to is null or a."createdAt"::date <= p_to)
      and (coalesce(p_search,'') = '' or 'Opening balance' ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%'
           or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%'
           or coalesce(a."parent",'') ilike '%'||p_search||'%')
  ) s
  order by 2 desc;
$$;

-- ============================================================================
-- hb_credits_list: show creditAmount for RECEIVE rows
-- ============================================================================
drop function if exists hb_credits_list(text,text,date,date);
create or replace function hb_credits_list(p_shop_id text, p_search text default '', p_from date default null, p_to date default null)
returns table(id text, entry_date timestamp, account_id text, account_code text, account_name text, kind text, amount numeric, applied numeric, balance_effect numeric, method integer, memo text, reference text, source text, remaining numeric, reversal_of text, created_by text)
language sql stable as $$
  select s.* from (
    select
      p.id, p."paymentDate", a.id, a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      case when p."payMethod" = 2 then 'APPLY' when p."payMethod" = 3 then 'REFUND'
           when p."reversalOfId" is not null and p.amount < 0 then 'REVERSE_' || case when p."payMethod" = 2 then 'APPLY' else 'REFUND' end
           else 'RECEIVE' end,
      round(case when p."payMethod" not in (2,3) and p."reversalOfId" is null
                 then coalesce(p."creditAmount", p.amount)
                 else p.amount end, 2),
      round(coalesce((select sum(d."amountPaid") from "BillPaymentDetail" d where d."billPaymentId" = p.id), 0), 2),
      round(coalesce(p."creditAmount",0) - case when p."payMethod" in (2,3) then p.amount else 0 end, 2),
      p."payMethod", p.memo, coalesce(p."receiptNo", ''),
      p."creditSource",
      round(greatest(coalesce(p."creditOriginal",0) - coalesce(p."creditApplied",0) - coalesce(p."creditRefunded",0),0),2),
      p."reversalOfId", p."createdBy"
    from "BillPayment" p
    join "Account" a on a.id = p."payeeId" and a."shopId" = p."shopId"
    where p."shopId" = p_shop_id
      and (coalesce(p."creditAmount",0) > 0 or p."payMethod" in (2,3) or p."reversalOfId" is not null or coalesce(p."creditOriginal",0) > 0)
      and (p_from is null or p."paymentDate"::date >= p_from) and (p_to is null or p."paymentDate"::date <= p_to)
      and (coalesce(p_search,'') = '' or coalesce(p."receiptNo",'') ilike '%'||p_search||'%' or coalesce(p.memo,'') ilike '%'||p_search||'%'
           or a."code" ilike '%'||p_search||'%' or coalesce(a."firstName",'') ilike '%'||p_search||'%'
           or coalesce(a."lastName",'') ilike '%'||p_search||'%' or coalesce(a."parent",'') ilike '%'||p_search||'%')

    union all

    select 'opening:'||a.id, a."createdAt", a.id, a."code",
      coalesce(nullif(btrim(concat_ws(' ', a."salutation", a."firstName", a."middleName", a."lastName")), ''), a."parent", a."code"),
      'OPENING', round(a."openingBalance",2), 0::numeric, round(a."openingBalance",2),
      null::integer, 'Opening balance', 'Opening balance', 'OPENING'::text,
      round(greatest(coalesce(a."openingBalance",0)
        - coalesce((select sum(c.amount) from "CreditConsumption" c where c."shopId"=p_shop_id and c."lotId"='opening:'||a.id),0),0),2),
      null::text, null::text
    from "Account" a
    where a."shopId"=p_shop_id and not a."isCustomer" and coalesce(a."openingBalance",0) > 0
      and (p_from is null or a."createdAt"::date >= p_from) and (p_to is null or a."createdAt"::date <= p_to)
      and (coalesce(p_search,'') = '' or 'Opening balance' ilike '%'||p_search||'%' or a."code" ilike '%'||p_search||'%'
           or coalesce(a."firstName",'') ilike '%'||p_search||'%' or coalesce(a."lastName",'') ilike '%'||p_search||'%'
           or coalesce(a."parent",'') ilike '%'||p_search||'%')
  ) s
  order by 2 desc;
$$;
