-- Gap analysis fixes: GST split, state codes, fuzzy search, FEFO helpers,
-- daily cash closing, dead stock, expiry value at risk, GSTR-1 data,
-- top items by margin, and near-expiry returnable suggestions.

-- =========================================================================
-- 1. Schema: GST split columns + state codes + DayClosure table
-- =========================================================================

-- State codes on Shop and Account
ALTER TABLE "Shop" ADD COLUMN IF NOT EXISTS "stateCode" text;
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "stateCode" text;

-- GST split on InvoiceDetail
ALTER TABLE "InvoiceDetail" ADD COLUMN IF NOT EXISTS "cgst" decimal(9,4);
ALTER TABLE "InvoiceDetail" ADD COLUMN IF NOT EXISTS "sgst" decimal(9,4);
ALTER TABLE "InvoiceDetail" ADD COLUMN IF NOT EXISTS "igst" decimal(9,4);
ALTER TABLE "InvoiceDetail" ADD COLUMN IF NOT EXISTS "cgstAmount" decimal(18,2);
ALTER TABLE "InvoiceDetail" ADD COLUMN IF NOT EXISTS "sgstAmount" decimal(18,2);
ALTER TABLE "InvoiceDetail" ADD COLUMN IF NOT EXISTS "igstAmount" decimal(18,2);

-- GST split on Invoice (totals)
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "totalCgst" decimal(18,2) DEFAULT 0;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "totalSgst" decimal(18,2) DEFAULT 0;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "totalIgst" decimal(18,2) DEFAULT 0;

-- GST split on BillDetail
ALTER TABLE "BillDetail" ADD COLUMN IF NOT EXISTS "cgst" decimal(9,4);
ALTER TABLE "BillDetail" ADD COLUMN IF NOT EXISTS "sgst" decimal(9,4);
ALTER TABLE "BillDetail" ADD COLUMN IF NOT EXISTS "igst" decimal(9,4);
ALTER TABLE "BillDetail" ADD COLUMN IF NOT EXISTS "cgstAmount" decimal(18,2);
ALTER TABLE "BillDetail" ADD COLUMN IF NOT EXISTS "sgstAmount" decimal(18,2);
ALTER TABLE "BillDetail" ADD COLUMN IF NOT EXISTS "igstAmount" decimal(18,2);

-- GST split on Bill (totals)
ALTER TABLE "Bill" ADD COLUMN IF NOT EXISTS "totalCgst" decimal(18,2) DEFAULT 0;
ALTER TABLE "Bill" ADD COLUMN IF NOT EXISTS "totalSgst" decimal(18,2) DEFAULT 0;
ALTER TABLE "Bill" ADD COLUMN IF NOT EXISTS "totalIgst" decimal(18,2) DEFAULT 0;

-- GST split on CustomerCreditNoteDetail
ALTER TABLE "CustomerCreditNoteDetail" ADD COLUMN IF NOT EXISTS "cgst" decimal(9,4);
ALTER TABLE "CustomerCreditNoteDetail" ADD COLUMN IF NOT EXISTS "sgst" decimal(9,4);
ALTER TABLE "CustomerCreditNoteDetail" ADD COLUMN IF NOT EXISTS "igst" decimal(9,4);
ALTER TABLE "CustomerCreditNoteDetail" ADD COLUMN IF NOT EXISTS "cgstAmount" decimal(18,2);
ALTER TABLE "CustomerCreditNoteDetail" ADD COLUMN IF NOT EXISTS "sgstAmount" decimal(18,2);
ALTER TABLE "CustomerCreditNoteDetail" ADD COLUMN IF NOT EXISTS "igstAmount" decimal(18,2);

-- GST split on CustomerCreditNote (totals)
ALTER TABLE "CustomerCreditNote" ADD COLUMN IF NOT EXISTS "totalCgst" decimal(18,2) DEFAULT 0;
ALTER TABLE "CustomerCreditNote" ADD COLUMN IF NOT EXISTS "totalSgst" decimal(18,2) DEFAULT 0;
ALTER TABLE "CustomerCreditNote" ADD COLUMN IF NOT EXISTS "totalIgst" decimal(18,2) DEFAULT 0;

-- GST split on DistributorCreditNoteDetail
ALTER TABLE "DistributorCreditNoteDetail" ADD COLUMN IF NOT EXISTS "cgst" decimal(9,4);
ALTER TABLE "DistributorCreditNoteDetail" ADD COLUMN IF NOT EXISTS "sgst" decimal(9,4);
ALTER TABLE "DistributorCreditNoteDetail" ADD COLUMN IF NOT EXISTS "igst" decimal(9,4);
ALTER TABLE "DistributorCreditNoteDetail" ADD COLUMN IF NOT EXISTS "cgstAmount" decimal(18,2);
ALTER TABLE "DistributorCreditNoteDetail" ADD COLUMN IF NOT EXISTS "sgstAmount" decimal(18,2);
ALTER TABLE "DistributorCreditNoteDetail" ADD COLUMN IF NOT EXISTS "igstAmount" decimal(18,2);

-- GST split on DistributorCreditNote (totals)
ALTER TABLE "DistributorCreditNote" ADD COLUMN IF NOT EXISTS "totalCgst" decimal(18,2) DEFAULT 0;
ALTER TABLE "DistributorCreditNote" ADD COLUMN IF NOT EXISTS "totalSgst" decimal(18,2) DEFAULT 0;
ALTER TABLE "DistributorCreditNote" ADD COLUMN IF NOT EXISTS "totalIgst" decimal(18,2) DEFAULT 0;

