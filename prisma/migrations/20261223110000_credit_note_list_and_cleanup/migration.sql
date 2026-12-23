-- Drop old 7-arg overloads that the previous migration left behind
DROP FUNCTION IF EXISTS hb_customer_credit_note_save(text,text,text,timestamp,text,text,jsonb);
DROP FUNCTION IF EXISTS hb_distributor_credit_note_save(text,text,text,text,timestamp,text,jsonb);

-- Drop old list functions (return type changed, can't replace in place)
DROP FUNCTION IF EXISTS hb_customer_credit_notes_list(text,text,text,date,date);
DROP FUNCTION IF EXISTS hb_distributor_credit_notes_list(text,text,text,date,date);

-- Recreate list functions with item detail columns (qty, units, batch)
CREATE OR REPLACE FUNCTION hb_customer_credit_notes_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
) RETURNS TABLE(
  id text, credit_note_number integer, note_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, note_amount numeric, balance numeric, paid boolean, memo text, client text, detail_count integer,
  total_qty numeric, total_units integer, batches text
) LANGUAGE sql STABLE AS $$
  SELECT cn.id, cn."creditNoteNumber", cn."noteDate", cn."accountId", a.code,
    coalesce(nullif(btrim(concat_ws(' ', a.salutation, a."firstName", a."middleName", a."lastName")), ''), a.parent, a.code) as account_name,
    cn."totalAmount", cn."vatAmount", cn."discountAmount", cn."invoiceAmount",
    cn.balance, cn.paid, cn.memo, cn.client,
    agg.cnt::integer,
    agg.sum_qty,
    agg.sum_units::integer,
    agg.batches
  FROM "CustomerCreditNote" cn
  JOIN "Account" a ON a.id = cn."accountId"
  LEFT JOIN LATERAL (
    SELECT count(*) as cnt,
           coalesce(sum(d.qty),0) as sum_qty,
           coalesce(sum(coalesce(d."totalUnits",0)),0) as sum_units,
           string_agg(DISTINCT d.batch, ', ' ORDER BY d.batch) as batches
    FROM "CustomerCreditNoteDetail" d WHERE d."noteId"=cn.id
  ) agg ON true
  WHERE cn."shopId" = p_shop_id
    AND (coalesce(p_filter,'all')='all' OR (p_filter='paid' AND cn.paid) OR (p_filter='unpaid' AND NOT cn.paid))
    AND (coalesce(p_search,'')='' OR cast(cn."creditNoteNumber" as text) ilike '%'||p_search||'%' OR coalesce(cn.memo,'') ilike '%'||p_search||'%' OR coalesce(cn.client,'') ilike '%'||p_search||'%' OR a.code ilike '%'||p_search||'%' OR coalesce(a."firstName",'') ilike '%'||p_search||'%' OR coalesce(a."lastName",'') ilike '%'||p_search||'%' OR coalesce(a.parent,'') ilike '%'||p_search||'%')
    AND (p_from IS NULL OR cn."noteDate"::date >= p_from)
    AND (p_to IS NULL OR cn."noteDate"::date <= p_to)
  ORDER BY cn."creditNoteNumber" DESC;
$$;

CREATE OR REPLACE FUNCTION hb_distributor_credit_notes_list(
  p_shop_id text, p_filter text default 'all', p_search text default '',
  p_from date default null, p_to date default null
) RETURNS TABLE(
  id text, credit_note_number text, note_date timestamp, account_id text, account_code text, account_name text,
  total_amount numeric, vat_amount numeric, discount_amount numeric, note_amount numeric, balance numeric, paid boolean, memo text, detail_count integer,
  total_qty numeric, total_units integer, batches text
) LANGUAGE sql STABLE AS $$
  SELECT cn.id, cn."creditNoteNumber", cn."noteDate", cn."accountId", a.code,
    coalesce(nullif(btrim(concat_ws(' ', a.salutation, a."firstName", a."middleName", a."lastName")), ''), a.parent, a.code) as account_name,
    cn."totalAmount", cn."vatAmount", cn."discountAmount", cn."billAmount",
    cn.balance, cn.paid, cn.memo,
    agg.cnt::integer,
    agg.sum_qty,
    agg.sum_units::integer,
    agg.batches
  FROM "DistributorCreditNote" cn
  JOIN "Account" a ON a.id = cn."accountId"
  LEFT JOIN LATERAL (
    SELECT count(*) as cnt,
           coalesce(sum(d.qty),0) as sum_qty,
           coalesce(sum(coalesce(d."totalUnits",0)),0) as sum_units,
           string_agg(DISTINCT d.batch, ', ' ORDER BY d.batch) as batches
    FROM "DistributorCreditNoteDetail" d WHERE d."noteId"=cn.id
  ) agg ON true
  WHERE cn."shopId" = p_shop_id
    AND (coalesce(p_filter,'all')='all' OR (p_filter='paid' AND cn.paid) OR (p_filter='unpaid' AND NOT cn.paid))
    AND (coalesce(p_search,'')='' OR cn."creditNoteNumber" ilike '%'||p_search||'%' OR coalesce(cn.memo,'') ilike '%'||p_search||'%' OR a.code ilike '%'||p_search||'%' OR coalesce(a."firstName",'') ilike '%'||p_search||'%' OR coalesce(a."lastName",'') ilike '%'||p_search||'%' OR coalesce(a.parent,'') ilike '%'||p_search||'%')
    AND (p_from IS NULL OR cn."noteDate"::date >= p_from)
    AND (p_to IS NULL OR cn."noteDate"::date <= p_to)
  ORDER BY cn."noteDate" DESC, cn."creditNoteNumber" DESC;
$$;
