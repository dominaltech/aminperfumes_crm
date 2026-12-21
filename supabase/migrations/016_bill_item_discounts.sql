-- ============================================================
-- AMIN PERFUMES — SUPABASE MIGRATION 016 (PER-PRODUCT + OVERALL BILL DISCOUNTS)
-- Run ONLY this file in Supabase Dashboard -> SQL Editor -> New Query
-- Adds per-item discount tracking on BillItem and overall discount breakdown on Bill,
-- while preserving ML_POOL / BOTTLES / ITEMS stock deductions and AP0001 numbering.
-- ============================================================

ALTER TABLE "BillItem"
  ADD COLUMN IF NOT EXISTS "discountPaise" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "discountPercent" NUMERIC(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "discountFlatPaise" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Bill"
  ADD COLUMN IF NOT EXISTS "overallDiscountPaise" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "overallDiscountPercent" NUMERIC(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "overallDiscountFlatPaise" INTEGER NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION create_offline_bill_tx(
  p_idempotency_key TEXT,
  p_user_id TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_items JSONB,
  p_discount_paise INTEGER,
  p_payment_mode "OfflinePaymentMode",
  p_cash_amount_paise INTEGER DEFAULT NULL,
  p_upi_amount_paise INTEGER DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing_bill_id TEXT;
  v_bill_id TEXT;
  v_bill_no TEXT;
  v_customer_id TEXT := NULL;
  v_clean_phone TEXT;
  v_item JSONB;
  v_variant RECORD;
  v_qty INTEGER;
  v_sold_ml INTEGER;
  v_curr_ml INTEGER;
  v_next_ml INTEGER;
  v_curr_pcs INTEGER;
  v_next_pcs INTEGER;
  v_line_gross_paise INTEGER;
  v_item_pct NUMERIC(5,2);
  v_item_flat_paise INTEGER;
  v_item_disc_paise INTEGER;
  v_subtotal_paise INTEGER := 0;
  v_item_discounts_paise INTEGER := 0;
  v_after_items_paise INTEGER := 0;
  v_overall_disc_paise INTEGER := 0;
  v_discount_clamped INTEGER := 0;
  v_total_paise INTEGER := 0;
BEGIN
  SELECT b."id" INTO v_existing_bill_id
  FROM "Bill" b
  WHERE b."idempotencyKey" = p_idempotency_key;
  IF FOUND THEN
    RETURN v_existing_bill_id;
  END IF;

  v_clean_phone := RIGHT(REGEXP_REPLACE(COALESCE(p_customer_phone, ''), '\D', '', 'g'), 10);
  IF LENGTH(v_clean_phone) = 10 THEN
    INSERT INTO "Customer" ("name", "phone")
    VALUES (COALESCE(NULLIF(TRIM(p_customer_name), ''), 'Walk-in Guest'), v_clean_phone)
    ON CONFLICT ("phone") DO NOTHING;

    SELECT c."id" INTO v_customer_id FROM "Customer" c WHERE c."phone" = v_clean_phone;
  END IF;

  v_bill_no := 'AP' || LPAD(nextval('bill_ap_seq')::TEXT, 4, '0');

  INSERT INTO "Bill" (
    "billNo", "idempotencyKey", "customerId", "customerName", "customerPhone",
    "subtotalPaise", "discountPaise", "overallDiscountPaise", "totalPaise", "paymentMode",
    "cashAmountPaise", "upiAmountPaise", "createdById"
  )
  VALUES (
    v_bill_no, p_idempotency_key, v_customer_id,
    COALESCE(NULLIF(TRIM(p_customer_name), ''), 'Walk-in Guest'),
    COALESCE(NULLIF(v_clean_phone, ''), COALESCE(p_customer_phone, 'Walk-in')),
    0, 0, 0, 0, p_payment_mode,
    p_cash_amount_paise, p_upi_amount_paise, p_user_id
  )
  RETURNING "id" INTO v_bill_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := GREATEST(1, (v_item->>'qty')::INTEGER);

    SELECT v."id", v."productId", v."mlSize", v."sku", v."pricePaise",
           p."name" AS product_name, COALESCE(p."stockMode", 'ML_POOL') AS stock_mode
    INTO v_variant
    FROM "Variant" v
    JOIN "Product" p ON p."id" = v."productId"
    WHERE v."id" = (v_item->>'variantId');

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Variant % not found', (v_item->>'variantId');
    END IF;

    v_line_gross_paise := COALESCE(v_variant."pricePaise", 0) * v_qty;
    v_item_pct := LEAST(100, GREATEST(0, COALESCE(NULLIF(v_item->>'discountPercent', '')::NUMERIC, 0)));
    v_item_flat_paise := GREATEST(0, COALESCE(NULLIF(v_item->>'discountFlatPaise', '')::INTEGER, 0));

    IF (v_item ? 'discountPaise') AND NULLIF(v_item->>'discountPaise', '') IS NOT NULL THEN
      v_item_disc_paise := LEAST(
        v_line_gross_paise,
        GREATEST(0, (v_item->>'discountPaise')::INTEGER)
      );
    ELSE
      v_item_disc_paise := LEAST(
        v_line_gross_paise,
        GREATEST(0, ROUND((v_line_gross_paise * v_item_pct) / 100.0)::INTEGER + v_item_flat_paise)
      );
    END IF;

    IF v_variant.stock_mode IN ('BOTTLES', 'ITEMS') THEN
      SELECT v."stock" INTO v_curr_pcs
      FROM "Variant" v
      WHERE v."id" = v_variant."id"
      FOR UPDATE;

      v_next_pcs := COALESCE(v_curr_pcs, 0) - v_qty;
      IF v_next_pcs < 0 THEN
        RAISE EXCEPTION 'Insufficient stock for % (%). Needed: % pcs, Available: % pcs',
          v_variant.product_name, v_variant."mlSize", v_qty, COALESCE(v_curr_pcs, 0);
      END IF;

      UPDATE "Variant"
      SET "stock" = v_next_pcs, "updatedAt" = NOW()
      WHERE "id" = v_variant."id";

      v_subtotal_paise := v_subtotal_paise + v_line_gross_paise;
      v_item_discounts_paise := v_item_discounts_paise + v_item_disc_paise;

      INSERT INTO "BillItem" (
        "billId", "variantId", "productName", "mlSize", "sku", "qty",
        "unitPricePaise", "discountPaise", "discountPercent", "discountFlatPaise"
      )
      VALUES (
        v_bill_id, v_variant."id", v_variant.product_name, v_variant."mlSize", v_variant."sku", v_qty,
        v_variant."pricePaise", v_item_disc_paise, v_item_pct, v_item_flat_paise
      );

      INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
      VALUES (
        v_variant."id",
        -v_qty,
        v_next_pcs,
        'OFFLINE_SALE',
        v_bill_no,
        p_user_id,
        'POS sale: ' || v_qty || ' x ' || v_variant."mlSize" || ' (-' || v_qty || ' pcs, ' || p_payment_mode::TEXT || ')'
      );
    ELSE
      SELECT p."stockMl" INTO v_curr_ml
      FROM "Product" p
      WHERE p."id" = v_variant."productId"
      FOR UPDATE;

      v_sold_ml := parse_ml_amount(v_variant."mlSize") * v_qty;
      v_next_ml := v_curr_ml - v_sold_ml;

      IF v_next_ml < 0 THEN
        RAISE EXCEPTION 'Insufficient ML stock for % (%). Needed: % ml, Available: % ml',
          v_variant.product_name, v_variant."mlSize", v_sold_ml, v_curr_ml;
      END IF;

      UPDATE "Product"
      SET "stockMl" = v_next_ml, "updatedAt" = NOW()
      WHERE "id" = v_variant."productId";

      PERFORM sync_product_variant_stocks(v_variant."productId");

      v_subtotal_paise := v_subtotal_paise + v_line_gross_paise;
      v_item_discounts_paise := v_item_discounts_paise + v_item_disc_paise;

      INSERT INTO "BillItem" (
        "billId", "variantId", "productName", "mlSize", "sku", "qty",
        "unitPricePaise", "discountPaise", "discountPercent", "discountFlatPaise"
      )
      VALUES (
        v_bill_id, v_variant."id", v_variant.product_name, v_variant."mlSize", v_variant."sku", v_qty,
        v_variant."pricePaise", v_item_disc_paise, v_item_pct, v_item_flat_paise
      );

      INSERT INTO "StockLedger" ("variantId", "change", "balanceAfter", "reason", "refId", "userId", "note")
      VALUES (
        v_variant."id",
        -v_sold_ml,
        v_next_ml,
        'OFFLINE_SALE',
        v_bill_no,
        p_user_id,
        'POS sale: ' || v_qty || ' x ' || v_variant."mlSize" || ' (-' || v_sold_ml || 'ml, ' || p_payment_mode::TEXT || ')'
      );
    END IF;
  END LOOP;

  v_after_items_paise := GREATEST(0, v_subtotal_paise - v_item_discounts_paise);
  v_overall_disc_paise := LEAST(
    v_after_items_paise,
    GREATEST(0, COALESCE(p_discount_paise, 0) - v_item_discounts_paise)
  );
  v_discount_clamped := v_item_discounts_paise + v_overall_disc_paise;
  v_total_paise := GREATEST(0, v_subtotal_paise - v_discount_clamped);

  UPDATE "Bill"
  SET "subtotalPaise" = v_subtotal_paise,
      "discountPaise" = v_discount_clamped,
      "overallDiscountPaise" = v_overall_disc_paise,
      "totalPaise" = v_total_paise
  WHERE "id" = v_bill_id;

  RETURN v_bill_id;
END;
$$;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO postgres, service_role;

NOTIFY pgrst, 'reload schema';