-- Split payment modes (JSONB)
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "paymentModes" jsonb;

-- Daily cash closing table
CREATE TABLE IF NOT EXISTS "DayClosure" (
  "id" text NOT NULL DEFAULT gen_random_uuid()::text,
  "shopId" text NOT NULL,
  "closureDate" date NOT NULL,
  "userId" text NOT NULL,
  "systemCash" decimal(18,2) NOT NULL DEFAULT 0,
  "countedCash" decimal(18,2) NOT NULL DEFAULT 0,
  "variance" decimal(18,2) NOT NULL DEFAULT 0,
  "note" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT now(),
  CONSTRAINT "DayClosure_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DayClosure_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE,
  CONSTRAINT "DayClosure_shopId_closureDate_key" UNIQUE ("shopId", "closureDate")
);
CREATE INDEX IF NOT EXISTS "DayClosure_shopId_idx" ON "DayClosure"("shopId");

-- =========================================================================
-- 2. Fuzzy search with pg_trgm
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN trigram indexes for fuzzy matching
CREATE INDEX IF NOT EXISTS "Item_name_trgm_idx" ON "Item" USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Account_firstName_trgm_idx" ON "Account" USING gin ("firstName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Account_lastName_trgm_idx" ON "Account" USING gin ("lastName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Account_code_trgm_idx" ON "Account" USING gin (code gin_trgm_ops);

-- Replace global search with fuzzy fallback
CREATE OR REPLACE FUNCTION hb_global_search(p_shop_id text, p_query text)
RETURNS TABLE (kind text, id text, label text, detail text)
LANGUAGE sql STABLE AS $$
  SELECT * FROM (
    -- accounts: exact ilike first
    SELECT 'account'::text AS kind, a.id,
           a.code || ' · ' || coalesce(nullif(btrim(concat_ws(' ', a."firstName", a."lastName")), ''), a.parent, a.code) AS label,
           coalesce(cc.mobile, cc.phone, '') AS detail
    FROM "Account" a
    LEFT JOIN LATERAL (
      SELECT ad.id FROM "Address" ad
      WHERE ad."shopId" = a."shopId" AND ad."entityId" = a.id
      ORDER BY ad."sortOrder" ASC, ad.id ASC LIMIT 1
    ) ad ON true
    LEFT JOIN LATERAL (
      SELECT c.phone, c.mobile FROM "ContactCommunication" c
      WHERE c."shopId" = a."shopId" AND c."addressId" = ad.id
      ORDER BY c.id ASC LIMIT 1
    ) cc ON true
    WHERE a."shopId" = p_shop_id
      AND (a.code ILIKE '%' || p_query || '%'
        OR coalesce(a."firstName", '') ILIKE '%' || p_query || '%'
        OR coalesce(a."lastName", '') ILIKE '%' || p_query || '%'
        OR coalesce(a.parent, '') ILIKE '%' || p_query || '%'
        OR coalesce(cc.mobile, '') ILIKE '%' || p_query || '%'
        OR coalesce(cc.phone, '') ILIKE '%' || p_query || '%'
        -- fuzzy fallback
        OR similarity(coalesce(a."firstName", ''), p_query) > 0.3
        OR similarity(coalesce(a."lastName", ''), p_query) > 0.3
        OR similarity(a.code, p_query) > 0.3)

    UNION ALL

    SELECT 'item', i.id, i.name, concat_ws(' · ', nullif(i.barcode, ''), nullif(i.pack, ''))
    FROM "Item" i
    WHERE i."shopId" = p_shop_id
      AND (i.name ILIKE '%' || p_query || '%'
        OR coalesce(i.barcode, '') ILIKE '%' || p_query || '%'
        OR coalesce(i.manufacturer, '') ILIKE '%' || p_query || '%'
        -- fuzzy fallback
        OR similarity(i.name, p_query) > 0.3)

    UNION ALL

    SELECT 'invoice', v.id, 'Invoice #' || v."invoiceNumber", to_char(v."invoiceDate", 'DD Mon YYYY')
    FROM "Invoice" v
    WHERE v."shopId" = p_shop_id
      AND (v."invoiceNumber"::text = p_query
        OR coalesce(v.client, '') ILIKE '%' || p_query || '%')

    UNION ALL

    SELECT 'bill', b.id, 'Bill #' || b."billNumber", to_char(b."billDate", 'DD Mon YYYY')
    FROM "Bill" b
    WHERE b."shopId" = p_shop_id
      AND (b."billNumber" ILIKE '%' || p_query || '%'
        OR coalesce(b.client, '') ILIKE '%' || p_query || '%')
  ) results
  ORDER BY kind, label
  LIMIT 50;
$$;

-- =========================================================================
-- 3. FEFO batch list (sorted by expiry, nearest first)
-- =========================================================================

CREATE OR REPLACE FUNCTION hb_item_batches_fefo(p_shop_id text, p_item_name text)
RETURNS TABLE (
  batch text, qty numeric, units integer, mrp numeric,
  exp_date timestamp, days_left integer, expired boolean
)
LANGUAGE sql STABLE AS $$
  SELECT s.batch, s.qty, coalesce(s.units, 0)::integer, s.mrp,
         s."expDate",
         CASE WHEN s."expDate" IS NOT NULL
              THEN (s."expDate"::date - current_date)::integer
              ELSE NULL END,
         CASE WHEN s."expDate" IS NOT NULL AND s."expDate"::date < current_date
              THEN true ELSE false END
  FROM "ItemStock" s
  JOIN "Item" i ON i.id = s."itemId" AND i."shopId" = s."shopId"
  WHERE s."shopId" = p_shop_id
    AND lower(btrim(i.name)) = lower(btrim(p_item_name))
    AND s.qty > 0
  ORDER BY s."expDate" ASC NULLS LAST, s."createdAt" ASC;
$$;

-- =========================================================================
-- 4. Daily cash closing
-- =========================================================================

CREATE OR REPLACE FUNCTION hb_day_closure_summary(p_shop_id text, p_date date)
RETURNS TABLE (
  cash_received numeric, cash_paid numeric, expenses numeric,
  net_cash numeric, is_closed boolean, counted_cash numeric,
  variance numeric, closure_note text
)
LANGUAGE sql STABLE AS $$
  WITH receipts AS (
    SELECT coalesce(sum(p.amount), 0) AS total
    FROM "Payment" p
    WHERE p."shopId" = p_shop_id AND p."paymentDate"::date = p_date AND p."payMethod" = 0
  ),
  payouts AS (
    SELECT coalesce(sum(bp.amount), 0) AS total
    FROM "BillPayment" bp
    WHERE bp."shopId" = p_shop_id AND bp."paymentDate"::date = p_date AND bp."payMethod" = 0
  ),
  exp AS (
    SELECT coalesce(sum(e.amount), 0) AS total
    FROM "ExpenseLog" e
    WHERE e."shopId" = p_shop_id AND e."entryDate"::date = p_date
  ),
  closure AS (
    SELECT dc."countedCash", dc.variance, dc.note
    FROM "DayClosure" dc
    WHERE dc."shopId" = p_shop_id AND dc."closureDate" = p_date
  )
  SELECT r.total, po.total, ex.total,
         r.total - po.total - ex.total,
         EXISTS(SELECT 1 FROM closure),
         cl."countedCash", cl.variance, cl.note
  FROM receipts r, payouts po, exp ex
  LEFT JOIN closure cl ON true;
$$;

CREATE OR REPLACE FUNCTION hb_day_closure_save(
  p_shop_id text, p_user_id text, p_date date,
  p_system_cash numeric, p_counted_cash numeric, p_note text
)
RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
  v_id text;
BEGIN
  INSERT INTO "DayClosure" ("shopId", "closureDate", "userId", "systemCash", "countedCash", "variance", "note")
  VALUES (p_shop_id, p_date, p_user_id, p_system_cash, p_counted_cash, p_counted_cash - p_system_cash, nullif(btrim(coalesce(p_note, '')), ''))
  ON CONFLICT ("shopId", "closureDate")
  DO UPDATE SET "countedCash" = EXCLUDED."countedCash",
                "variance" = EXCLUDED."countedCash" - EXCLUDED."systemCash",
                "systemCash" = EXCLUDED."systemCash",
                "userId" = EXCLUDED."userId",
                "note" = EXCLUDED."note"
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

-- =========================================================================
-- 5. Dead / slow-moving stock report
-- =========================================================================

CREATE OR REPLACE FUNCTION hb_dead_stock_report(p_shop_id text, p_days integer DEFAULT 90)
RETURNS TABLE (
  item_id text, item_name text, batch text, qty numeric, mrp numeric,
  stock_value numeric, exp_date timestamp, last_sale_date timestamp,
  days_since_sale integer
)
LANGUAGE sql STABLE AS $$
  SELECT i.id, i.name, s.batch, s.qty, s.mrp,
         round(s.qty * coalesce(s.mrp, 0), 2),
         s."expDate",
         ls.last_sale,
         CASE WHEN ls.last_sale IS NOT NULL
              THEN (current_date - ls.last_sale::date)::integer
              ELSE NULL END
  FROM "ItemStock" s
  JOIN "Item" i ON i.id = s."itemId" AND i."shopId" = s."shopId"
  LEFT JOIN LATERAL (
    SELECT max(v."invoiceDate") AS last_sale
    FROM "InvoiceDetail" d
    JOIN "Invoice" v ON v.id = d."invoiceId" AND v."shopId" = d."shopId"
    WHERE d."shopId" = p_shop_id
      AND lower(btrim(d."itemName")) = lower(btrim(i.name))
      AND v."invoiceType" <> 4
  ) ls ON true
  WHERE s."shopId" = p_shop_id
    AND s.qty > 0
    AND (ls.last_sale IS NULL OR (current_date - ls.last_sale::date) >= p_days)
  ORDER BY round(s.qty * coalesce(s.mrp, 0), 2) DESC;
$$;

-- =========================================================================
-- 6. Expiry value at risk
-- =========================================================================

CREATE OR REPLACE FUNCTION hb_expiry_value_at_risk(p_shop_id text, p_days integer DEFAULT 90)
RETURNS TABLE (
  total_batches bigint, total_qty numeric, total_mrp_value numeric,
  total_cost_value numeric, expired_batches bigint, expired_value numeric,
  expiring_batches bigint, expiring_value numeric
)
LANGUAGE sql STABLE AS $$
  WITH at_risk AS (
    SELECT s.qty, s.mrp, s."expDate",
           round(s.qty * coalesce(s.mrp, 0), 2) AS mrp_val,
           round(s.qty * hb_item_last_cost(p_shop_id, i.name, s.batch), 2) AS cost_val,
           CASE WHEN s."expDate"::date < current_date THEN true ELSE false END AS is_expired,
           CASE WHEN s."expDate"::date >= current_date
                     AND s."expDate"::date <= current_date + p_days
                THEN true ELSE false END AS is_expiring
    FROM "ItemStock" s
    JOIN "Item" i ON i.id = s."itemId" AND i."shopId" = s."shopId"
    WHERE s."shopId" = p_shop_id
      AND s.qty > 0
      AND s."expDate" IS NOT NULL
      AND s."expDate"::date <= current_date + p_days
  )
  SELECT count(*)::bigint, sum(qty), sum(mrp_val), sum(cost_val),
         count(*) FILTER (WHERE is_expired)::bigint,
         coalesce(sum(mrp_val) FILTER (WHERE is_expired), 0),
         count(*) FILTER (WHERE is_expiring)::bigint,
         coalesce(sum(mrp_val) FILTER (WHERE is_expiring), 0)
  FROM at_risk;
$$;

-- =========================================================================
-- 7. GSTR-1 export data
-- =========================================================================

-- B2B: invoices to registered dealers (account has GSTIN)
CREATE OR REPLACE FUNCTION hb_gstr1_b2b(p_shop_id text, p_from date, p_to date)
RETURNS TABLE (
  invoice_number integer, invoice_date date, invoice_value numeric,
  place_of_supply text, reverse_charge text,
  buyer_gstin text, buyer_name text,
  hsn_code text, taxable_value numeric, igst numeric, cgst numeric, sgst numeric,
  gst_rate numeric
)
LANGUAGE sql STABLE AS $$
  SELECT v."invoiceNumber", v."invoiceDate"::date, v."invoiceAmount",
         coalesce(a."stateCode", sh."stateCode", ''),
         'N',
         coalesce(a."gstTinNumber", ''), coalesce(a."firstName", '') || ' ' || coalesce(a."lastName", ''),
         coalesce(d."hsnCode", ''),
         d.amount,
         coalesce(d."igstAmount", 0),
         coalesce(d."cgstAmount", 0),
         coalesce(d."sgstAmount", 0),
         coalesce(d.vat, 0)
  FROM "InvoiceDetail" d
  JOIN "Invoice" v ON v.id = d."invoiceId" AND v."shopId" = d."shopId"
  JOIN "Account" a ON a.id = v."accountId" AND a."shopId" = v."shopId"
  JOIN "Shop" sh ON sh.id = v."shopId"
  WHERE d."shopId" = p_shop_id
    AND v."invoiceType" NOT IN (4)
    AND a."gstTinNumber" IS NOT NULL AND btrim(a."gstTinNumber") <> ''
    AND v."invoiceDate"::date >= p_from
    AND v."invoiceDate"::date <= p_to
  ORDER BY v."invoiceNumber", d."sortOrder";
$$;

-- B2C: invoices to unregistered dealers
CREATE OR REPLACE FUNCTION hb_gstr1_b2c(p_shop_id text, p_from date, p_to date)
RETURNS TABLE (
  invoice_number integer, invoice_date date, invoice_value numeric,
  place_of_supply text,
  hsn_code text, taxable_value numeric, igst numeric, cgst numeric, sgst numeric,
  gst_rate numeric
)
LANGUAGE sql STABLE AS $$
  SELECT v."invoiceNumber", v."invoiceDate"::date, v."invoiceAmount",
         coalesce(sh."stateCode", ''),
         coalesce(d."hsnCode", ''),
         d.amount,
         coalesce(d."igstAmount", 0),
         coalesce(d."cgstAmount", 0),
         coalesce(d."sgstAmount", 0),
         coalesce(d.vat, 0)
  FROM "InvoiceDetail" d
  JOIN "Invoice" v ON v.id = d."invoiceId" AND v."shopId" = d."shopId"
  JOIN "Account" a ON a.id = v."accountId" AND a."shopId" = v."shopId"
  JOIN "Shop" sh ON sh.id = v."shopId"
  WHERE d."shopId" = p_shop_id
    AND v."invoiceType" NOT IN (4)
    AND (a."gstTinNumber" IS NULL OR btrim(a."gstTinNumber") = '')
    AND v."invoiceDate"::date >= p_from
    AND v."invoiceDate"::date <= p_to
  ORDER BY v."invoiceNumber", d."sortOrder";
$$;

-- HSN summary with CGST/SGST/IGST split
CREATE OR REPLACE FUNCTION hb_gstr1_hsn(p_shop_id text, p_from date, p_to date)
RETURNS TABLE (
  hsn_code text, description text, uqc text, total_qty numeric,
  taxable_value numeric, igst numeric, cgst numeric, sgst numeric,
  total_value numeric
)
LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(btrim(d."hsnCode"), ''), '(none)'),
         '' AS description,
         'NOS' AS uqc,
         sum(d.qty),
         sum(d.amount),
         coalesce(sum(d."igstAmount"), 0),
         coalesce(sum(d."cgstAmount"), 0),
         coalesce(sum(d."sgstAmount"), 0),
         sum(d.amount + coalesce(d."igstAmount", 0) + coalesce(d."cgstAmount", 0) + coalesce(d."sgstAmount", 0))
  FROM "InvoiceDetail" d
  JOIN "Invoice" v ON v.id = d."invoiceId" AND v."shopId" = d."shopId"
  WHERE d."shopId" = p_shop_id
    AND v."invoiceType" <> 4
    AND v."invoiceDate"::date >= p_from
    AND v."invoiceDate"::date <= p_to
  GROUP BY coalesce(nullif(btrim(d."hsnCode"), ''), '(none)')
  ORDER BY 1;
$$;

-- =========================================================================
-- 8. Top items by margin
-- =========================================================================

CREATE OR REPLACE FUNCTION hb_top_items_by_margin(p_shop_id text, p_from date DEFAULT NULL, p_to date DEFAULT NULL, p_limit integer DEFAULT 20)
RETURNS TABLE (
  item_name text, qty numeric, revenue numeric, cost numeric,
  profit numeric, margin_pct numeric
)
LANGUAGE sql STABLE AS $$
  WITH sales AS (
    SELECT coalesce(nullif(btrim(d."itemName"), ''), '(unnamed)') AS item_name,
           d.batch, d.qty, d.amount,
           round((d.amount * coalesce(d.discount, 0)) / 100, 2) AS disc
    FROM "InvoiceDetail" d
    JOIN "Invoice" v ON v.id = d."invoiceId" AND v."shopId" = d."shopId"
    WHERE d."shopId" = p_shop_id
      AND v."invoiceType" <> 4
      AND (p_from IS NULL OR v."invoiceDate"::date >= p_from)
      AND (p_to IS NULL OR v."invoiceDate"::date <= p_to)
  ),
  agg AS (
    SELECT s.item_name,
           sum(s.qty) AS qty,
           sum(s.amount - s.disc) AS revenue,
           sum(s.qty * hb_item_last_cost(p_shop_id, s.item_name, s.batch)) AS cost
    FROM sales s
    GROUP BY s.item_name
  )
  SELECT a.item_name, a.qty, a.revenue, a.cost,
         a.revenue - a.cost AS profit,
         CASE WHEN a.revenue > 0 THEN round((a.revenue - a.cost) * 100 / a.revenue, 1)
              ELSE 0 END
  FROM agg a
  ORDER BY a.revenue - a.cost DESC
  LIMIT p_limit;
$$;

-- =========================================================================
-- 9. Near-expiry items returnable to distributor
-- =========================================================================

CREATE OR REPLACE FUNCTION hb_near_expiry_returnable(p_shop_id text, p_days integer DEFAULT 180)
RETURNS TABLE (
  item_id text, item_name text, batch text, qty numeric, mrp numeric,
  stock_value numeric, exp_date timestamp, days_left integer,
  last_distributor_name text, last_distributor_id text
)
LANGUAGE sql STABLE AS $$
  SELECT i.id, i.name, s.batch, s.qty, s.mrp,
         round(s.qty * coalesce(s.mrp, 0), 2),
         s."expDate",
         (s."expDate"::date - current_date)::integer,
         dist.account_name, dist.account_id
  FROM "ItemStock" s
  JOIN "Item" i ON i.id = s."itemId" AND i."shopId" = s."shopId"
  LEFT JOIN LATERAL (
    SELECT a.id AS account_id,
           coalesce(nullif(btrim(concat_ws(' ', a."firstName", a."lastName")), ''), a.code) AS account_name
    FROM "BillDetail" bd
    JOIN "Bill" b ON b.id = bd."billId" AND b."shopId" = bd."shopId"
    JOIN "Account" a ON a.id = b."accountId" AND a."shopId" = b."shopId"
    WHERE bd."shopId" = p_shop_id
      AND lower(btrim(bd."itemName")) = lower(btrim(i.name))
      AND bd.batch IS NOT DISTINCT FROM s.batch
    ORDER BY b."billDate" DESC
    LIMIT 1
  ) dist ON true
  WHERE s."shopId" = p_shop_id
    AND s.qty > 0
    AND s."expDate" IS NOT NULL
    AND s."expDate"::date > current_date
    AND s."expDate"::date <= current_date + p_days
  ORDER BY s."expDate" ASC;
$$;

-- =========================================================================
-- 10. Update hb_settings_get to include stateCode
-- =========================================================================

DROP FUNCTION IF EXISTS hb_settings_get(text);
CREATE OR REPLACE FUNCTION hb_settings_get(p_shop_id text)
RETURNS TABLE (
  id text, name text, address text, city text, state text,
  phone text, email text, pin text, greeting text,
  license_number text, gst_tin_number text, cst_number text, website text,
  state_code text
)
LANGUAGE sql STABLE AS $$
  SELECT s.id, s.name, s.address, s.city, s.state,
         s.phone, s.email, s.pin, s.greeting,
         s."licenseNumber", s."gstTinNumber", s."cstNumber", s.website,
         s."stateCode"
  FROM "Shop" s WHERE s.id = p_shop_id;
$$;

-- =========================================================================
-- 11. Update hb_shop_get to include stateCode
-- =========================================================================

DROP FUNCTION IF EXISTS hb_shop_get(text);
CREATE OR REPLACE FUNCTION hb_shop_get(p_shop_id text)
RETURNS TABLE (
  id text, name text, greeting text, address text, city text,
  state text, phone text, email text, pin text,
  website text, license_number text, gst_tin_number text, cst_number text,
  state_code text
)
LANGUAGE sql STABLE AS $$
  SELECT s.id, s.name, s.greeting, s.address, s.city,
         s.state, s.phone, s.email, s.pin,
         s.website, s."licenseNumber", s."gstTinNumber", s."cstNumber",
         s."stateCode"
  FROM "Shop" s WHERE s.id = p_shop_id;
$$;

-- =========================================================================
-- 12. Update hb_account_get to include stateCode
-- =========================================================================

DROP FUNCTION IF EXISTS hb_account_get(text, text);
CREATE OR REPLACE FUNCTION hb_account_get(p_shop_id text, p_id text)
RETURNS TABLE (
  id text, code text, salutation text, first_name text, middle_name text,
  last_name text, parent text, group_id text, group_name text,
  is_customer boolean, status integer, website text, memo text,
  updated_at timestamp, phone text, mobile text, email text,
  address1 text, address2 text, city text, state text, country text, zip text,
  longitude numeric, latitude numeric,
  opening_balance numeric, retainer_available numeric, credit_available numeric,
  balance numeric, license_number text, gst_tin_number text, cst_number text,
  credit_days integer, opening_date timestamp, state_code text
)
LANGUAGE sql STABLE AS $$
  SELECT a.id, a.code, a.salutation, a."firstName", a."middleName",
         a."lastName", a.parent, a."groupId", g.name,
         a."isCustomer", a.status, a.website, a.memo,
         a."updatedAt", cc.phone, cc.mobile, cc.email,
         ad.address1, ad.address2, ad.city, ad.state, ad.country, ad.zip,
         ad.longitude, ad.latitude,
         a."openingBalance", a."retainerAvailable", a."creditAvailable",
         a.balance, a."licenseNumber", a."gstTinNumber", a."cstNumber",
         a."creditDays", a."openingDate", a."stateCode"
  FROM "Account" a
  LEFT JOIN "Group" g ON g.id = a."groupId"
  LEFT JOIN LATERAL (
    SELECT ad2.address1, ad2.address2, ad2.city, ad2.state, ad2.country, ad2.zip,
           ad2.longitude, ad2.latitude, ad2.id AS addr_id
    FROM "Address" ad2
    WHERE ad2."shopId" = a."shopId" AND ad2."entityId" = a.id
    ORDER BY ad2."sortOrder" ASC, ad2.id ASC LIMIT 1
  ) ad ON true
  LEFT JOIN LATERAL (
    SELECT c.phone, c.mobile, c.email
    FROM "ContactCommunication" c
    WHERE c."shopId" = a."shopId" AND c."addressId" = ad.addr_id
    ORDER BY c.id ASC LIMIT 1
  ) cc ON true
  WHERE a."shopId" = p_shop_id AND a.id = p_id;
$$;

-- =========================================================================
-- 13. Update settings save to include stateCode
-- =========================================================================

CREATE OR REPLACE FUNCTION hb_settings_save(
  p_shop_id text, p_name text, p_address text, p_city text, p_state text,
  p_phone text, p_email text, p_pin text, p_greeting text,
  p_license text, p_gst text, p_cst text, p_website text,
  p_state_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "Shop"
  SET name = coalesce(nullif(btrim(p_name), ''), name),
      address = nullif(btrim(p_address), ''),
      city = nullif(btrim(p_city), ''),
      state = nullif(btrim(p_state), ''),
      phone = nullif(btrim(p_phone), ''),
      email = nullif(btrim(p_email), ''),
      pin = nullif(btrim(p_pin), ''),
      greeting = nullif(btrim(p_greeting), ''),
      "licenseNumber" = nullif(btrim(p_license), ''),
      "gstTinNumber" = nullif(btrim(p_gst), ''),
      "cstNumber" = nullif(btrim(p_cst), ''),
      website = nullif(btrim(p_website), ''),
      "stateCode" = nullif(btrim(p_state_code), ''),
      "updatedAt" = now()
  WHERE id = p_shop_id;
  RETURN jsonb_build_object('ok', true, 'id', p_shop_id);
END;
$$;

-- =========================================================================
-- 12. Updated hb_account_get to return state_code
-- =========================================================================

drop function if exists hb_account_get(text, text);
create or replace function hb_account_get(p_shop_id text, p_id text)
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric, address1 text, city text, state text, zip text,
  license_number text, gst_tin_number text, cst_number text, credit_days integer, opening_date timestamp,
  state_code text
) language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    a."openingBalance",
    ad.address1, ad.city, ad.state, ad.zip,
    a."licenseNumber", a."gstTinNumber", a."cstNumber", a."creditDays", a."openingDate",
    a."stateCode"
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (select ad.* from "Address" ad where ad."shopId"=a."shopId" and ad."entityId"=a.id order by ad."sortOrder" asc, ad.id asc limit 1) ad on true
  left join lateral (select cc.* from "ContactCommunication" cc where cc."shopId"=a."shopId" and cc."addressId"=ad.id order by cc.id asc limit 1) c on true
  where a."shopId" = p_shop_id and a.id = p_id;
$$;

-- =========================================================================
-- 13. Updated hb_account_save to accept state_code
-- =========================================================================

drop function if exists hb_account_save(text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,text,text,text,text,numeric,text,text,text,integer,date);
create or replace function hb_account_save(
  p_shop_id text, p_id text, p_type text, p_code text, p_salutation text,
  p_first_name text, p_middle_name text, p_last_name text, p_parent text,
  p_group_id text, p_status integer, p_phone text, p_mobile text, p_email text,
  p_website text, p_address1 text, p_city text, p_state text, p_zip text, p_memo text,
  p_opening_balance numeric default 0,
  p_license_number text default null, p_gst_tin text default null, p_cst text default null,
  p_credit_days integer default 0, p_opening_date date default null,
  p_state_code text default null
)
returns jsonb language plpgsql as $$
declare
  v_id          text := nullif(btrim(coalesce(p_id, '')), '');
  v_type        text := upper(btrim(coalesce(p_type, '')));
  v_is_customer boolean;
  v_old_is_customer boolean;
  v_old_opening numeric := 0;
  v_available   numeric := 0;
  v_entity_type integer;
  v_domain      "EntityDomain";
  v_first       text := btrim(coalesce(p_first_name, ''));
  v_last        text := btrim(coalesce(p_last_name, ''));
  v_code        text := btrim(coalesce(p_code, ''));
  v_group_id    text;
  v_prefix      text;
  v_next        integer;
  v_guard       integer := 0;
  v_address_id  text;
  v_comm_id     text;
  v_opening     numeric := round(greatest(coalesce(p_opening_balance,0),0),2);
  v_credit_days integer := greatest(coalesce(p_credit_days, 0), 0);
  v_open_date   timestamp := p_opening_date::timestamp;
begin
  if v_first = '' or v_last = '' then
    return jsonb_build_object('ok', false, 'code', 'name_required');
  end if;
  if v_type = 'CUSTOMER' then v_is_customer := true; v_entity_type := 0; v_domain := 'CUSTOMER'; v_prefix := 'C-';
  elsif v_type = 'DISTRIBUTOR' then v_is_customer := false; v_entity_type := 1; v_domain := 'DISTRIBUTOR'; v_prefix := 'D-';
  else return jsonb_build_object('ok', false, 'code', 'invalid_type');
  end if;
  v_group_id := nullif(btrim(coalesce(p_group_id, '')), '');

  if v_id is not null then
    select a."isCustomer", a."openingBalance"
      into v_old_is_customer, v_old_opening
      from "Account" a where a."shopId" = p_shop_id and a.id = v_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
    if v_old_is_customer is distinct from v_is_customer then
      return jsonb_build_object('ok', false, 'code', 'type_change');
    end if;
    if v_code <> '' and exists(
      select 1 from "Account" x where x."shopId" = p_shop_id and lower(x.code) = lower(v_code) and x.id <> v_id
    ) then
      return jsonb_build_object('ok', false, 'code', 'duplicate_code');
    end if;
    update "Account" set
      code          = case when v_code = '' then code else v_code end,
      salutation    = nullif(btrim(p_salutation), ''),
      "firstName"   = v_first,
      "middleName"  = nullif(btrim(p_middle_name), ''),
      "lastName"    = v_last,
      parent        = nullif(btrim(p_parent), ''),
      "groupId"     = v_group_id,
      status        = p_status,
      website       = nullif(btrim(p_website), ''),
      memo          = nullif(btrim(p_memo), ''),
      "openingBalance" = v_opening,
      "licenseNumber"  = nullif(btrim(p_license_number), ''),
      "gstTinNumber"   = nullif(btrim(p_gst_tin), ''),
      "cstNumber"      = nullif(btrim(p_cst), ''),
      "creditDays"     = v_credit_days,
      "openingDate"    = v_open_date,
      "stateCode"      = nullif(btrim(p_state_code), ''),
      "updatedAt"      = now()
    where "shopId" = p_shop_id and id = v_id;
    if v_opening is distinct from v_old_opening then
      v_available := v_opening - v_old_opening;
      if v_is_customer then
        update "Account" set "retainerBalance" = greatest("retainerBalance" + v_available, 0) where "shopId" = p_shop_id and id = v_id;
      else
        update "Account" set "creditBalance" = greatest("creditBalance" + v_available, 0) where "shopId" = p_shop_id and id = v_id;
      end if;
    end if;
  else
    if v_code = '' then
      loop
        select coalesce(max(
          case when code ~ ('^' || v_prefix || '[0-9]+$')
               then (regexp_replace(code, '^' || v_prefix, ''))::int else 0 end
        ), 999) + 1 into v_next
        from "Account" where "shopId" = p_shop_id and "isCustomer" = v_is_customer;
        v_code := v_prefix || v_next;
        exit when not exists(select 1 from "Account" where "shopId"=p_shop_id and lower(code)=lower(v_code));
        v_guard := v_guard + 1;
        if v_guard > 100 then return jsonb_build_object('ok', false, 'code', 'code_collision'); end if;
      end loop;
    else
      if exists(select 1 from "Account" x where x."shopId" = p_shop_id and lower(x.code) = lower(v_code)) then
        return jsonb_build_object('ok', false, 'code', 'duplicate_code');
      end if;
    end if;
    v_id := gen_random_uuid()::text;
    insert into "Account" (
      id, "shopId", code, salutation, "firstName", "middleName", "lastName",
      parent, "groupId", "isCustomer", status, website, memo,
      "openingBalance", "retainerBalance", "creditBalance",
      "licenseNumber", "gstTinNumber", "cstNumber", "creditDays", "openingDate",
      "stateCode",
      "entityType", "updatedAt"
    ) values (
      v_id, p_shop_id, v_code, nullif(btrim(p_salutation),''), v_first, nullif(btrim(p_middle_name),''), v_last,
      nullif(btrim(p_parent),''), v_group_id, v_is_customer, p_status, nullif(btrim(p_website),''), nullif(btrim(p_memo),''),
      v_opening, case when v_is_customer then v_opening else 0 end, case when not v_is_customer then v_opening else 0 end,
      nullif(btrim(p_license_number),''), nullif(btrim(p_gst_tin),''), nullif(btrim(p_cst),''), v_credit_days, v_open_date,
      nullif(btrim(p_state_code), ''),
      v_entity_type, now()
    );
  end if;

  select ad.id into v_address_id from "Address" ad where ad."shopId"=p_shop_id and ad."entityId"=v_id order by ad."sortOrder", ad.id limit 1;
  if v_address_id is null then
    v_address_id := gen_random_uuid()::text;
    insert into "Address" (id, "shopId", "entityId", "entityType", "entityDomain", address1, city, state, zip, "sortOrder")
    values (v_address_id, p_shop_id, v_id, v_entity_type, v_domain, nullif(btrim(p_address1),''), nullif(btrim(p_city),''), nullif(btrim(p_state),''), nullif(btrim(p_zip),''), 0);
  else
    update "Address" set address1=nullif(btrim(p_address1),''), city=nullif(btrim(p_city),''), state=nullif(btrim(p_state),''), zip=nullif(btrim(p_zip),'') where id=v_address_id;
  end if;

  select cc.id into v_comm_id from "ContactCommunication" cc where cc."shopId"=p_shop_id and cc."addressId"=v_address_id order by cc.id limit 1;
  if v_comm_id is null then
    insert into "ContactCommunication" (id, "shopId", "addressId", phone, mobile, email)
    values (gen_random_uuid()::text, p_shop_id, v_address_id, nullif(btrim(p_phone),''), nullif(btrim(p_mobile),''), nullif(btrim(p_email),''));
  else
    update "ContactCommunication" set phone=nullif(btrim(p_phone),''), mobile=nullif(btrim(p_mobile),''), email=nullif(btrim(p_email),'') where id=v_comm_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'code', v_code);
end;
$$;

-- =========================================================================
-- 12. Updated hb_accounts_list: include state_code for GST split detection
-- =========================================================================
drop function if exists hb_accounts_list(text, text, text);
create or replace function hb_accounts_list(p_shop_id text, p_kind text default 'all', p_search text default '')
returns table(
  id text, code text, salutation text, first_name text, middle_name text, last_name text,
  parent text, group_id text, group_name text, is_customer boolean, status integer,
  website text, memo text, updated_at timestamp, phone text, mobile text, email text,
  opening_balance numeric, retainer_available numeric, credit_available numeric, balance numeric,
  address1 text, address2 text, city text, state text, country text, zip text, longitude numeric, latitude numeric,
  state_code text
)
language sql stable as $$
  select
    a.id, a.code, a.salutation, a."firstName", a."middleName", a."lastName",
    a.parent, a."groupId", g.name, a."isCustomer", a.status, a.website, a.memo,
    a."updatedAt", c.phone, c.mobile, c.email,
    a."openingBalance", a."retainerAvailable", a."creditAvailable", a.balance,
    ad.address1, ad.address2, ad.city, ad.state, ad.country, ad.zip, ad.longitude, ad.latitude,
    a."stateCode"
  from "Account" a
  left join "Group" g on g.id = a."groupId"
  left join lateral (
    select ad.id, ad.address1, ad.address2, ad.city, ad.state, ad.country, ad.zip, ad.longitude, ad.latitude
    from "Address" ad
    where ad."shopId" = a."shopId" and ad."entityId" = a.id
    order by ad."sortOrder" asc, ad.id asc limit 1
  ) ad on true
  left join lateral (
    select cc.phone, cc.mobile, cc.email
    from "ContactCommunication" cc
    where cc."shopId" = a."shopId" and cc."addressId" = ad.id
    order by cc.id asc limit 1
  ) c on true
  where a."shopId" = p_shop_id
    and a.code not in ('QUICK-INV', 'QUICK-BILL')
    and (
      coalesce(p_kind, 'all') = 'all'
      or (p_kind = 'customer' and a."isCustomer")
      or (p_kind = 'distributor' and not a."isCustomer")
    )
    and (
      coalesce(p_search, '') = ''
      or a.code ilike '%' || p_search || '%'
      or coalesce(a."firstName", '') ilike '%' || p_search || '%'
      or coalesce(a."lastName", '') ilike '%' || p_search || '%'
      or coalesce(a.parent, '') ilike '%' || p_search || '%'
      or coalesce(g.name, '') ilike '%' || p_search || '%'
    )
  order by a."isCustomer" desc, a.code asc;
$$;
